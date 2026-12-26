import { useMemo, useState } from 'react'
import { COEF, forecast, loanOdds, offerAccepted, resolveCandidate, seatMore, startGame, teamMetrics, type Priority, type SideKind } from '../../engine'
import { CashChart, C1 } from '../components/CashChart'
import { Btn, Dock, IndexTabs, Options, Seg, Shell, Switch, Talk } from '../components/common'
import { Face, Typed, VaultScene } from '../pixel/Scenes'
import { lookOf } from '../pixel/people'
import { sfx } from '../sfx'
import { configOf, newId, persist, setDraft, setupPlan, useApp, type Game } from '../store'
import { num, won } from '../text'
import { useTeam } from './Team'
import { useDraftSave } from './useDraftSave'

export const SIDE: { id: SideKind; name: string; desc: string }[] = [
  { id: 'diagnosis', name: '현장 진단', desc: '200~620만원. 고객 근거가 가장 많이 쌓입니다.' },
  { id: 'education', name: '교육', desc: '250~800만원. 기존 고객에게 다가가기 쉽습니다.' },
  { id: 'consulting', name: '컨설팅', desc: '450~1,050만원. 돈은 되지만 일이 많습니다.' },
  { id: 'none', name: '두지 않기', desc: '본 제품에만 시간을 씁니다.' },
]
export const PRIORITY: { id: Priority; name: string; desc: string }[] = [
  { id: 'product', name: '제품 먼저', desc: '개발 시간의 35%까지만 계약에 씁니다. 출시가 빠르고 납기가 위험합니다.' },
  { id: 'balanced', name: '반반', desc: '개발 시간의 60%까지 계약에 씁니다.' },
  { id: 'delivery', name: '납품 먼저', desc: '개발 시간의 88%까지 계약에 씁니다. 약속은 지키고 제품은 늦어집니다.' },
]
export const PAY = [0, 150, 250, 350], AD = [0, 100, 300, 600]

export function Budget() {
  const { app, set, go, goBack, vault } = useApp()
  const d = app.draft, t = useTeam(d)
  useDraftSave(d)
  const first = COEF.cost.onboarding * d.picks.length
  const fc = useMemo(() => forecast(t.s, 6), [t.s])
  const pts = [{ m: 0, v: t.s.cash }, ...fc.points.map(p => ({ m: p.month, v: p.base - first }))]
  const zero = pts.find(p => p.v < 0)
  const [leaf, setLeaf] = useState<'cash' | 'way'>('cash'), still = !app.prefs.motion
  const start = () => {
    sfx.takeoff()
    const plan = setupPlan(d), cfg = configOf(d)
    const hires = plan.hires.map(h => ({ ...h, offer: offerAccepted(cfg, h.id, h.offer) ? h.offer : 'standard' as const }))
    const run = { config: cfg, setup: { ...plan, hires }, plans: [] }
    const { state } = startGame(cfg, run.setup)
    const game: Game = { id: newId(), run, state, pace: d.pace }
    persist(vault, game)
    vault.write('draft', null)
    set(a => ({ ...a, game, plan: null, tab: 'decide', printed: 0, draft: { ...a.draft, opened: [], picks: [], interviews: [], samples: [], rerolls: 0, refused: {}, alloc: {}, touched: false }, codex: { ...a.codex, plays: a.codex.plays + 1, jobs: [...new Set([...a.codex.jobs, ...hires.map(h => resolveCandidate(h.id)!.archetypeId)])] } }))
    go('play', { back: [] })
  }
  const f = t.f, wide = seatMore({ ...t.s, staff: t.s.staff.slice(0, COEF.cost.seatFree - 1) }, Math.max(0, t.s.staff.length + 1 - COEF.cost.seatFree))
  return (
    <Shell title="예산과 방향" onBack={goBack} step={6} scrollKey={leaf}
      view={<VaultScene still={still} capital={d.capital} label={`${won(t.s.cash)}`} mood={d.difficulty} pace={d.pace} look={lookOf('founder')} />}
      talk={<Talk name="대표(나)" face={<Face look={lookOf('founder')} head s={2.4} expr={zero && zero.m <= 5 ? 'worry' : 'ok'} live={!still} />}><p><Typed text={zero ? `매출이 없으면 ${zero.m}개월차에 통장이 바닥난다. 그 전에 첫 고객을 만나야 한다.` : `매출이 없어도 반년은 버틴다. 여섯 달 뒤에 ${won(pts[6].v)}이 남는다.`} still={still} /></p></Talk>}
      tabs={<IndexTabs label="예산 서류" panel="sheet" at={leaf} onPick={v => setLeaf(v as typeof leaf)} list={[{ id: 'cash', name: '들어오고 나갈 돈', icon: 'bank' }, { id: 'way', name: '회사 방침', icon: 'flag' }]} />}
      dock={<Dock note={<>{won(d.capital)}으로 시작<br />{d.applyLoan ? `대출 ${won(COEF.loan.amount)} 신청함` : '대출은 신청 안 함'}</>}><Btn main onClick={start}>회사 시작하기</Btn></Dock>}>
      {leaf === 'cash' ? (
        <>
          <section className="sec"><Switch on={d.applyLoan} onChange={v => setDraft(set, () => ({ applyLoan: v }))} title={`정책자금 대출 신청 ${d.applyLoan ? '함' : '안 함'}(가상)`} desc={`${won(COEF.loan.amount)}, 연 ${(COEF.loan.rate * 100).toFixed(1)}% 안팎. ${d.applyLoan ? '처음부터 켜져 있습니다. ' : ''}심사는 두 달, 지금 조건이면 붙을 확률 ${Math.round(loanOdds(t.s, teamMetrics(t.s).coverage.finance) * 100)}%. ${COEF.loan.grace / 12}년 동안은 이자만 냅니다.`} /></section>
          <section className="sec">
            <h2>매출이 한 푼도 없다면</h2>
            <p className="sub" style={{ marginBottom: 8 }}>대출과 계약은 넣지 않았습니다. 빌린 돈은 들어와도 매출이 아닙니다.</p>
            <CashChart label="매출이 없을 때 여섯 달 통장 예상" lines={[{ key: 'a', name: '예상 잔액', color: C1, dash: '4 4', pts }]} height={150} />
          </section>
          <section className="sec">
            <h2 className="hd2">한 달에 나가는 돈</h2>
            <dl className="kv num">
              <dt>팀 급여 {d.picks.length}명</dt><dd>{num(f.wage)}</dd><dt>대표 급여</dt><dd>{num(f.founder)}</dd><dt>사업주 부담(추정 12%)</dt><dd>{num(f.burden)}</dd>
              <dt>임대·클라우드·기타</dt><dd>{num(f.rent + f.cloud + f.misc - wide)}</dd>{wide > 0 && <><dt>더 넓은 사무실({d.picks.length + 1 - COEF.cost.seatFree}자리)</dt><dd>{num(wide)}</dd></>}{f.ad > 0 && <><dt>홍보비</dt><dd>{num(f.ad)}</dd></>}
              <dt><b style={{ color: 'var(--ink)' }}>합계(만원)</b></dt><dd><b>{num(f.total)}</b></dd>
            </dl>
            <p className="tiny" style={{ marginTop: 8 }}>첫 달에는 새 팀원 준비 {num(first)}만원이 한 번 더 나갑니다.{d.rerolls > 0 && ` 추가 모집 ${num(d.rerolls * 510)}만원은 이미 뺐습니다.`} {wide > 0 && ` 대표까지 다섯째 사람부터는 사무실을 넓혀야 해서 한 자리에 ${num(Math.round(wide / (d.picks.length + 1 - COEF.cost.seatFree)))}만원이 더 듭니다.`} 세율과 부담률은 게임 설정값입니다.</p>
          </section>
        </>
      ) : (
        <>
          <section className="sec"><h2 className="hd2">대표 급여</h2>
            <Seg label="대표 급여" value={d.founderPay} onPick={v => setDraft(set, () => ({ founderPay: v }))} list={PAY.map(v => ({ id: v, name: v ? `${v}만` : '없음' }))} />
            <p className="sub" style={{ marginTop: 6 }}>{d.founderPay === 0 ? '대표도 생활이 있습니다. 매달 지치는 속도가 빨라집니다.' : d.founderPay < 250 ? '버틸 수는 있지만 의욕이 조금 낮아집니다.' : '생활이 되는 급여입니다.'}</p></section>
          <section className="sec"><h2 className="hd2">개발 시간의 순서</h2>
            <Seg label="개발 시간의 순서" value={d.priority} onPick={v => setDraft(set, () => ({ priority: v }))} list={PRIORITY.map(p => ({ id: p.id, name: p.name }))} />
            <p className="sub" style={{ marginTop: 6 }}>{PRIORITY.find(p => p.id === d.priority)!.desc}</p></section>
          <section className="sec"><h2 className="hd2">매달 홍보비</h2>
            <Seg label="홍보비" value={d.ad} onPick={v => setDraft(set, () => ({ ad: v }))} list={AD.map(v => ({ id: v, name: v ? `${v}만` : '없음' }))} />
            <p className="sub" style={{ marginTop: 6 }}>문의가 조금 늘어납니다. 계약을 만들어 주지는 않습니다.</p></section>
          <section className="sec"><h2 className="hd2">함께 팔 보조 상품</h2>
            <Options label="보조 상품" value={d.side} onPick={v => setDraft(set, () => ({ side: v }))} list={SIDE.map(s => ({ id: s.id, title: s.name, desc: s.desc }))} />
            <p className="tiny" style={{ marginTop: 6 }}>짧은 일로 급여일을 넘기고 고객 근거를 얻지만, 제품에 쓸 시간이 줄어듭니다.</p></section>
        </>
      )}
    </Shell>
  )
}
