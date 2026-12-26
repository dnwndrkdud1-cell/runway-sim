import { eventOf, sectorOf } from './data'
import { available, debtOf, payableOf, receivableOf, runway } from './economy'
import { scheduleOf } from './market'
import { raceOf, rivalOf } from './rival'
import { clamp, log10q } from './rng'
import type { EndingId, GameState, MilestoneReview, Outcome, ScorePart } from './types'
import { mrrOf, ttmRevenue, valuation } from './valuation'
import { lastOf } from './version'

const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0)

/** 0~1000 종합 점수. 기여 항목을 그대로 공개한다. 높은 기업가치 하나로 만점이 되지 않는다. 열두 달 판은 한 해에 이룰 수 있는 만큼으로 눈금을 줄인다. */
export function scoreParts(s: GameState): ScorePart[] {
  const total = lastOf(s.config), k = total <= 12 ? 0.3 : 1
  const last = s.months.slice(-12)
  const pos = last.length ? last.filter(m => m.opNet >= 0).length / Math.max(12, last.length) : 0
  const rw = runway(s)
  const crisis = s.log.filter(l => l.kind === 'crisis').length
  const dead = s.payables.length > 0
  const cash = dead ? 0 : 130 * pos + 60 * (rw.months === null ? 1 : clamp(rw.months / 9, 0, 1)) + Math.max(0, 30 - 15 * crisis)
  const saas = sectorOf(s.sector).model === 'saas'
  const wins = saas ? clamp(s.saas.paid / (900 * k), 0, 1) : clamp(s.paidWins / (16 * k), 0, 1)
  const again = clamp((s.repeatWins * 0.12 + s.maintenance.length * 0.09 + (saas ? s.saas.paid / 1500 : 0)) / k, 0, 1)
  const cust = 50 * (s.evidence / 100) + 70 * wins + 60 * again
  const tech = 52 * (s.product.reliability / 100) + 40 * (s.product.secure / 100) + (s.product.released ? 18 : 0) + 20 * clamp((s.product.version - 1) / (4 * k), 0, 1)
  const people = [s.founder, ...s.staff]
  const team = dead ? 0 : 40 * (avg(people.map(p => p.morale)) / 100) + 25 * (1 - avg(people.map(p => p.fatigue)) / 100) + 45 * (s.docs / 100) + Math.max(0, 10 - 3 * s.alumni.filter(a => a.reason !== 'plan').length)
  const v = valuation(s)
  const mid = v.na ? 0 : (v.equityLow + v.equityHigh) / 2
  const val = mid > 0 ? clamp((log10q(mid) - 3.3) / (k < 1 ? 1.3 : 2.2), 0, 1) * 100 : 0
  return [
    { id: 'life', label: '생존', value: 250 * (s.flags.acquired ? Math.max(0.75, s.turn / total) : s.turn / total), max: 250 },
    { id: 'cash', label: '지속 가능한 현금흐름', value: cash, max: 220 },
    { id: 'customer', label: '고객 근거·재구매', value: cust, max: 180 },
    { id: 'tech', label: '기술·보안·개선', value: tech, max: 130 },
    { id: 'team', label: '팀 지속가능성·인수인계', value: team, max: 120 },
    { id: 'value', label: '검증된 기업가치', value: val, max: 100 },
  ].map(p => ({ ...p, value: Math.round(clamp(p.value, 0, p.max)) }))
}

export function decideEnding(s: GameState): EndingId {
  if (s.flags.acquired) return 'acquired'
  if (s.flags.windDown) return 'windDown'
  if (s.flags.insolvent) return 'insolvent'
  if (lastOf(s.config) <= 12) return 'oneYear'
  const last = s.months.slice(-12)
  const net = last.reduce((a, m) => a + m.opNet, 0)
  const allPos = last.length === 12 && last.every(m => m.opNet >= 0)
  const mrr = mrrOf(s), ttm = ttmRevenue(s)
  if (s.funding.raised > 0 && net < 0) return 'funded'
  if (s.sector === 'gov' && s.paidWins >= 5 && s.sideDone >= 2 && s.product.secure >= 55) return 'publicAx'
  if (s.sector === 'research' && s.paidWins >= 4 && s.maintenance.length >= 3) return 'research'
  if (mrr * 12 >= ttm * 0.45 && mrr >= 900) return 'recurring'
  if (s.product.released && s.product.version >= 3 && s.product.reliability >= 68 && s.product.secure >= 52) return 'moat'
  if (allPos) return 'cashflow'
  if (s.funding.raised === 0) return 'bootstrap'
  return 'steady'
}

export function settle(s: GameState): Outcome {
  const parts = scoreParts(s)
  const opNet = s.months.reduce((a, m) => a + m.opNet, 0)
  return {
    ending: decideEnding(s),
    month: s.turn,
    finalCash: s.cash,
    minCash: s.minCash,
    minCashMonth: s.minCashMonth,
    totalRevenue: s.months.reduce((a, m) => a + m.revenue, 0),
    lastYearRevenue: ttmRevenue(s),
    netCash: opNet,
    raised: s.funding.raised,
    debt: debtOf(s),
    payable: payableOf(s),
    valuation: valuation(s),
    exitPrice: s.flags.acquired ?? 0,
    founderBp: s.cap.find(h => h.id === 'founder')?.bp ?? 10000,
    score: parts.reduce((a, p) => a + p.value, 0),
    parts,
  }
}

/** 계약을 끝낼 때 주는 정산과 전환 지원 */
export const severanceOf = (p: { salary: number; tenure: number }) => Math.round(p.salary * (1 + Math.min(1.5, p.tenure / 24)))
/** 지금 회사를 정리하면 남는 돈. 음수면 모두 갚지 못한다. */
export function windDownEstimate(s: GameState) {
  const cash = available(s)
  const receivable = Math.round(receivableOf(s) * 0.85)
  const severance = s.staff.reduce((a, p) => a + severanceOf(p), 0)
  const refund = s.contracts.reduce((a, c) => a + (c.stage === 'signed' || c.stage === 'review' ? c.received : 0), 0)
  const owed = debtOf(s) + payableOf(s) + s.taxAccrued + refund
  return { cash, receivable, severance, refund, owed, net: cash + receivable - severance - owed }
}

/** 올해의 파도와 목표. 작년에 남긴 돈(받은 돈에서 쓴 돈을 뺀 값)만큼 올해도 남기면 넘은 것이다. 작년이 적자였다면 0원이 기준이다. */
export interface Wave { id: string; year: number; name: string; goal: number; got: number; left: number }
export function waveOf(s: GameState, year = Math.floor(s.turn / 12) + 1): Wave | null {
  if (year < 2 || year > 5 || s.config.fixture?.noEvents) return null
  const id = scheduleOf(s.config)[(year - 1) * 12 + 1]
  if (!id) return null
  const net = (y: number) => s.months.slice((y - 1) * 12, y * 12).reduce((a, m) => a + m.opNet, 0)
  return { id, year, name: eventOf(id).name, goal: Math.max(0, net(year - 1)), got: net(year), left: year * 12 - s.turn }
}
/** 결과가 나온 기회들: 탄 것, 그 가운데 통한 것, 보낸 것, 그 가운데 잘 보낸 것 */
export const chancesMet = (s: GameState, from = 1, to = 60) => {
  const l = s.bets.filter(b => b.hit !== undefined && b.due >= from && b.due <= to && eventOf(b.id).flash === 'chance'), n = (f: (b: GameState['bets'][number]) => boolean) => l.filter(f).length
  return { taken: n(b => b.taken), won: n(b => b.taken && !!b.hit), passed: n(b => !b.taken), dodged: n(b => !b.taken && !b.hit) }
}
/** 모임에서 만난 사람들: 만난 수, 믿은 것 가운데 진짜, 당한 수와 금액, 확인하고 피한 것 */
export const metPeople = (s: GameState, from = 1, to = 60) => {
  const l = s.bets.filter(b => b.hit !== undefined && b.due >= from && b.due <= to && !!eventOf(b.id).card), bad = s.log.filter(x => x.kind === 'scammed' && x.month >= from && x.month <= to)
  return { met: l.length, real: l.filter(b => b.taken && b.hit).length, scams: bad.length, lost: bad.reduce((a, x) => a + Number(x.p.loss), 0), dodged: l.filter(b => !b.hit && !(b.taken && b.choice === 'trust')).length }
}
/** 폭풍, 맞대결, 맞수와 견준 해. 결말과 도감이 함께 쓴다. */
export const stormTally = (s: GameState) => ({ storms: s.log.filter(l => l.kind === 'stormOut').length, duels: s.duels.length, won: s.duels.filter(d => d.won).length, races: s.flags.races ?? 0, ropes: s.flags.ropes ?? 0, stood: s.log.filter(l => l.kind === 'standWon').length })
/** 지금까지 맞은 파도 가운데 넘은 것 */
export const wavesMet = (s: GameState) => { const l = s.milestones.flatMap(m => m.answers.filter(a => a.key === 'wave')); return { met: l.length, won: l.filter(a => a.ok).length } }

export function reviewYear(s: GameState): MilestoneReview {
  const w = waveOf(s, s.turn / 12), race = raceOf(s, s.turn / 12)
  const six = s.months.slice(-6)
  const profit = six.reduce((a, m) => a + m.revenue - m.opOut, 0)
  const net = six.reduce((a, m) => a + m.opNet, 0)
  const cov = s.months[s.months.length - 1]?.coverage
  const weakest = cov ? (Object.keys(cov) as (keyof typeof cov)[]).sort((a, b) => cov[a] - cov[b])[0] : 'build'
  return {
    month: s.turn,
    answers: [
      { key: 'want', q: 'q.want', ok: s.fit >= 45, p: { fit: Math.floor(s.fit), evidence: Math.floor(s.evidence), wins: s.paidWins, paid: s.saas.paid } },
      { key: 'serve', q: 'q.serve', ok: !!cov && cov[weakest] >= 50, p: { role: weakest, cov: Math.round(cov?.[weakest] ?? 0) } },
      { key: 'cash', q: 'q.cash', ok: net >= 0, p: { profit, net, ar: receivableOf(s) } },
      { key: 'leave', q: 'q.leave', ok: s.docs >= 48, p: { docs: Math.floor(s.docs), n: s.staff.length } },
      ...(race ? [{ key: 'race', q: 'q.race', ok: race.mine >= race.theirs, p: { name: rivalOf(s)!.name, mine: race.mine, theirs: race.theirs } }] : []),
      ...(w ? [{ key: 'wave', q: 'q.wave', ok: w.got >= w.goal, p: { name: w.name, got: w.got, goal: w.goal } }] : []),
    ],
  }
}

/** 신규 판에서는 초기 투자금만 있던 결말을 전액 자력 창업과 구분한다. */
export const initialInvestmentOnly = (s: GameState) =>
  !!s.governance && s.outcome?.ending === 'bootstrap' && s.cap.some(h => h.id === 'inv0')
