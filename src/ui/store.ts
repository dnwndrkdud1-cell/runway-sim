import { createContext, useContext } from 'react'
import {
  SCENARIO, autoPlan, dealDeck, estimateSkills, floorOf, founderSkills, monthBrief, normalizeSeed, offerAccepted, postingIds, seedFromNumber, startGame, suggestAlloc, tick,
  type DifficultyId, type EvidenceLevel, type GameConfig, type GameState, type MonthPlan, type OfferKind, type PaceId, type Priority, type Role, type RoleAlloc, type Run, type SectorId, type SetupPlan, type SideKind, type Skill, type SkillVec,
} from '../engine'
import { appointmentFor, boardAgenda, readAppointment, type Appointment } from '../engine/governance'
import { GOVERNANCE_SCENARIO, SCENARIO_VERSION } from '../engine/version'
import { cleanName, makeSave, type SaveFile } from '../state/save'
import type { Vault } from '../state/storage'

export type Screen = 'start' | 'rules' | 'setup' | 'founder' | 'sector' | 'resume' | 'team' | 'budget' | 'play' | 'review' | 'end' | 'autopsy' | 'lab' | 'share' | 'codex' | 'sources' | 'records'
export type Tab = 'decide' | 'people' | 'market' | 'ledger'

/** 아직 시작하지 않은 판. 새로고침해도 이력서 책상이 그대로 남도록 저장한다. */
export interface Draft {
  scenarioVersion?: string
  appointment?: Appointment
  seed: string; difficulty: DifficultyId; capital: number; pace: PaceId; tutorial: boolean
  /** 열두 달짜리 판이면 12 */ months?: 12
  /** 오늘의 한 판이면 그 날짜 */ daily?: string
  companyName: string; preset: string; points: Partial<Record<Skill, number>>; founderPay: number
  sector: SectorId; context: number
  opened: string[]; interviews: string[]; samples: string[]; rerolls: number
  picks: { id: string; offer: OfferKind }[]; refused: Record<string, OfferKind[]>
  alloc: Record<string, RoleAlloc>; touched: boolean
  priority: Priority; side: SideKind; ad: number; applyLoan: boolean; flex: boolean
}
export interface Game { id: string; run: Run; state: GameState; pace: PaceId; parent?: SaveFile['parent'] }
export interface Codex { badges: string[]; synergies: string[]; bottlenecks: string[]; endings: string[]; jobs: string[]; relics: string[]; twists: string[]; plays: number; best: number }
export interface Prefs { degree: boolean; motion: boolean; seenIntro: boolean; sound: boolean; music: boolean; guides: string[]; /** 한 판 승부를 천천히 */ slow: boolean; /** 부딪힐 때 휴대폰 떨림 */ buzz: boolean }

export interface App {
  screen: Screen; back: Screen[]; tab: Tab
  draft: Draft; game: Game | null; plan: MonthPlan | null
  codex: Codex; prefs: Prefs; durable: boolean
  notice: { text: string; tone: 'info' | 'bad' } | null
  /** 방금 끝난 달 (통장 인쇄 효과용) */
  printed: number
  /** 여러 달을 넘기려다 먼저 멈췄다면 그 이유 */
  stop?: Stop | null
  labPoint?: string
  /** 다른 화면에서 이어 열 색인표 */
  peek?: 'hire'
  /** 방금 받은 훈장 */
  award?: string[]
  /** 훈장을 보여 줄 때(초). 띠와 장면이 모두 지나간 뒤다. */
  awardAt?: number
}

export const NO_CODEX: Codex = { badges: [], synergies: [], bottlenecks: [], endings: [], jobs: [], relics: [], twists: [], plays: 0, best: 0 }
export const NO_PREFS: Prefs = { degree: false, motion: true, seenIntro: false, sound: false, music: true, guides: [], slow: false, buzz: true }

export const randomSeed = () => {
  const a = new Uint32Array(2)
  try { crypto.getRandomValues(a) } catch { a[0] = Date.now(); a[1] = Math.floor(performance.now() * 1000) }
  return seedFromNumber(a[0] * 1048576 + (a[1] % 1048576))
}

export function newDraft(x: Partial<Draft> = {}): Draft {
  const p = SCENARIO.founderPresets[1]
  return {
    scenarioVersion: GOVERNANCE_SCENARIO, seed: randomSeed(), difficulty: 'normal', capital: 10000, pace: 'standard', tutorial: false, companyName: '', preset: p.id, points: { ...p.points } as Draft['points'], founderPay: 250,
    sector: 'b2b', context: 1, opened: [], interviews: [], samples: [], rerolls: 0, picks: [], refused: {}, alloc: {}, touched: false, priority: 'balanced', side: 'diagnosis', ad: 0, applyLoan: true, flex: true, ...x,
  }
}

export const configOf = (d: Draft): GameConfig => ({ scenarioVersion: !d.daily && d.scenarioVersion === GOVERNANCE_SCENARIO ? GOVERNANCE_SCENARIO : SCENARIO_VERSION, seed: normalizeSeed(d.seed) ?? 'RUNW-0001', difficulty: d.difficulty, capital: d.capital, ...(d.tutorial ? { tutorial: true } : {}), ...(d.months ? { months: d.months, ...(d.daily ? { daily: d.daily } : {}) } : {}) })
export const deskOf = (d: Draft): string[] => {
  const c = configOf(d), deck = dealDeck(c, d.context).ids
  const more = Array.from({ length: d.rerolls }, (_, i) => postingIds(c, d.context, `re${i + 1}`, deck)).flat()
  return [...deck, ...more]
}
export const levelOf = (d: Draft, id: string): EvidenceLevel => (d.samples.includes(id) ? 2 : d.interviews.includes(id) ? 1 : 0)
export const founderOf = (d: Draft): SkillVec => founderSkills(SCENARIO.founderBase as SkillVec, d.points, SCENARIO.founderPoints.cap)

/** 세부 시장이 바뀌면 후보의 문맥(@n)도 함께 바꾼다. */
export const recontext = (d: Draft, context: number): Partial<Draft> => {
  const f = (id: string) => `${id.split('@')[0]}@${context}`
  const seat = readAppointment(d.appointment)
  return { context, ...(seat ? { appointment: { ...seat, id: f(seat.id) } } : {}), opened: d.opened.map(f), interviews: d.interviews.map(f), samples: d.samples.map(f), picks: d.picks.map(p => ({ ...p, id: f(p.id) })), refused: Object.fromEntries(Object.entries(d.refused).map(([k, v]) => [f(k), v])), alloc: {}, touched: false }
}

export function suggested(d: Draft): Record<string, RoleAlloc> {
  const c = configOf(d)
  return suggestAlloc({ sector: d.sector }, [{ id: 'founder', founder: true, skills: founderOf(d) }, ...d.picks.map(p => ({ id: p.id, founder: false, skills: estimateSkills(c.seed, p.id, levelOf(d, p.id)) }))], undefined, floorOf(c))
}
export function setupPlan(d: Draft): SetupPlan {
  const alloc = d.touched ? d.alloc : suggested(d)
  const ids = ['founder', ...d.picks.map(p => p.id)]
  const appointment = configOf(d).scenarioVersion === GOVERNANCE_SCENARIO && appointmentFor(d.picks, d.appointment)
  return {
    ...(appointment ? { appointment } : {}),
    companyName: cleanName(d.companyName) || '이름 없는 회사', sector: d.sector, context: d.context, founderPoints: d.points, founderPay: d.founderPay, interviews: d.interviews, samples: d.samples, rerolls: d.rerolls,
    hires: d.picks, alloc: Object.fromEntries(ids.filter(i => alloc[i]).map(i => [i, alloc[i]])), priority: d.priority, side: d.side, ad: d.ad, applyLoan: d.applyLoan, flex: d.flex,
  }
}

/** 시작 전 미리보기. 숨은 수치 대신 추정 구간의 가운데 값만 넣는다. settled면 석 달이 지나 모두 익숙해진 뒤의 모습이다. */
export function previewState(d: Draft, settled = true): GameState {
  const c = configOf(d), plan = setupPlan(d)
  const s = startGame(c, { ...plan, hires: plan.hires.map(h => ({ ...h, offer: offerAccepted(c, h.id, h.offer) ? h.offer : 'standard' })) }).state
  for (const p of s.staff) { p.skills = estimateSkills(c.seed, p.id, levelOf(d, p.id)); if (settled) { p.tenure = 3; p.setup = 0 } }
  return s
}

export const emptyPlan = (s: GameState): MonthPlan => ({ month: s.turn + 1, events: {}, offers: {}, seen: s.contracts.filter(c => c.stage === 'offer').map(c => c.id) })

export type Stop = 'board' | 'stand' | 'rope' | 'eve' | 'duel' | 'storm' | 'relic' | 'held' | 'break' | 'flash' | 'net' | 'move' | 'hr' | 'gone' | 'grant' | 'crisis' | 'term' | 'sale' | 'event' | 'offer' | 'release' | 'raise' | 'low' | 'quit' | 'year'
export const STOP_NAME: Record<Stop, string> = {
  board: '대표가 결정할 안건이 있습니다', stand: '마지막 승부가 남았습니다', rope: '동아줄이 내려왔습니다', eve: '폭풍이 다가옵니다', duel: '맞수가 승부를 걸어 왔습니다', storm: '폭풍 한가운데입니다', relic: '비법을 고를 때입니다',
  held: '급여 줄 돈이 빠듯해 서명하지 않은 제안이 있습니다', break: '깨질 수 있는 계약이 있습니다',
  flash: '지금 답해야 할 일이 터졌습니다', net: '모임에서 연락이 왔습니다', move: '인사이동의 달입니다', hr: '인사 시즌이 왔습니다', gone: '함께 일하던 사람이 떠났습니다', grant: '지원사업 모집이 떴습니다', crisis: '지급하지 못한 돈이 생겼습니다', term: '투자 제안이 왔습니다', sale: '회사를 사겠다는 제안이 왔습니다', event: '답해야 할 사건이 생겼습니다', offer: '계약 제안이 왔습니다', release: '제품을 내놓을 준비가 됐습니다',
  raise: '급여를 정할 때가 됐습니다', low: '통장에 두 달치가 남지 않았습니다', quit: '떠나려는 팀원이 있습니다', year: '한 해가 끝났습니다',
}
/**
 * 여러 달을 넘기다가 멈춰야 하는 이유. 이미 보고 넘긴 경고로는 다시 멈추지 않는다.
 * 압축 속도에서는 회사의 앞날이 걸린 일에만 멈추고, 나머지는 기본값으로 처리한 뒤 결산에 적는다.
 */
export function stopFor(before: GameState, now: GameState, pace: PaceId): Stop | null {
  const a = monthBrief(before), b = monthBrief(now), fast = pace === 'fast', has = (x: typeof b, id: string) => x.warnings.some(w => w.id === id), live = b.events.filter(e => !e.noop)
  if (b.stand) return 'stand'
  const board = boardAgenda(now)
  if (board && (board.elect || board.cases.length)) return 'board'
  if (live.some(e => e.def.rope)) return 'rope'
  if (b.crisis) return 'crisis'
  if (b.term) return 'term'
  if (live.some(e => e.id === 'E36')) return 'sale'
  if (b.eve) return 'eve'
  if (b.duel) return 'duel'
  if (b.storm) return 'storm'
  if (b.draft) return 'relic'
  if (b.release?.ready && !a.release?.ready) return 'release'
  if (has(b, 'low') && !has(a, 'low')) return 'low'
  if (now.turn % 12 === 0) return 'year'
  if (now.log.some(l => (l.kind === 'quit' || l.kind === 'scouted') && l.month === now.turn)) return 'gone'
  if (['break', 'breakHold'].some(k => has(b, k) && !has(a, k))) return 'break'
  const hot = live.find(e => e.def.flash)
  if (hot) return hot.def.flash === 'net' ? 'net' : 'flash'
  if (b.hr) return 'hr'
  if (b.move) return 'move'
  if (has(b, 'quit') && !has(a, 'quit')) return 'quit'
  if (fast && b.offers.length && now.log.some(l => l.kind === 'offerHeld' && l.month === now.turn)) return 'held'
  if (fast) return live.some(e => e.id === 'E32') ? 'grant' : null
  if (live.length) return 'event'
  if (b.offers.length && now.policies.autoSign === 'ask') return 'offer'
  return b.raiseDue ? 'raise' : null
}
/** 한 달 또는 석 달을 진행한다. 결정할 일이 생기면 그 자리에서 멈추고 이유를 돌려준다. */
export function advance(g: Game, plan: MonthPlan, months: number): { game: Game; stop: Stop | null } {
  let state = tick(g.state, plan), stop: Stop | null = null
  const plans = [...g.run.plans, plan]
  for (let i = 1; i < months && state.phase !== 'ended'; i++) {
    stop = stopFor(g.state, state, g.pace)
    if (stop) break
    const auto = autoPlan(state)
    if (state.policies.autoSign !== 'ask') auto.offers = {} // 정해 둔 계약 방침이 있으면 그것을 따른다
    const quiet: MonthPlan = g.pace === 'fast' ? { ...auto, auto: true } : { month: state.turn + 1, events: {}, offers: {}, seen: state.contracts.filter(c => c.stage === 'offer').map(c => c.id) }
    plans.push(quiet)
    state = tick(state, quiet)
  }
  return { game: { ...g, run: { ...g.run, plans }, state }, stop }
}

export function persist(v: Vault, g: Game): boolean {
  v.setCurrent(g.state.phase === 'ended' ? null : g.id)
  const saved = v.put(makeSave(g.run, g.state, g.id, new Date().toISOString(), g.parent, g.pace), { score: g.state.outcome?.score })
  if (!g.parent && g.state.phase === 'ended') v.ranking.record(g.id, g.state)
  return saved
}
export const newId = () => 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36)

export interface Ctx { app: App; set: (f: (a: App) => App) => void; go: (s: Screen, x?: Partial<App>) => void; goBack: () => void; vault: Vault }
export const AppCtx = createContext<Ctx>(null as unknown as Ctx)
export const useApp = () => useContext(AppCtx)
export const setDraft = (set: Ctx['set'], f: (d: Draft) => Partial<Draft>) => set(a => ({ ...a, draft: { ...a.draft, ...f(a.draft) } }))
export const setPlan = (set: Ctx['set'], f: (p: MonthPlan) => Partial<MonthPlan>) => set(a => (a.plan ? { ...a, plan: { ...a.plan, ...f(a.plan) } } : a))
export type { Role }
