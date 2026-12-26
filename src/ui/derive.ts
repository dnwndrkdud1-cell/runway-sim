import { ROLES, ROLE_NAMES, available, bonusOf, bottlenecks, capacityLoad, currentNeed, fixedCosts, fresh, lastOf, monthBrief, movedTeam, movesOf, offerSalary, previewMonth, resolveCandidate, roleSkill, ruleViews, runway, seatMore, suggestAlloc, teamMetrics, UNANSWERED, QUIT_LINE, floorOf, hookOf, inWork, oddsNow, quitRisk, settleOf, type EventInstance, type EvidenceLevel, type GameId, type GameState, type MonthPlan, type MonthPreview, type Person, type Role, type RoleAlloc, type Run } from '../engine'
import { boardAgenda, boardPending } from '../engine/governance'
import type { Game } from './store'
import { won } from './text'

/** 이번 달 계획을 미리 얹어 본 상태. 예상 화면에만 쓰고 엔진 상태는 건드리지 않는다. */
export function withPlan(s: GameState, p: MonthPlan | null): GameState {
  if (!p) return s
  const pick = <K extends keyof GameState['policies']>(k: K) => (p as Partial<GameState['policies']>)[k] ?? s.policies[k]
  const re = (x: Person): Person => ({ ...x, alloc: p.alloc?.[x.id] ?? x.alloc }), v = p.move ? movesOf(s) : null
  const base = { ...s, founder: re(s.founder), staff: s.staff.filter(x => !p.letGo?.includes(x.id)).map(re), policies: { ...s.policies, flex: pick('flex') } }
  // 이번 달 인사이동에서 고른 자리까지 얹어 충족률을 미리 보인다
  const team = v ? movedTeam(base, v, p.move!, s.turn + 1, p.alloc) : base
  return {
    ...base, founder: team.founder, staff: team.staff,
    policies: { ...s.policies, priority: pick('priority'), side: pick('side'), ad: pick('ad'), focus: pick('focus'), founderPay: pick('founderPay'), autoSign: pick('autoSign'), flex: pick('flex'), workMode: p.workMode ?? 'normal' },
    saas: { ...s.saas, price: p.price ?? s.saas.price },
  }
}
export function derive(s: GameState, plan: MonthPlan | null, fast = false) {
  const v = withPlan(s, plan)
  const brief = monthBrief(s), m = teamMetrics(v), f = fixedCosts(v)
  // 반드시 답해야 하는데 아직 고르지 않은 서류는 값을 넣지 않고 셈한다. 고르지도 않은 답의 값을 몰래 빼 두면 화면의 수가 제 말을 뒤집는다.
  const events = { ...plan?.events }
  for (const e of brief.events) if (mustAnswer(e, plan, fast) && !events[e.id]) events[e.id] = UNANSWERED
  const board = boardAgenda(s)
  for (const c of board?.cases ?? []) if (!events[c.id]) events[c.id] = UNANSWERED
  const draft: Partial<MonthPlan> = { ...plan, events, ...(brief.draft && !plan?.relic ? { relic: UNANSWERED } : {}), ...(brief.stand && !plan?.stand ? { stand: { how: UNANSWERED as GameId } } : {}) }
  const hireCost = (plan?.hires ?? []).reduce((a, h) => { const c = resolveCandidate(h.id); return a + (c ? Math.round(offerSalary(c.salary, h.offer) * 1.12) : 0) }, 0) + seatMore(s, plan?.hires?.length ?? 0)
  const next = previewMonth(s, draft)
  return { v, brief, board, boardMissing: boardPending(s, plan), m, odds: oddsNow(s, plan ?? {}), bonus: bonusOf(s.activeSynergies), fixed: f, draft, next, points: next.points, stay: stayOf(s, next, f.total), views: ruleViews(v, m), bott: bottlenecks(v, m, f.total), hireCost }
}

/** 얼마나 버티는가. 활주로 불빛, 위쪽 판, 결산의 말이 모두 이 한 값을 쓴다. */
export interface Stay {
  /** 켜질 불의 수로 쓰는 달수. 0이면 이미 밀린 것 */
  months: number
  tone: 'ok' | 'mid' | 'low'
  /** 위쪽 판에 들어가는 짧은 말 */
  short: string
  /** 문장으로 */
  line: string
  basis: string
}
/** 한 푼도 못 버는 것으로 보고 고정비로만 센다. 잘 번 달이 이어져도 부풀지 않고, 통장이 줄지 않았는데 줄어들지도 않는다. */
export function stayOf(s: GameState, next: MonthPreview, fixed: number): Stay {
  const left = lastOf(s.config) - s.turn, basis = `통장을 한 달 고정비 ${Math.round(fixed).toLocaleString('ko-KR')}만원으로 나눈 값입니다`
  if (s.payables.length) return { months: 0, tone: 'low', short: '0개월', line: '밀린 돈부터 갚아야 합니다.', basis: '밀린 돈이 있으면 버틸 달을 세지 않습니다' }
  // 정해진 입금과 지출만으로도 곧 모자라면 그 달을 먼저 말한다
  const k = next.points.findIndex(p => p.base < 0), when = k === 0 ? '이번 달' : '다음 달'
  if (k === 0 || k === 1) return { months: k, tone: 'low', short: `${when} 모자람`, line: `이대로면 ${when} 급여일에 돈이 모자랍니다.`, basis: '정해진 입금과 지출로 본 예상입니다' }
  const n = available(s) / Math.max(1, fixed)
  if (n >= left) return { months: 12, tone: 'ok', short: '끝까지 버팀', line: `한 푼도 못 벌어도 남은 ${left}개월을 버팁니다.`, basis }
  if (n > 24) return { months: 12, tone: 'ok', short: '24개월 넘게', line: '한 푼도 못 벌어도 24개월 넘게 버팁니다.', basis }
  return { months: n, tone: n < 1.5 ? 'low' : n < 3 ? 'mid' : 'ok', short: `${n.toFixed(1)}개월 버팀`, line: `한 푼도 못 벌면 ${n.toFixed(1)}개월을 버팁니다.`, basis }
}
/** 장부에 적는 런웨이: 가용 현금 ÷ 최근 석 달 평균 순유출. 번 돈이 더 많으면 수를 쓰지 않는다. */
export function flowLine(s: GameState): string {
  const r = runway(s)
  if (r.basis === 'plan') return '아직 결산한 달이 없습니다.'
  return r.months === null ? `최근 ${r.span}개월은 번 돈이 쓴 돈보다 많아 런웨이를 셈하지 않습니다.` : `최근 ${r.span}개월 평균으로는 한 달에 ${Math.round(r.burn).toLocaleString('ko-KR')}만원씩 줄었습니다. 이 흐름이면 런웨이는 ${r.months > 60 ? '60개월이 넘습니다' : `${r.months.toFixed(1)}개월입니다`}.`
}
export type Derived = ReturnType<typeof derive>
/** 떠날지 모르는 사람이 이달 말에 떠날 확률(%)과 그때 나갈 퇴직 정산. 지금 고른 결정대로 한 달을 보낸 뒤의 피로와 의욕으로 셈한다. 떠날 걱정이 없는 사람은 null */
export function leaving(d: Derived, p: Person): { pct: number; cost: number } | null {
  if (p.founder || !p.warned || p.warned !== d.v.turn) return null
  const a = d.next.after, x = a.staff.find(q => q.id === p.id), r = x && !hookOf(a, 'stay') ? quitRisk(x).risk : 0
  return { pct: r > QUIT_LINE ? Math.round(r * 100) : 0, cost: settleOf(x ?? p, x ? 0 : 1) }
}

/** 채용 전 면접·샘플로 좁힌 구간은 입사 뒤에도 유지된다. */
export const evidenceOf = (g: Game, p: Person): EvidenceLevel => {
  if (p.founder) return 3
  const known: EvidenceLevel = g.run.setup.samples.includes(p.id) ? 2 : g.run.setup.interviews.includes(p.id) ? 1 : 0
  return Math.max(p.evidence, known) as EvidenceLevel
}
export const recommend = (s: GameState): Record<string, RoleAlloc> => {
  const m = teamMetrics(s), people = [s.founder, ...s.staff], need = currentNeed(s, m), who = people.map(p => ({ id: p.id, founder: p.founder, skills: p.skills }))
  // 받아 둔 일이 석 달 가까이 쌓였는데 추천을 따르면 더 쌓이는 일이 없게, 막힌 쪽의 필요량을 조금씩 키워 본다
  const load = (al?: Record<string, RoleAlloc>) => { const v = al ? withPlan(s, { month: s.turn + 1, alloc: al }) : s; return capacityLoad(v, teamMetrics(v)) }, now = load()
  const more = (k: number) => suggestAlloc(s, who, { ...need, build: need.build * (now.build > 2 ? k : 1), deliver: need.deliver * (now.deliver > 2 ? k : 1) }, floorOf(s.config))
  let out = more(1)
  for (const k of [1.25, 1.6, 2.1, 2.8]) { if (load(out).months <= Math.max(2.2, now.months)) break; out = more(k) }
  // 인사이동으로 막 옮긴 사람의 자리는 석 달 동안 그대로 둔다
  for (const p of s.staff) if (fresh(p, s.turn + 1)) out[p.id] = { ...p.alloc }
  const free = people.filter(p => !fresh(p, s.turn + 1))
  // 장부를 볼 사람이 없으면 추천을 따르자마자 '장부 없는 통장'이 된다. 재무가 45%에 닿을 때까지 가장 알맞은 사람의 시간을 10%씩 옮긴다.
  const fin = (p: Person) => roleSkill(p.skills, s.sector, 'finance')
  for (let i = 0; i < 4 && teamMetrics(withPlan(s, { month: s.turn + 1, alloc: out })).coverage.finance < 45; i++) {
    const top = (p: Person) => ROLES.reduce((a, r) => (r !== 'finance' && out[p.id][r] > out[p.id][a] ? r : a), 'build' as Role)
    const p = free.filter(x => out[x.id][top(x)] >= 30).sort((a, b) => fin(b) - fin(a))[0]
    if (!p) break
    const r = top(p), next = { ...out, [p.id]: { ...out[p.id], [r]: out[p.id][r] - 10, finance: out[p.id].finance + 10 } }
    if (load(next).months > Math.max(2.2, now.months)) break // 장부보다 밀린 납품이 급하다
    out = next
  }
  return out
}
/** 내가 고르지 않아 기본값으로 처리된 사건인가 */
export const byDefault = (run: Run, month: number, id: string) => { const p = run.plans[month - 1]; return !!p && (!!p.auto || !p.events?.[id]) }
/** 이번 달에 없던 일이 된 사건인가. 기세로 판을 뒤집으면 악재에는 답하지 않아도 된다. */
export const dodged = (e: { def: { flash?: string } }, plan: MonthPlan | null) => plan?.ult === 'dodge' && e.def.flash === 'blow'
/** 이 서류에 답해야 결재할 수 있는가. 압축에서도 파도, 폭풍, 기회, 악재, 모임은 대신 정하지 않는다. */
const mustAnswer = (e: EventInstance, plan: MonthPlan | null, fast: boolean) => !e.noop && !dodged(e, plan) && (!fast || !!e.def.wave || !!e.def.flash || !!e.def.twist || !!e.def.rope)
export const pending = (d: Derived, plan: MonthPlan | null, fast: boolean): string[] => [
  ...(d.brief.stand && !plan?.stand ? ['stand'] : []),
  ...(d.boardMissing ? ['board'] : []),
  ...d.brief.events.filter(e => mustAnswer(e, plan, fast) && !plan?.events?.[e.id]).map(e => `ev-${e.id}`),
  ...(d.brief.duel && plan?.play === undefined ? ['duel'] : []),
  ...(d.brief.draft && !plan?.relic ? ['relic'] : []),
  ...(d.brief.hr && d.brief.hr.items.some(i => !plan?.hr?.[i.id] && !plan?.letGo?.includes(i.id)) ? ['hr'] : []),
  ...(!fast && d.brief.move && d.brief.move.items.some(i => !plan?.move?.[i.id] && !plan?.letGo?.includes(i.id)) ? ['move'] : []),
]

/** 지금 회사를 가장 막고 있는 것 하나와 그 이유 */
export function blocker(d: Derived): { title: string; why: string; role?: Role } {
  // 곧 돈이 모자랄 달이 보이면 다른 무엇보다 먼저 말한다
  const [now, next] = d.next.points, short = now.base < 0 ? now : next && next.base < 0 ? next : null
  if (short) return { title: `${short === now ? '이번 달' : '다음 달'} 돈이 모자람`, why: `정해진 입금과 지출만 보면 급여일에 ${won(-short.base)}이 모자랍니다. 나갈 돈을 줄이거나 선금 있는 계약을 먼저 받으세요.` }
  const weak = ROLES.filter(r => d.m.coverage[r] < 30)
  if (!d.v.staff.length && d.v.turn) return { title: '함께 일하는 사람이 없음', why: '제품을 고치고 고객을 돌볼 사람이 없어 고객이 달마다 더 빨리 떠납니다. ‘사람’의 채용에서 공고를 내세요.' }
  if (weak.length > 2) return { title: `맡을 사람이 모자란 일 ${weak.length}가지`, why: `${weak.map(r => ROLE_NAMES[r]).join(', ')} 충족률이 30%에 못 미칩니다. ${d.v.contracts.some(inWork) ? '사람을 더 뽑거나 받은 일을 줄이세요.' : '‘사람’에서 역할을 나눠 맡기고, 모자라면 더 뽑으세요.'}` }
  const b = d.bott[0]
  if (b) return { title: b.name, why: `${b.reason}. ${b.fix}` }
  const r = ROLES.slice().sort((x, y) => d.m.coverage[x] - d.m.coverage[y])[0]
  if (d.m.coverage[r] < 60) return { title: `${ROLE_NAMES[r]} 충족률 ${Math.round(d.m.coverage[r])}%`, why: `필요한 처리량 ${d.m.need[r].toFixed(1)}점, 지금 ${d.m.power[r].toFixed(1)}점입니다.`, role: r }
  return { title: '크게 막힌 곳 없음', why: '이럴 때 다음 석 달의 입금을 확인해 두세요.' }
}
