import { useEffect, useState } from 'react'
import { ARCHETYPES, COEF, GRADE_NAME, ROLES, ROLE_NAMES, SKILLS, isOld, isStormy, offerAccepted, postPace, offerChance, offerSalary, resolveCandidate, seatMore, severanceOf, type GameState, type MonthPlan, type OfferKind, type Person, type Role, type RoleAlloc } from '../../../engine'
import { Btn, DriverList, IndexTabs, Sheaf, Meter, Sheet, Switch, cx } from '../../components/common'
import { Bottlenecks, Recipes } from '../../components/Recipes'
import { LEVEL_NAME, ResumeCard, ResumeDetail, SkillEvidence } from '../../components/Resume'
import { CoverageWhy, RoleBoard } from '../../components/RoleBoard'
import { evidenceOf, leaving, recommend, type Derived } from '../../derive'
import { lineOf } from '../../lines'
import { Face, OfficeScene, Pix, Typed } from '../../pixel/Scenes'
import { lookOf, type Expr } from '../../pixel/people'
import { setPlan, useApp } from '../../store'
import { josa, num, won } from '../../text'

const moodOf = (p: Person): Expr => (p.fatigue > 58 ? 'tired' : p.morale < 46 ? 'worry' : p.morale > 70 && p.fatigue < 25 ? 'happy' : 'ok')
const roleOf = (a: RoleAlloc) => ROLES.reduce((x, r) => (a[r] > a[x] ? r : x), 'build' as Role)

export function People({ d, plan }: { d: Derived; plan: MonthPlan }) {
  const { app, set } = useApp()
  const g = app.game!, s = g.state
  const [why, setWhy] = useState<Role | 'fatigue' | null>(null)
  const [who, setWho] = useState<string | null>(null)
  const all = [s.founder, ...s.staff.filter(p => !plan.letGo?.includes(p.id))]
  // 인사이동에서 자리를 골라 두었다면 옮긴 뒤의 배분에서 시작한다
  const alloc: Record<string, RoleAlloc> = Object.fromEntries([d.v.founder, ...d.v.staff].map(p => [p.id, p.alloc]))
  const change = (id: string, a: RoleAlloc) => setPlan(set, () => ({ alloc: { ...alloc, [id]: a } }))
  const [leaf, setLeaf] = useState<'who' | 'role' | 'hire' | 'mix'>(app.peek ?? 'who')
  useEffect(() => { if (app.peek) set(a => ({ ...a, peek: undefined })) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="view sm"><OfficeScene s={s} plan={plan} months={d.stay.months} still={!app.prefs.motion} onPerson={setWho} label={`사무실에 ${all.length}명이 앉아 있다.`} /></div>
      <div className="panel">
      <h1 className="sr">사람 {all.length}명</h1>
      <IndexTabs label="인사 서류" panel="sheet" at={leaf} onPick={v => setLeaf(v as typeof leaf)} list={[{ id: 'who', name: '사람', icon: 'heart' }, { id: 'role', name: '역할', icon: 'check' }, { id: 'hire', name: '채용', icon: 'paper' }, { id: 'mix', name: '조합', icon: 'puzzle' }]} />
      <Sheaf name="인사 서류" tab k={leaf}>
      {leaf === 'role' && <section className="sec">
        <h2 className="hd2">역할 나누기</h2>
        <RoleBoard people={all.map(p => ({ id: p.id, alias: p.alias, job: p.archetype, away: p.away }))} alloc={alloc} metrics={d.m} sector={s.sector} onChange={change} />
        <div className="chips" style={{ marginTop: 10 }}>
          <Btn small onClick={() => setPlan(set, () => ({ alloc: recommend(d.v) }))}>지금 필요에 맞게 추천</Btn>
          {plan.alloc && <Btn small onClick={() => setPlan(set, () => ({ alloc: undefined }))}>되돌리기</Btn>}
        </div>
        <div className="row wrap" style={{ gap: '0 16px' }}>{ROLES.filter(r => d.m.coverage[r] < 60).slice(0, 3).map(r => <button key={r} type="button" className="link" onClick={() => setWhy(r)}>{josa(ROLE_NAMES[r], '이/가')} 왜 {Math.round(d.m.coverage[r])}%인가요</button>)}</div>
        <Switch on={plan.flex ?? s.policies.flex} onChange={v => setPlan(set, () => ({ flex: v }))} title="급할 때 서로 돕기" desc={`어떤 역할이 60% 아래로 떨어지면 매달 사람당 최대 20%를 옮깁니다. ${isStormy(s.config) ? '직접 바꾼 사람은 석 달 동안 그대로 둡니다.' : '직접 바꾼 달에는 움직이지 않습니다.'}`} />
      </section>}

      {leaf === 'who' && <section className="sec">
        <div className="row between" style={{ marginBottom: 8 }}><h2>함께 일하는 사람</h2><button type="button" className="link" onClick={() => setWhy('fatigue')}>피로는 왜 변하나요</button></div>
        <ul>
          {all.map(p => (
            <li key={p.id} style={{ borderTop: '2px dotted var(--line)', padding: '10px 0' }}>
              <div className="row" style={{ alignItems: 'stretch', gap: 12 }}>
                <span className="photo"><Face look={lookOf(p.id)} expr={moodOf(p)} live={app.prefs.motion} /></span>
                <div className="grow"><h3 style={{ display: 'inline' }}>{p.alias}</h3> <span className="sub">{p.archetype}</span>{p.lead ? <span className="tag good" style={{ marginLeft: 6 }}><Pix a="crown" s={1} />팀장</span> : null}<p className="tiny num">{p.founder ? `월 ${plan.founderPay ?? s.policies.founderPay}만원` : `월 ${num(p.salary)}만원, ${p.tenure}개월째`}{p.equityBp ? `, 지분 ${(p.equityBp / 100).toFixed(1)}%` : ''}{p.setup > 0.5 ? ', 새 분야에 적응 중' : ''}{p.post?.left ? (postPace(p) < 1 ? ', 새 자리에 적응 중' : postPace(p) > 1 ? ', 바라던 자리에서 힘내는 중' : '') : ''}</p>
                  <div className="bars big num"><span>의욕</span><span className={cx('gauge', p.morale < 46 && 'low')} aria-hidden="true"><i style={{ width: `${p.morale}%` }} /></span><b>{Math.round(p.morale)}</b><span>피로</span><span className={cx('gauge', p.fatigue > 58 ? 'low' : 'mid')} aria-hidden="true"><i style={{ width: `${p.fatigue}%` }} /></span><b>{Math.round(p.fatigue)}</b></div></div>
                {!p.founder && <span style={{ alignSelf: 'center' }}><Btn small onClick={() => setWho(p.id)} aria-label={`${p.alias}님 자세히`}>자세히</Btn></span>}
              </div>
              {p.away > 0 && <p className="tiny" style={{ marginTop: 6 }}>{p.away}달 뒤 돌아옵니다.</p>}
              <Leaving d={d} p={p} />
            </li>
          ))}
        </ul>
        {plan.letGo?.length ? <p className="note amber" style={{ marginTop: 12 }}>이번 달에 {plan.letGo.map(id => s.staff.find(p => p.id === id)?.alias).join(', ')}님과 계약을 끝냅니다. <button type="button" className="inlink" onClick={() => setPlan(set, () => ({ letGo: undefined }))}>취소</button></p> : null}
        {s.alumni.length > 0 && <div style={{ marginTop: 14 }}><h3>함께했던 사람</h3><ul>{s.alumni.map(a => <li key={a.id} className="sub row"><Face look={lookOf(a.id)} head expr="ok" />{a.alias}님, {a.left}개월차까지{a.reason === 'scout' ? ' (다른 회사로)' : ''}</li>)}</ul></div>}
      </section>}

      {leaf === 'hire' && <Hiring d={d} plan={plan} />}

      {leaf === 'mix' && <><section className="sec"><h2>조합식</h2><p className="sub">이번 판에서 성립한 적 있는 조합 {s.seenSynergies.length}개</p><Recipes views={d.views} /></section>
      <section className="sec"><h2 className="hd2">지금 막히는 것</h2><Bottlenecks list={d.bott} /></section></>}
      </Sheaf>
      </div>
      {why && why !== 'fatigue' && <Sheet title={`${ROLE_NAMES[why]} 충족률 ${Math.round(d.m.coverage[why])}%`} onClose={() => setWhy(null)}><CoverageWhy m={d.m} role={why} sector={s.sector} /></Sheet>}
      {why === 'fatigue' && <Sheet title="지난달 피로가 변한 이유" onClose={() => setWhy(null)}><DriverList list={s.drivers.fatigue ?? []} /><p className="tiny" style={{ marginTop: 10 }}>모두에게 똑같이 적용되는 값입니다. 시간을 80% 이하로 배분하면 3이 더 풀리고, 100%를 채우면 1.5가 더 쌓입니다.</p></Sheet>}
      {who && <PersonSheet id={who} d={d} onClose={() => setWho(null)} />}
    </>
  )
}

/** 떠날지 모르는 사람 곁에 붙는 쪽지. 이번 달 결정을 바꾸면 확률도 따라 바뀐다. */
function Leaving({ d, p }: { d: Derived; p: Person }) {
  const x = leaving(d, p)
  if (!x) return null
  return <p className="note amber" style={{ marginTop: 8 }} aria-live="polite">{x.pct ? <><b className="num">이달 말에 떠날 확률 {x.pct}%.</b> {x.cost > 0 && `떠나면 퇴직 정산 ${won(x.cost)}이 나갑니다. `}맡은 시간을 줄이거나 ‘작전’에서 ‘쉬어 가기’를 고르면 내려갑니다.</> : '지금 고른 대로면 이달 말에는 떠나지 않습니다.'}</p>
}
const grownOf = (p: Person) => SKILLS.reduce((a, k) => a + p.skills[k] - p.baseSkills[k], 0)
/** 우리 회사에서 실제로 한 일. 장부와 기록에 있는 것만 적는다. */
function careerOf(s: GameState, p: Person): string[] {
  const l = s.log.filter(x => x.month >= p.hiredMonth), done = l.filter(x => x.kind === 'accepted').length, out = [`${p.hiredMonth ? `${p.hiredMonth}개월차에 합류` : '첫날부터 함께함'}, ${p.tenure}개월째`]
  if (s.product.released && s.product.releaseMonth >= p.hiredMonth) out.push(`${s.product.releaseMonth}개월차 제품 출시`)
  if (done) out.push(`함께 검수를 통과시킨 계약 ${done}건`)
  for (const x of l) if (x.p.who === p.alias) { if (x.kind === 'hrPromote') out.push(`${x.month}개월차 팀장`); if (x.kind === 'moved') out.push(`${x.month}개월차 ${ROLE_NAMES[x.p.from as Role]}에서 ${ROLE_NAMES[x.p.to as Role]} 자리로 옮김`); if (x.kind === 'scoutStay') out.push(`${x.month}개월차 월 ${num(Number(x.p.pay))}만원 제의를 거절하고 남음`) }
  if (grownOf(p) >= 1) out.push(`일하고 배우며 자란 역량 +${Math.round(grownOf(p))}`)
  return out
}

/** 한 사람의 지금 상태. 사무실에서 사람을 누르거나 사람 탭에서 연다. */
export function PersonSheet({ id, d, onClose }: { id: string; d: Derived; onClose: () => void }) {
  const { app, set } = useApp()
  const g = app.game!, s = g.state, p = id === 'founder' ? s.founder : s.staff.find(x => x.id === id) ?? s.founder, lv = p.founder ? 3 : evidenceOf(g, p), plan = app.plan ?? { month: s.turn + 1 }
  const [ask, setAsk] = useState(false)
  const cost = severanceOf(p)
  const k = resolveCandidate(p.id), al = plan.alloc?.[p.id] ?? p.alloc, main = roleOf(al), say = lineOf(s, p, main)
  return (
    <Sheet title={p.founder ? '대표(나)' : `${p.alias}님`} onClose={onClose}>
      <div className="row" style={{ alignItems: 'stretch', marginBottom: 12 }}><span className="photo"><Face look={lookOf(p.id)} s={2} expr={moodOf(p) === 'ok' ? 'talk' : moodOf(p)} live={app.prefs.motion} pose={moodOf(p) === 'happy' ? 'wave' : 'stand'} /></span><p className="dialog grow" style={{ display: 'grid', alignItems: 'center' }}><Typed text={say} still={!app.prefs.motion} /></p></div>
      <Meter name="의욕" value={p.morale} />
      <div className="meter"><span>피로</span><span className={`bar ${p.fatigue > 65 ? 'low' : p.fatigue > 45 ? 'mid' : ''}`} aria-hidden="true"><i style={{ width: `${p.fatigue}%` }} /></span><span className="v num">{Math.round(p.fatigue)}</span></div>
      <p className="sub" style={{ margin: '6px 0 12px' }}>{ROLES.filter(r => al[r] > 0).sort((a, b) => al[b] - al[a]).map(r => `${ROLE_NAMES[r]} ${al[r]}%`).join(', ') || '맡은 일이 없습니다'}. <button type="button" className="inlink" onClick={() => { onClose(); set(a => ({ ...a, tab: 'people' })) }}>역할 바꾸기</button></p>
      {!p.founder && <p className="sub">{p.archetype}. {lv === 3 ? '석 달 넘게 함께 일해 추정이 가장 정확합니다.' : `${LEVEL_NAME[lv]}까지 본 추정입니다. 석 달을 함께 일하면 더 정확해집니다.`}</p>}
      {!p.founder && <div style={{ margin: '12px 0' }}><SkillEvidence seed={s.config.seed} id={p.id} level={lv} truth={p.skills} limit={6} /></div>}
      {p.founder && p.grown > 1 && <p className="note">창업한 뒤 역량이 모두 {Math.round(p.grown)}점 자랐습니다.</p>}
      {!p.founder && <div className="note" style={{ marginBottom: 10 }}><b>이력서에 더해진 줄</b><ul className="added">{careerOf(s, p).map(x => <li key={x}>{x}</li>)}</ul></div>}
      {k && <details><summary>처음 냈던 이력서</summary><ResumeCard id={p.id} no={1} /></details>}
      {!p.founder && <div className="rule" />}
      {p.founder ? null : !ask ? <button type="button" className="link" style={{ color: 'var(--stamp)' }} disabled={plan.letGo?.includes(p.id)} onClick={() => setAsk(true)}>계약 끝내기</button> : (
        <div className="stack sm">
          <p><b>{p.alias}님과 계약을 끝내면</b> 정산과 전환 지원에 {won(cost)}이 들고, 하던 일이 {s.docs < 30 ? '크게 ' : ''}밀립니다. 남은 사람의 의욕은 7 떨어집니다.</p>
          <div className="row"><Btn small onClick={() => setAsk(false)}>그대로 함께</Btn><Btn small warn onClick={() => { setPlan(set, q => ({ letGo: [...(q.letGo ?? []), p.id], hires: q.hires, alloc: undefined })); onClose() }}>이번 달에 끝낸다</Btn></div>
        </div>
      )}
    </Sheet>
  )
}

/** 공고로 온 사람이 아니면 어디서 왔는지 적는다 */
const FROM: Record<string, string | undefined> = { season: '시즌', intro: '소개', walkin: '우편함' }
function Hiring({ d, plan }: { d: Derived; plan: MonthPlan }) {
  const { app, set } = useApp()
  const g = app.game!, s = g.state, b = d.brief
  const [open, setOpen] = useState<string | null>(null)
  const pool = s.pool.filter(x => x.until >= b.month)
  const want = plan.hires ?? []
  const full = s.staff.length + want.length >= 9
  const c = open ? resolveCandidate(open) : null
  const lvOf = (id: string) => (g.run.setup.samples.includes(id) ? 2 : g.run.setup.interviews.includes(id) ? 1 : 0) as 0 | 1 | 2
  return (
    <section className="sec">
      <h2>더 뽑기</h2>
      {b.hr && <p className="note" style={{ marginBottom: 8 }}><b>인사 시즌.</b> 이번 달에는 공고 간격과 상관없이 뽑을 수 있습니다.</p>}
      <p className="sub">{pool.length ? `지금 연락이 닿는 지원자 ${pool.length}명입니다. 기다려 주는 기간이 저마다 다릅니다.` : '지금 연락이 닿는 지원자가 없습니다.'}</p>
      <ul style={{ marginTop: 8 }}>
        {pool.map(x => {
          const k = resolveCandidate(x.id)!, h = want.find(w => w.id === x.id)
          return (
            <li key={x.id} style={{ borderTop: '2px dotted var(--line)' }}>
              <button type="button" className="row between" style={{ width: '100%', minHeight: 56 }} onClick={() => setOpen(x.id)}>
                <Face look={lookOf(x.id)} head />
                <span className="grow" style={{ marginLeft: 4 }}><b>{k.alias}</b> <span className="sub">{k.archetypeName}</span>{FROM[x.source] && <span className="tag good" style={{ marginLeft: 6 }}>{FROM[x.source]}</span>}<br /><span className="tiny num">월 {num(k.salary)}만원, {GRADE_NAME[k.grade]}, {x.until - b.month + 1}달 기다림</span></span>
                <span className={h ? 'tag bad' : 'tag'}>{h ? '채용 예정' : '이력서'}</span>
              </button>
            </li>
          )
        })}
      </ul>
      <div className="rule" />
      {b.hireOpen ? <Switch on={!!plan.postJob} onChange={v => setPlan(set, () => ({ postJob: v }))} title="채용 공고 내기" desc={`${COEF.cost.post}만원. 다음 달부터 새 지원자 ${isOld(s.config) ? 3 : 4}명을 볼 수 있습니다. 석 달에 한 번 낼 수 있습니다.`} /> : <p className="sub">{b.hireWhy}</p>}
      {want.length > 0 && <p className="note" style={{ marginTop: 8 }}>이번 달에 {want.length}명에게 제안합니다. {want.some(w => w.offer !== 'standard') ? '조건을 낮춘 제안은 거절할 수 있습니다. ' : ''}모두 합류하면 월 고정비가 약 {num(d.hireCost)}만원 늘어납니다{seatMore(s, want.length) > 0 && `(더 넓은 사무실 ${num(seatMore(s, want.length))}만원 포함)`}. 첫 달은 55%만 일합니다.</p>}
      {open && c && (
        <Sheet title={`${c.alias}님의 이력서`} onClose={() => setOpen(null)}>
          <ResumeCard id={open} no={pool.findIndex(x => x.id === open) + 1} picked={want.some(w => w.id === open)} sampled={g.run.setup.samples.includes(open)} />
          <div style={{ marginTop: 14 }}><ResumeDetail seed={s.config.seed} id={open} level={lvOf(open)} /></div>
          <div className="stack sm" style={{ marginTop: 14 }}>
            {want.some(w => w.id === open)
              ? <Btn wide onClick={() => { setPlan(set, p => ({ hires: p.hires?.filter(w => w.id !== open) })); setOpen(null) }}>채용 취소</Btn>
              : (['standard', 'lean', 'equity'] as OfferKind[]).map(kind => (
                <Btn key={kind} wide main={kind === 'standard'} disabled={full} onClick={() => { setPlan(set, p => ({ hires: [...(p.hires ?? []), { id: open, offer: kind }] })); setOpen(null) }}>
                  {kind === 'standard' ? '희망대로' : kind === 'lean' ? '급여 −8%로' : '급여 −14%와 지분으로'}<small>{num(offerSalary(c.salary, kind))}만{kind === 'standard' ? '' : `, 수락 ${Math.round(offerChance(open, kind) * 100)}%`}</small>
                </Btn>
              ))}
            <p className="tiny">{full ? '팀은 대표 포함 10명까지입니다. ' : ''}{seatMore(s, want.length + 1) > seatMore(s, want.length) && !want.some(w => w.id === open) ? `이 사람이 오면 사무실도 넓혀야 해서 급여 말고 한 달에 ${num(seatMore(s, want.length + 1) - seatMore(s, want.length))}만원이 더 듭니다. ` : ''}결재한 달에 답이 옵니다. 거절하면 이번 달에는 합류하지 않습니다.</p>
          </div>
        </Sheet>
      )}
    </section>
  )
}
export { ARCHETYPES, offerAccepted }
