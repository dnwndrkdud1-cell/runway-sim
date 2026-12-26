import { SCENARIO } from './data'
import { hash53 } from './rng'
import { createGame, monthBrief, tick } from './tick'
import type { Focus, GameConfig, GameState, MonthPlan, OfferDecision, SetupPlan, SkillVec } from './types'

/** 한 판의 원본. 저장·공유·되감기는 모두 이 입력을 다시 계산해서 만든다. */
export interface Run { config: GameConfig; setup: SetupPlan; plans: MonthPlan[] }

export const scenarioOf = (config: GameConfig) => ({
  founderBase: SCENARIO.founderBase as SkillVec,
  cap: SCENARIO.founderPoints.cap,
  investorBp: SCENARIO.capitals.find(c => c.id === config.capital)?.investorBp,
})
export const startGame = (config: GameConfig, setup: SetupPlan) => createGame(config, setup, scenarioOf(config))

/** 계획을 순서대로 다시 적용한다. 갈림길 뒤에 처음 보는 계약 제안이 오면 원래 판의 버릇(정책)으로 처리한다. */
export function replay(run: Run, upto = Infinity, onMonth?: (s: GameState) => void): GameState {
  let s = startGame(run.config, run.setup).state
  const habit = offerHabit(run.plans)
  for (const plan of run.plans) {
    if (s.phase === 'ended' || s.turn >= upto) break
    s = tick(s, adapt(s, plan, habit))
    onMonth?.(s)
  }
  return s
}

/** 갈림길을 실제로 적용한 계획까지 함께 돌려준다. 저장하거나 이어서 할 때 쓰면 다시 계산해도 같은 판이 나온다. */
export function replayFull(run: Run, upto = Infinity): { state: GameState; run: Run } {
  let s = startGame(run.config, run.setup).state
  const habit = offerHabit(run.plans), plans: MonthPlan[] = []
  for (const plan of run.plans) {
    if (s.phase === 'ended' || s.turn >= upto) break
    const p = adapt(s, plan, habit)
    plans.push({ ...p, seen: s.contracts.filter(c => c.stage === 'offer').map(c => c.id) })
    s = tick(s, p)
  }
  return { state: s, run: { ...run, plans } }
}

export function offerHabit(plans: MonthPlan[]): OfferDecision {
  const n: Record<string, number> = {}
  for (const p of plans) for (const k in p.offers ?? {}) n[p.offers![k]] = (n[p.offers![k]] ?? 0) + 1
  const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0] as OfferDecision | undefined
  return best && best !== 'decline' ? best : 'sign'
}

function adapt(s: GameState, plan: MonthPlan, habit: OfferDecision): MonthPlan {
  const pending = s.contracts.filter(c => c.stage === 'offer')
  const known = plan.offers ?? {}
  const extra: Record<string, OfferDecision> = {}
  // 원래 판에서 오지 않았던 제안만 버릇으로 처리한다. 원래 판에 있던 제안을 그대로 둔 것은 존중한다.
  for (const c of pending) if (!known[c.id] && plan.seen && !plan.seen.includes(c.id) && s.policies.autoSign === 'ask') extra[c.id] = habit
  return Object.keys(extra).length ? { ...plan, offers: { ...known, ...extra } } : plan
}

/** 상태 요약값. 같은 입력이면 항상 같다. */
export function digest(s: GameState): string {
  const core = {
    t: s.turn, c: s.cash, r: s.restricted, p: s.payables.map(p => [p.id, p.amount, p.since]), l: s.loans.map(l => [l.id, l.balance, l.rate]),
    k: s.contracts.map(c => [c.id, c.stage, c.amount, c.received, c.buildDone, c.deliverDone, c.buildNeed, c.deliverNeed, c.due]), m: s.maintenance.map(m => [m.id, m.fee]), z: s.saas, d: s.product, e: [s.evidence, s.fit, s.reputation, s.clarity, s.docs, s.diff],
    // 폭풍이 있는 판에서만 더한다. 옛 저장의 값이 바뀌지 않는다.
    ...(s.governance ? { governance: s.governance } : {}),
    ...(s.rival ? { v: [s.relics.map(r => r.id), s.duels.map(d => [d.id, d.play, d.won]), s.heat, s.rival.sum] } : {}),
    b: s.cap, st: s.staff.map(p => [p.id, p.salary, p.fatigue, p.morale, p.skills, p.alloc]), led: s.ledger.length, mon: s.months.map(m => [m.closing, m.revenue, m.opNet]), o: s.outcome?.ending ?? '',
  }
  const str = JSON.stringify(core)
  return hash53(str).toString(36) + hash53(str, 7).toString(36)
}

/** 한 달이 아니라 일하는 습관을 통째로 바꿔 보는 되감기 */
export type Habit =
  | { type: 'focus'; from: number; to: number; focus: Focus }
  | { type: 'offers'; decision: OfferDecision }
  | { type: 'rest'; every: number }
  | { type: 'ad'; value: number }

export interface Change { month?: number; plan?: Partial<MonthPlan>; setup?: Partial<SetupPlan>; habit?: Habit }

function habitual(p: MonthPlan, h: Habit): MonthPlan {
  switch (h.type) {
    case 'focus': return p.month >= h.from && p.month <= h.to ? { ...p, focus: h.focus } : p.month === h.to + 1 && !p.focus ? { ...p, focus: 'none' } : p
    case 'offers': return { ...p, offers: Object.fromEntries(Object.entries(p.offers ?? {}).map(([k, v]) => [k, v === 'decline' ? v : h.decision])) }
    case 'rest': return p.month % h.every === 0 && p.workMode !== 'crunch' ? { ...p, workMode: 'rest' } : p
    case 'ad': return p.month === 1 || p.ad !== undefined ? { ...p, ad: h.value } : p
  }
}

/** 갈림길: 한 달의 계획(또는 시작 구성·습관)만 바꾸고 나머지는 그대로 다시 적용한다. */
export function branch(run: Run, change: Change): Run {
  const setup = change.setup ? { ...run.setup, ...change.setup } : run.setup
  const plans = run.plans.map(p => {
    let q = change.month && p.month === change.month ? { ...p, ...change.plan, events: { ...p.events, ...change.plan?.events }, offers: { ...p.offers, ...change.plan?.offers }, ...(p.play || change.plan?.play ? { play: { ...p.play, ...change.plan?.play } } : {}), ...(p.haggle || change.plan?.haggle ? { haggle: { ...p.haggle, ...change.plan?.haggle } } : {}) } : p
    if (change.habit) q = habitual(q, change.habit)
    return q
  })
  return { config: run.config, setup, plans }
}

/** 두 판이 처음 달라진 달 (0 = 시작 구성부터) */
export function divergence(a: GameState, b: GameState): number {
  const n = Math.max(a.months.length, b.months.length)
  if (a.months.length && b.months.length && a.months[0].opening !== b.months[0].opening) return 0
  for (let i = 0; i < n; i++) {
    const x = a.months[i], y = b.months[i]
    if (!x || !y || x.closing !== y.closing || x.revenue !== y.revenue || x.payable !== y.payable || x.backlog !== y.backlog || x.debt !== y.debt) return i + 1
  }
  return -1
}

export { monthBrief }
