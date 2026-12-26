import {
  MISSIONS, appointmentFor, boardAgenda, counsel, directorOf, eligibleStaff, fieldMetrics, mandate,
  type Appointment, type GameState, type Mission, type MonthPlan,
} from '../../engine'
import { setDraft, setPlan, useApp } from '../store'
import { Btn, Chips, Options, Seg } from './common'
import { Face } from '../pixel/Scenes'
import { lookOf } from '../pixel/people'
import { num } from '../text'

const vision: Record<Mission, string> = {
  field: '교육이 끝난 뒤에도 현장이 직접 개선할 수 있도록',
  quality: '고객이 안심하고 다음 납품을 맡길 수 있도록',
  reuse: '여러 기관이 같은 제품을 함께 쓸 수 있도록',
}

export function boardLine(s: GameState) {
  const seat = s.governance!.seat!, m = fieldMetrics(s)
  const point = seat.mission === 'quality' ? `검수 ${m.accepted}건, 완납은 ${m.paid}건이에요.` :
    seat.mission === 'reuse' ? `지금 모듈은 ${Math.floor(s.product.modules)}점이에요.` :
      m.reserve < 0 ? '고정비와 세금부터 확인해요.' : '먼저 현장에서 들은 요구를 확인해요.'
  return `“${MISSIONS[seat.mission].goal}.” 올해의 약속이죠. ${point}`
}

function AppointmentPicker({ s, value, onChange }: { s: GameState; value: Appointment; onChange: (next: Appointment) => void }) {
  const p = s.staff.find(x => x.id === value.id)!
  const mission = MISSIONS[value.mission], prior = s.governance!.granted[p.id] ?? 0
  return <div className="stack sm">
    <Chips label="사내이사" value={value.id} onPick={id => onChange({ ...value, id, bp: id === value.id ? value.bp : 0 })}
      list={s.staff.map(x => ({ id: x.id, name: x.alias }))} />
    <div className="row">
      <span className="photo"><Face look={lookOf(p.id)} head expr="focus" /></span>
      <p><b>{p.alias}</b> · {p.archetype}<br /><span className="sub">“{counsel(p)[0]}”</span></p>
    </div>
    <div className="g2">
      <div><h3>미션</h3><Seg label="미션" value={value.mission} onPick={mission => onChange({ ...value, mission })}
        list={(Object.keys(MISSIONS) as Mission[]).map(id => ({ id, name: MISSIONS[id].name }))} /></div>
      <div><h3>스톡옵션 목표</h3><Seg label="스톡옵션 목표" value={value.bp} onPick={bp => onChange({ ...value, bp })}
        list={([0, 50, 100] as const).map(id => ({ id, name: id / 100 + '%' }))} /></div>
    </div>
    <p className="sub">{mission.goal}. 분기 점검 항목은 {mission.metric}입니다. 옵션과 근속에 따라 효과가 커지고 이사는 피로가 쌓입니다.</p>
    <p className="tiny">게임 속 직책과 보상입니다. 6개월 기여 시 대표 지분에서 차액만 이전합니다. {prior > 0 && `이미 확정한 ${prior / 100}%p는 남습니다. `}교체·이동·퇴사 시 미확정분은 사라집니다.</p>
  </div>
}

export function StartingDirector({ s }: { s: GameState }) {
  const { set } = useApp()
  if (!s.governance) return null
  const value = s.governance.seat
  return <section className="sec">
    <h2>첫 사내이사 · 한 명</h2>
    {value ? <AppointmentPicker s={s} value={value} onChange={appointment => setDraft(set, () => ({ appointment }))} /> :
      <p className="sub">혼자 시작하면 첫 채용 다음 달에 이사를 정합니다.</p>}
  </section>
}

export function BoardCard({ s, plan }: { s: GameState; plan: MonthPlan }) {
  const { set } = useApp()
  const a = boardAgenda(s), g = s.governance
  if (!a || !g) return null
  const p = directorOf(s), seat = g.seat, boost = p && mandate(g, p)
  const staff = eligibleStaff(s, plan)
  const selection = appointmentFor(staff, plan.appointment ?? seat ?? undefined)
  const confirmed = !!selection && selection.id === plan.appointment?.id
  const leaving = !!seat && plan.letGo?.includes(seat.id)
  const m = fieldMetrics(s)
  const notes = s.log.filter(l => l.kind === 'board' && l.month === s.turn && (!g.contact?.clue || !String(l.p.text).includes(g.contact.clue)))
  return <article id="board" className="stack">
    {a.elect && selection && <section className="stack sm">
      <h2>{a.season}년차 · {seat ? '유지하거나 교체하기' : '빈 이사 자리 채우기'}</h2>
      <AppointmentPicker s={{ ...s, staff }} value={selection} onChange={appointment => setPlan(set, () => ({ appointment }))} />
      <Btn wide main={!confirmed} onClick={() => setPlan(set, () => ({ appointment: selection }))}>
        {confirmed ? '선임과 미션 확인함' : '이 구성으로 선임과 미션 확인'}
      </Btn>
    </section>}
    {a.elect && !selection && <p className="note amber">남는 팀원이 없어 선임을 다음 채용 뒤로 미룹니다.</p>}
    {leaving && <p className="note amber">계약 종료를 선택했습니다. 이사직은 끝나며 이번 달 이사 대안은 보류됩니다.</p>}
    {a.cases.map(c => <section key={c.id} className="stack sm">
      <h2>{c.title}</h2>
      <p className={g.contact?.stage === 'risk' && c === a.ally ? 'note red' : 'sub'}>{c.story}</p>
      <Options cols label={c.title} value={leaving && plan.events?.[c.id] === 'advise' ? undefined : plan.events?.[c.id]} list={leaving ? c.choices.filter(x => x.id !== 'advise') : c.choices}
        onPick={v => setPlan(set, x => ({ events: { ...x.events, [c.id]: v } }))} />
    </section>)}
    {!a.ally && g.contact && <p className="note">{g.contact.name} · {g.contact.clue}</p>}
    {notes.length > 0 && <section><h3>지난달 결정 기록</h3>{notes.map(l => <p key={l.id} className={l.tone === 'bad' ? 'note red' : 'sub'}>{l.p.text}</p>)}</section>}
    {p && seat ? <section className="stack sm">
      <h2>{p.alias} · 사내이사</h2>
      <p className="note">비전 · {vision[seat.mission]} {MISSIONS[seat.mission].goal}.</p>
      <p>{g.advisedSeason === a.season ? '올해 조언을 사용했습니다.' : '중요한 결정을 앞두면 연 1회 대안을 낼 수 있습니다.'}</p>
      <dl className="kv num">
        <dt>현재 분기 효과</dt><dd>{boost ? `${MISSIONS[seat.mission].metric} +${boost}` : '중단'}</dd>
        <dt>신뢰 / 의욕 / 피로</dt><dd>{g.trust} / {Math.floor(p.morale)} / {Math.floor(p.fatigue)}</dd>
        <dt>기여 / 목표 / 확정 누계</dt><dd>{g.service}/6개월 · {seat.bp / 100}% · {(g.granted[p.id] ?? 0) / 100}%p</dd>
        <dt>대표 지분</dt><dd>{(s.cap.find(x => x.id === 'founder')!.bp / 100).toFixed(2)}%</dd>
      </dl>
      <p className="tiny">기본 +0.5, 6개월 기여 +0.25, 옵션 0.5%p당 +0.25. 매달 의욕에도 반영합니다. 신뢰·의욕 40 미만, 피로 80 이상 또는 부재 시 중단합니다. 집중 근무와 미지급은 신뢰를 깎습니다.</p>
    </section> : <p className="note">사내이사 공석 · 재직 중인 팀원에게만 맡길 수 있습니다.</p>}
    <section className="sec"><h3>기관 간 재사용 준비</h3>
      <p className="sub">완납 {m.paid}/1건 · 보안 {Math.floor(s.product.secure)}/35 · 모듈 {Math.floor(s.product.modules)}/12 · 증빙 {m.proof}/4</p>
      <p className="tiny">증빙은 완납 건수에 문서화 25점마다 1점, 고객 근거 30점마다 1점을 더합니다. {!s.config.months && ' 공동 조달은 30·54개월차입니다.'}</p>
    </section>
  </article>
}

export function BoardResult({ s }: { s: GameState }) {
  const g = s.governance
  if (!g) return null
  const m = fieldMetrics(s)
  return <section className="sheet">
    <h2>현장과 사람</h2>
    <dl className="kv num" style={{ marginTop: 8 }}>
      <dt>이사 대안 채택</dt><dd>{g.advice}회</dd>
      <dt>검수 / 전액 수금</dt><dd>{m.accepted}건 / {m.paid}건</dd>
      <dt>기관 간 재사용 검수</dt><dd>{g.reuse}건</dd>
      <dt>검증된 귀인 / 위험 경고</dt><dd>{g.verified}명 / {g.warnings}건</dd>
      <dt>미확인 협업 손실</dt><dd>{num(g.losses)}만원</dd>
    </dl>
  </section>
}
