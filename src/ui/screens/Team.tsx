import { useMemo, useState } from 'react'
import { GRADE_NAME, ROLES, ROLE_NAMES, bottlenecks, contextOf, fixedCosts, offerAccepted, offerChance, offerSalary, resolveCandidate, ruleViews, runway, seatPrice, teamMetrics, type OfferKind, type Role, type RoleAlloc } from '../../engine'
import { Btn, Dock, IndexTabs, Sheet, Shell, Switch, Talk } from '../components/common'
import { StartingDirector } from '../components/Governance'
import { Bottlenecks, Recipes } from '../components/Recipes'
import { LEVEL_NAME } from '../components/Resume'
import { CoverageWhy, RoleBoard } from '../components/RoleBoard'
import { Face, OfficeScene, Pix, Typed } from '../pixel/Scenes'
import { lookOf } from '../pixel/people'
import { configOf, levelOf, previewState, setDraft, suggested, useApp, type Draft } from '../store'
import { useDraftSave } from './useDraftSave'
import { josa, num } from '../text'

export function useTeam(d: Draft) {
  return useMemo(() => {
    const s = previewState(d), m = teamMetrics(s), f = fixedCosts(s), early = teamMetrics(previewState(d, false), 1)
    const views = ruleViews(s, m), bott = bottlenecks(s, m, f.total)
    const cov = ROLES.map(r => ({ r, v: m.coverage[r] })).sort((a, b) => b.v - a.v)
    const strong = [...views.filter(v => v.state === 'on').map(v => ({ t: v.name, d: v.effect })), ...cov.filter(c => c.v >= 65).map(c => ({ t: `${ROLE_NAMES[c.r]} 충족률 ${Math.round(c.v)}%`, d: '익숙해지면 필요한 만큼 해냅니다' })), ...views.filter(v => v.state === 'ready').map(v => ({ t: `${v.name}(아직)`, d: `근거가 쌓이면: ${v.effect}` }))].slice(0, 3)
    const weak = [...bott.map(b => ({ t: b.name, d: b.reason })), ...cov.slice().reverse().filter(c => c.v < 60).map(c => ({ t: `${ROLE_NAMES[c.r]} 충족률 ${Math.round(c.v)}%`, d: '이 일은 자주 밀립니다' }))].slice(0, 2)
    return { s, m, f, early, views, bott, strong, weak, rw: runway(s) }
  }, [d])
}

export function Team() {
  const { app, set, go, goBack } = useApp()
  const d = app.draft, c = configOf(d)
  useDraftSave(d)
  const t = useTeam(d)
  const [last, setLast] = useState(false)
  const remove = (id: string) => setDraft(set, x => ({ picks: x.picks.filter(q => q.id !== id), touched: false }))
  const [why, setWhy] = useState<Role | null>(null)
  const alloc = d.touched ? { ...suggested(d), ...d.alloc } : suggested(d)
  const people = [{ id: 'founder', alias: '대표', job: '나' }, ...d.picks.map(p => { const k = resolveCandidate(p.id)!; return { id: p.id, alias: k.alias, job: k.archetypeName } })]
  const change = (id: string, a: RoleAlloc) => setDraft(set, () => ({ alloc: { ...alloc, [id]: a }, touched: true }))
  const offer = (id: string, kind: OfferKind) => setDraft(set, x => {
    if (offerAccepted(c, id, kind)) return { picks: x.picks.map(p => (p.id === id ? { ...p, offer: kind } : p)) }
    return { refused: { ...x.refused, [id]: [...new Set([...(x.refused[id] ?? []), kind])] }, picks: x.picks.map(p => (p.id === id ? { ...p, offer: 'standard' } : p)) }
  })
  const n = d.picks.length, still = !app.prefs.motion
  const paper = d.picks.filter(p => levelOf(d, p.id) === 0)
  const [leaf, setLeaf] = useState<'sum' | 'role' | 'mix' | 'pay'>('sum')
  const low = ROLES.reduce((a, r) => (t.early.coverage[r] < t.early.coverage[a] ? r : a), 'build' as Role)
  const strong = t.strong[0], weak = t.weak[0], ready = t.views.filter(v => v.state === 'on' || v.state === 'ready').length
  const line = n === 0 ? '혼자 시작한다. 급여 걱정은 덜지만 하루는 24시간뿐이다.' : weak ? `${n + 1}명이 모였다. 마음에 걸리는 것은 하나, ${weak.t}.` : `${n + 1}명이 모였다. ${strong ? `${strong.t}, 이 정도면 해볼 만하다.` : '해볼 만하다.'}`
  return (
    <Shell title="팀 짜기" onBack={goBack} step={5} scrollKey={leaf}
      view={<OfficeScene s={t.s} plan={null} months={t.rw.months} still={still} label={`새 사무실. 대표와 팀원 ${n}명이 책상에 앉아 있다.`} />}
      talk={<Talk name="대표(나)" face={<Face look={lookOf('founder')} head s={2.4} expr={ready ? 'happy' : weak ? 'focus' : 'ok'} live={!still} />}><p><Typed text={line} still={still} /></p></Talk>}
      tabs={<IndexTabs label="팀 서류" panel="sheet" at={leaf} onPick={v => setLeaf(v as typeof leaf)} list={[{ id: 'sum', name: '한눈에', icon: 'star' }, { id: 'role', name: '역할', icon: 'check' }, { id: 'mix', name: '조합', icon: 'puzzle' }, { id: 'pay', name: '처우', icon: 'coin' }]} />}
      dock={<Dock note={<>매달 {num(t.f.total)}만원<br />{t.rw.months === null ? '지출 없음' : `${t.rw.months.toFixed(1)}개월 버팀`}</>}><Btn main onClick={() => go('budget')}>{n ? '예산 짜기' : '혼자 예산 짜기'}</Btn></Dock>}>
      {leaf === 'sum' && (
        <>
          <StartingDirector s={t.s} />
          <section className="sec">
            <h2>나 포함 {n + 1}명</h2>
            <dl className="kv num" style={{ marginTop: 6 }}>
              <dt>매달 나가는 돈</dt><dd><b>{num(t.f.total)}만원</b></dd>
              <dt>매출이 없다면</dt><dd><b>{t.rw.months === null ? '계산할 지출 없음' : `${t.rw.months.toFixed(1)}개월`}</b></dd>
              <dt>첫 달에 가장 모자란 일</dt><dd>{ROLE_NAMES[low]} {Math.round(t.early.coverage[low])}%</dd>
              <dt>{contextOf(d.context).name} 경험</dt><dd>{(['fit', 'transfer', 'unverified'] as const).map(g => [GRADE_NAME[g], d.picks.filter(p => resolveCandidate(p.id)!.grade === g).length] as const).filter(x => x[1]).map(x => `${x[0]} ${x[1]}명`).join(', ') || '나 혼자'}</dd>
            </dl>
          </section>
          <section className="sec g2">
            <div><h3>이 팀의 강점</h3>{t.strong.length ? <ul className="stack sm" style={{ marginTop: 6 }}>{t.strong.map(x => <li key={x.t} className="row" style={{ alignItems: 'flex-start' }}><Pix a="star" /><span><b>{x.t}</b><br /><span className="sub">{x.d}</span></span></li>)}</ul> : <p className="sub">아직 뚜렷하지 않습니다.</p>}</div>
            <div><h3>풀지 못한 병목</h3>{t.weak.length ? <ul className="stack sm" style={{ marginTop: 6 }}>{t.weak.map(x => <li key={x.t} className="row" style={{ alignItems: 'flex-start' }}><Pix a="warn" /><span><b>{x.t}</b><br /><span className="sub">{x.d}</span></span></li>)}</ul> : <p className="sub">모두 일에 익숙해지는 석 달 뒤에는 눈에 띄는 것이 없습니다.</p>}</div>
          </section>
          {n < 2 && <p className="note amber" style={{ marginTop: 14 }}>2~4명으로 시작하는 것을 권합니다. 그대로 시작할 수도 있습니다.</p>}
          {n > 3 && <p className="note amber" style={{ marginTop: 14 }}>{seatPrice(t.s) > 100 ? `대표까지 ${n + 1}명입니다. 다섯째 사람부터는 더 넓은 사무실 값으로 한 자리에 ${num(seatPrice(t.s))}만원이 붙고, 몸집이 클수록 벼랑에서 끌어올리기 어렵습니다.` : `${n}명이면 매달 ${num(t.f.total)}만원이 나갑니다. 좋은 사람을 한꺼번에 감당할 수 있는지는 다른 문제입니다.`}</p>}
          {paper.length > 0 && <p className="note" style={{ marginTop: 14 }}>서류만 본 사람이 {paper.length}명입니다: {paper.map(p => resolveCandidate(p.id)!.alias).join(', ')}. 실제 역량은 추정에서 ±15까지 다를 수 있습니다.</p>}
        </>
      )}
      {leaf === 'role' && (
        <section className="sec">
          <h2 className="hd2">역할 나누기</h2>
          <RoleBoard people={people} alloc={alloc} metrics={t.m} first={t.early} sector={d.sector} onChange={change} note="필요한 일을 얼마나 해낼 수 있는지, 추정 역량으로 계산한 값입니다. 새 팀원은 첫 달에 힘의 55%, 둘째 달에 80%만 냅니다." />
          <div className="chips" style={{ marginTop: 10 }}>
            <Btn small onClick={() => setDraft(set, () => ({ alloc: {}, touched: false }))} disabled={!d.touched}>추천 배분으로</Btn>
            {ROLES.filter(r => t.m.coverage[r] < 60).slice(0, 2).map(r => <button key={r} type="button" className="link" onClick={() => setWhy(r)}>{josa(ROLE_NAMES[r], '이/가')} 왜 {Math.round(t.m.coverage[r])}%인가요</button>)}
          </div>
          <Switch on={d.flex} onChange={v => setDraft(set, () => ({ flex: v }))} title="급할 때 서로 돕기" desc="어떤 역할이 60% 아래로 떨어지면 매달 사람당 최대 20%를 그쪽으로 옮깁니다. 직접 바꾼 사람은 석 달 동안 그대로 둡니다." />
        </section>
      )}
      {leaf === 'mix' && (
        <>
          <section className="sec">
            <h2>조합식</h2>
            <p className="sub" style={{ marginBottom: 6 }}>사람의 이름이 아니라 역량과 쓰는 시간, 쌓은 근거로 성립합니다.</p>
            <Recipes views={t.views} />
          </section>
          {t.bott.length > 0 && <section className="sec"><h2 className="hd2">병목</h2><Bottlenecks list={t.bott} /></section>}
        </>
      )}
      {leaf === 'pay' && !n && (
        <section className="sec stack">
          <h2>대표만 남았습니다</h2>
          <Btn wide onClick={goBack}>이력서에서 팀원 고르기</Btn>
        </section>
      )}
      {leaf === 'pay' && n > 0 && (
        <section className="sec">
          <h2>처우 제안</h2>
          <p className="sub">급여를 깎아도 능력은 그대로지만, 거절할 수 있습니다. 거절해도 원래 조건으로는 함께합니다.</p>
          <ul>
            {d.picks.map(p => {
              const k = resolveCandidate(p.id)!, no = d.refused[p.id] ?? []
              const row = (kind: OfferKind, name: string) => {
                const off = no.includes(kind)
                return <button key={kind} type="button" aria-pressed={p.offer === kind} disabled={off} onClick={() => (kind === 'standard' ? setDraft(set, x => ({ picks: x.picks.map(q => (q.id === p.id ? { ...q, offer: 'standard' } : q)) })) : offer(p.id, kind))}>{name}<br /><span className="num" style={{ font: '12px/1.4 var(--mini)', textShadow: 'none' }}>{off ? '거절함' : kind === 'standard' ? `${k.salary}만` : <>{offerSalary(k.salary, kind)}만<br />{p.offer === kind ? '수락함' : `수락 ${Math.round(offerChance(p.id, kind) * 100)}%`}</>}</span></button>
              }
              return (
                <li key={p.id} style={{ borderTop: '2px dotted var(--line)', padding: '12px 0', marginTop: 10 }}>
                  <div className="row" style={{ marginBottom: 8 }}><span className="photo"><Face look={lookOf(p.id)} head expr={no.length && p.offer === 'standard' ? 'worry' : 'ok'} /></span><p><b>{k.alias}</b> <span className="sub">{k.archetypeName}</span><br /><span className="tiny">{GRADE_NAME[k.grade]}, 근거 {LEVEL_NAME[levelOf(d, p.id)]}</span></p></div>
                  <div className="seg" role="group" aria-label={`${k.alias} 처우`}>{row('standard', '희망대로')}{row('lean', '급여 −8%')}{row('equity', '−14%와 지분')}</div>
                  <button type="button" className="link" onClick={() => n === 1 ? setLast(true) : remove(p.id)}>{k.alias}님 빼기</button>
                </li>
              )
            })}
          </ul>
          <p className="tiny">지분을 고르면 1.5%를 나눠 줍니다. 지분은 급여를 대신하지 않습니다.</p>
        </section>
      )}
      {last && n === 1 && (
        <Sheet title="마지막 팀원 빼기" onClose={() => setLast(false)}>
          <div className="stack">
            <p>{resolveCandidate(d.picks[0].id)!.alias}님을 빼면 대표 혼자 모든 일을 맡습니다. 어떻게 할까요?</p>
            <Btn main wide onClick={() => setLast(false)}>그대로 두기</Btn>
            <Btn wide onClick={() => { remove(d.picks[0].id); goBack() }}>빼고 이력서에서 다시 고르기</Btn>
            <Btn wide onClick={() => { remove(d.picks[0].id); setLast(false); setLeaf('sum') }}>빼고 혼자 준비하기</Btn>
          </div>
        </Sheet>
      )}
      {why && <Sheet title={`${ROLE_NAMES[why]} 충족률`} onClose={() => setWhy(null)}><CoverageWhy m={t.m} role={why} sector={d.sector} ramp={false} /></Sheet>}
    </Shell>
  )
}
