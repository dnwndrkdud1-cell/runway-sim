import { sectorOf } from './data'
import { available, fixedCosts, forecast, receivableOf } from './economy'
import { capacityLoad, signNeed, signRoom } from './pipeline'
import { suggestMoves } from './move'
import { pickRelic } from './relic'
import { teamMetrics } from './team'
import { monthBrief } from './tick'
import type { GameState, MonthPlan, OfferDecision } from './types'

/**
 * 기본값 진행: 화면에서 '그대로 진행'을 눌렀을 때와 같은 계획.
 * 사건은 각 사건의 기본 선택, 계약은 여력이 있으면 서명, 출시 조건이 되면 출시, 위기에는 채권 회수·지출 축소.
 */
export function autoPlan(s: GameState, last?: MonthPlan): MonthPlan {
  const b = monthBrief(s)
  const load = capacityLoad(s, teamMetrics(s)).months
  const offers: Record<string, OfferDecision> = {}
  // 급여 줄 돈을 건드리는 계약은 답하지 않고 남겨 둔다
  let room = signRoom(s)
  for (const o of b.offers) {
    if (load > 5 && s.contracts.filter(c => c.stage === 'signed').length > 1) offers[o.id] = 'decline'
    else if (signNeed(s, o) <= room) { offers[o.id] = 'sign'; room -= signNeed(s, o) }
  }
  const events: Record<string, string> = {}
  for (const e of b.events) if (!e.noop) events[e.id] = e.def.def
  const plan: MonthPlan = { month: b.month, events, offers, seen: b.offers.map(o => o.id) }
  if (b.release?.ready) plan.release = 'launch'
  if (b.crisis) {
    plan.crisis = []
    if (receivableOf(s) > b.crisis.owed * 0.5) plan.crisis.push('factoring')
    else if (!s.flags.bridge) plan.crisis.push('bridge')
    plan.crisis.push('cut')
  }
  if (b.term) plan.term = 'decline'
  if (b.raiseDue) plan.raise = 3
  if (b.move) plan.move = suggestMoves(s, b.move)
  if (b.draft) plan.relic = pickRelic(s, b.draft)
  // 손으로 겨루는 일은 맡긴 점수로 친다. 내려온 동아줄은 단골의 선금으로 잡는다.
  if (b.stand) plan.stand = { how: b.stand.ways.slice().sort((x, y) => y.bonus - x.bonus)[0].def.id }
  if (b.events.some(e => e.def.rope)) events.L0 = 'prepay'
  void last
  return plan
}

/** 화면의 '배분 추천' 옆에 붙는 한 줄 진단에 쓰는 값 */
export function pulse(s: GameState) {
  const f = fixedCosts(s), fc = forecast(s, 6), m = teamMetrics(s)
  return { fixed: f.total, available: available(s), minBase: fc.minBase, minSafe: fc.minSafe, coverage: m.coverage, model: sectorOf(s.sector).model }
}
