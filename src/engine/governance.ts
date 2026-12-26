import type { Book } from './economy'
import { allyBrief, resolveAlly, type Contact } from './ally'
import { fieldBrief, resolveField } from './field'
import { log } from './log'
import { clamp } from './rng'
import type { GameState, MonthPlan, Person, Role } from './types'
import { hasGovernance, lastOf } from './version'

export const MISSIONS = {
  field: { name: '현장', goal: '현장의 반복 작업을 덜어 준다', metric: '고객 근거' },
  quality: { name: '품질', goal: '약속한 품질로 납품한다', metric: '제품 신뢰도' },
  reuse: { name: '재사용', goal: '한 번 푼 문제를 다른 팀도 풀게 한다', metric: '문서화' },
} as const
export type Mission = keyof typeof MISSIONS
export type Appointment = { id: string; mission: Mission; bp: 0 | 50 | 100 }
export interface Governance {
  seat: Appointment | null
  season: number
  service: number
  trust: number
  granted: Record<string, number>
  advisedSeason: number
  advice: number
  lessons: number
  reuse: number
  contact: Contact | null
  verified: number
  warnings: number
  losses: number
}
export type Holds = Partial<Record<Role | 'all', number>>
export interface BoardChoice { id: string; title: string; desc: string }
export interface BoardCase { id: string; title: string; story: string; choices: BoardChoice[] }

export function copyBoard(g: Governance): Governance {
  return { ...g, granted: { ...g.granted }, seat: g.seat && { ...g.seat }, contact: g.contact && { ...g.contact } }
}

/** 저장 파일의 낯선 필드는 버리고 허용된 입력만 복원한다. */
export function readAppointment(x: unknown): Appointment | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return
  const { id, mission, bp } = x as Partial<Appointment>
  if (typeof id !== 'string' || !/^[A-Za-z0-9@_-]{1,16}$/.test(id) || typeof mission !== 'string' || !Object.hasOwn(MISSIONS, mission)) return
  if (bp === 0 || bp === 50 || bp === 100) return { id, mission, bp }
}
export function appointmentFor(staff: { id: string }[], raw?: Appointment): Appointment | null {
  const seat = readAppointment(raw)
  return seat && staff.some(p => p.id === seat.id) ? seat : staff.length ? { id: staff[0].id, mission: 'field', bp: 0 } : null
}

export function openBoard(s: GameState, raw?: Appointment) {
  s.governance = {
    seat: appointmentFor(s.staff, raw), season: 1, service: 0, trust: 65, granted: {}, advisedSeason: 0, advice: 0,
    lessons: 0, reuse: 0, contact: null, verified: 0, warnings: 0, losses: 0,
  }
}
export const directorOf = (s: GameState) => s.staff.find(p => p.id === s.governance?.seat?.id)
export function boardAgenda(s: GameState) {
  if (!hasGovernance(s.config) || !s.governance || s.phase === 'ended' || s.turn >= lastOf(s.config)) return null
  const season = Math.floor(s.turn / 12) + 1
  const elect = s.staff.length > 0 && (season !== s.governance.season || !directorOf(s))
  const field = fieldBrief(s), ally = allyBrief(s)
  return { season, elect, field, ally, cases: [field, ally].filter((x): x is BoardCase => !!x) }
}
/** 이번 달 계약을 끝낼 사람은 다음 임기를 맡을 수 없다. */
export const eligibleStaff = (s: GameState, plan: Partial<MonthPlan> | null) =>
  plan?.letGo?.length ? s.staff.filter(p => !plan.letGo!.includes(p.id)) : s.staff

export function boardPending(s: GameState, plan: Partial<MonthPlan> | null) {
  const a = boardAgenda(s)
  if (!a) return false
  const eligible = eligibleStaff(s, plan), id = readAppointment(plan?.appointment)?.id
  if (a.elect && eligible.length && !eligible.some(p => p.id === id)) return true
  if (a.field && plan?.events?.[a.field.id] === 'advise' && !eligible.some(p => p.id === s.governance?.seat?.id)) return true
  return a.cases.some(c => !c.choices.some(x => x.id === plan?.events?.[c.id]))
}

/** 분기마다 한 번. 같은 사람의 근속 효과는 여섯 달에서 멈춘다. */
export function mandate(g: Governance, p: Person) {
  const seat = g.seat
  if (!seat || p.id !== seat.id || p.away || p.fatigue >= 80 || p.morale < 40 || g.trust < 40) return 0
  return (2 + Number(g.service >= 6) + Math.max(seat.bp, g.granted[p.id] ?? 0) / 50) / 4
}

function vacate(s: GameState, why: string) {
  const g = s.governance!
  if (!g.seat) return
  g.seat = null
  g.service = 0
  g.trust = 65
  log(s, s.turn, 'board', 'warn', { text: why + ' 후 사내이사 자리가 비었습니다. 미확정 옵션은 소멸합니다.' })
}

export function runBoard(s: GameState, prev: GameState, plan: MonthPlan, book: Book, holds: Holds) {
  const g = s.governance!, a = boardAgenda(prev)
  if (!a) return
  g.season = a.season
  if (a.elect) {
    const valid = readAppointment(plan.appointment)
    const picked = valid && prev.staff.some(x => x.id === valid.id) && s.staff.some(x => x.id === valid.id)
    const next = picked ? valid : appointmentFor(s.staff.filter(x => prev.staff.some(y => y.id === x.id)), g.seat ?? undefined)
    if (plan.appointment && !picked) s.fallbacks.push({ month: s.turn, what: '이사 선임', why: '재직 중인 팀원으로 다시 정함' })
    if (next?.id !== g.seat?.id) { g.service = 0; g.trust = 65 }
    else if (next && g.seat && next.bp < g.seat.bp && g.service < 6) g.trust -= 15
    g.seat = next
    if (next) log(s, s.turn, 'board', 'info', { text: `${a.season}년차 사내이사 ${directorOf(s)!.alias} · ${MISSIONS[next.mission].goal}.` })
  }
  const p = directorOf(s)
  if (!p || p.post?.at === s.turn) vacate(s, p ? '인사이동' : '계약 종료')
  if (a.field) resolveField(s, prev, a.field, plan.events?.[a.field.id], book, holds)
  resolveAlly(s, a.ally, a.ally && plan.events?.[a.ally.id], book, holds)
  if (!g.seat || !p || p.away) return
  const strain = s.policies.workMode === 'crunch'
  const rest = s.policies.workMode === 'rest'
  g.trust = clamp(g.trust + (prev.payables.length || s.payables.length ? -12 : strain ? -6 : rest ? 6 : 1), 0, 100)
  p.fatigue = clamp(p.fatigue + (rest ? 0 : strain ? 4 : 1), 0, 100)
  const boost = mandate(g, p)
  p.morale = clamp(p.morale + (boost ? boost : g.trust < 40 ? -5 : 0), 0, 100)
  g.service = Math.min(6, g.service + 1)
  if (s.turn % 3 === 0 && boost) {
    if (g.seat.mission === 'quality') s.product.reliability = Math.min(100, s.product.reliability + boost)
    if (g.seat.mission === 'field') s.evidence = Math.min(100, s.evidence + boost)
    if (g.seat.mission === 'reuse') s.docs = Math.min(100, s.docs + boost)
    log(s, s.turn, 'board', 'good', { text: `${p.alias}의 분기 점검 · ${MISSIONS[g.seat.mission].metric} +${boost} (최대 100)` })
  }
}

/** 퇴사와 이직 제안까지 처리한 뒤 지분을 옮긴다. 재선임해도 이미 준 몫을 또 주지 않는다. */
export function closeBoardMonth(s: GameState) {
  const g = s.governance!, p = directorOf(s)
  for (const c of s.closed) if (c.accepted === s.turn) {
    if (c.sideKind === 'education' || c.id.endsWith('-lesson') || c.id.endsWith('-pilot')) g.lessons++
    if (c.id.endsWith('-reuse')) g.reuse++
  }
  if (!p || !g.seat) { vacate(s, '퇴사'); return }
  if (g.service < 6) return
  const prior = g.granted[p.id] ?? 0, founder = s.cap.find(x => x.id === 'founder')!
  const add = Math.min(founder.bp, g.seat.bp - prior)
  if (add <= 0) return
  let team = s.cap.find(x => x.id === 'team')
  if (!team) { team = { id: 'team', name: '팀 지분', bp: 0 }; s.cap.splice(1, 0, team) }
  founder.bp -= add
  team.bp += add
  g.granted[p.id] = prior + add
  log(s, s.turn, 'board', 'info', { text: `${p.alias}의 스톡옵션 확정 · 대표 지분 ${add / 100}%p를 팀에 이전했습니다.` })
}
