import { sectorOf } from './data'
import { available, debtOf, payableOf } from './economy'
import { STORM } from './relic'
import { clamp } from './rng'
import { calm } from './storm'
import type { GameState, Holder, Valuation } from './types'

const roundVal = (x: number) => Math.round(x / 50) * 50

export const ttmRevenue = (s: GameState) => s.months.slice(-12).reduce((a, m) => a + m.revenue, 0)
export const mrrOf = (s: GameState) => s.saas.paid * s.saas.price + s.maintenance.reduce((a, m) => a + m.fee, 0)

/** 가상 기업가치 범위. 근거가 없으면 '산정 불가'로 남긴다. */
export function valuation(s: GameState): Valuation {
  const na = (reason: string): Valuation => ({ na: true, reason, method: '산정 불가', evLow: 0, evHigh: 0, equityLow: 0, equityHigh: 0 })
  const q = clamp((s.product.reliability * 0.3 + s.fit * 0.35 + s.docs * 0.15 + s.product.secure * 0.2) / 100, 0.1, 1)
  const climate = 0.8 + 0.4 * (s.market.funding / 100)
  const ttm = ttmRevenue(s)
  const recentProfit = s.months.slice(-12).reduce((a, m) => a + (m.revenue - (m.opOut ?? 0)), 0)
  let low = 0, high = 0, method = ''
  if (sectorOf(s.sector).model === 'saas') {
    const paidMonths = s.saas.firstPaidMonth ? s.turn - s.saas.firstPaidMonth + 1 : 0
    if (paidMonths < 6 || s.saas.paid < 30) return na('유료 고객 6개월 이상 기록과 유지율이 아직 부족합니다')
    const arr = s.saas.paid * s.saas.price * 12
    const past = s.months[Math.max(0, s.months.length - 7)]?.mrr ?? 0
    const now = s.months[s.months.length - 1]?.mrr ?? 0
    const growth = clamp(past > 0 ? now / past - 1 : 0.2, -0.5, 1.5)
    const mult = clamp(1.4 + 2.2 * growth + 1.6 * q, 0.6, 6) * climate
    low = arr * mult * 0.72
    high = arr * mult * 1.25
    method = '연 반복매출 기준'
  } else if (s.sector === 'research') {
    if (s.paidWins < 2) return na('검증 계약이 2건 이상 있어야 범위를 말할 수 있습니다')
    const mrr = mrrOf(s)
    low = ttm * (0.7 + 0.5 * q) * climate + mrr * 12 * 1.2
    high = ttm * (1.3 + 1.2 * q) * climate + mrr * 12 * 2.6
    method = '검증 계약·라이선스 기준'
  } else {
    if (s.paidWins + s.sideDone < 2 || ttm <= 0) return na('매출로 인식한 계약이 2건 이상 있어야 합니다')
    const mrr = mrrOf(s)
    low = ttm * (0.5 + 0.3 * q) * climate + mrr * 12 * 0.9
    high = ttm * (0.95 + 0.85 * q) * climate + mrr * 12 * 2.1
    if (recentProfit > 0) { low = Math.max(low, recentProfit * 3); high = Math.max(high, recentProfit * 6 * 0.9) }
    method = recentProfit > 0 ? '12개월 매출·이익 기준' : '12개월 매출 기준'
  }
  const net = available(s) - debtOf(s) - payableOf(s) - s.taxAccrued
  return {
    na: false, method,
    evLow: roundVal(low), evHigh: roundVal(high),
    equityLow: Math.max(0, roundVal(low + net)), equityHigh: Math.max(0, roundVal(high + net)),
  }
}

/** 투자 후 지분. 기존 주주는 V/post 비율로 줄고 합계는 정확히 10,000bp. */
export function dilute(cap: Holder[], investor: string, amount: number, pre: number): Holder[] {
  const post = pre + amount
  const inv = Math.round((amount / post) * 10000)
  const rest = 10000 - inv
  const next = cap.map(h => ({ ...h, bp: Math.floor((h.bp * rest) / 10000) }))
  let left = rest - next.reduce((a, h) => a + h.bp, 0)
  // 나머지는 원래 지분이 큰 순서대로 1bp씩 (결정론)
  const order = next.map((_, i) => i).sort((a, b) => cap[b].bp - cap[a].bp || a - b)
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) next[order[i]].bp += 1
  return [...next, { id: `inv${cap.length}`, name: investor, bp: inv }]
}

/** 투자자가 보는 견인력 0~1 */
export function traction(s: GameState): number {
  const m = s.months
  const recent = m.slice(-6).reduce((a, x) => a + x.revenue, 0)
  const prior = m.slice(-12, -6).reduce((a, x) => a + x.revenue, 0)
  const growth = clamp(prior > 0 ? recent / prior - 1 : recent > 0 ? 0.6 : 0, 0, 1)
  const saas = sectorOf(s.sector).model === 'saas'
  const proof = saas ? clamp(s.saas.paid / 700, 0, 1) : clamp(s.paidWins / 8, 0, 1)
  return clamp(0.34 * (s.fit / 100) + 0.34 * proof + 0.32 * growth, 0, 1)
}

export function termOffer(s: GameState, r: number) {
  const tr = traction(s)
  const climate = 0.6 + 0.8 * (s.market.funding / 100)
  const round = s.funding.pitchCount
  // 폭풍을 아는 투자자는 몸값을 낮춰 부른다
  const pre = roundVal((22000 + 125000 * tr * tr) * climate * (1 + 0.3 * Math.max(0, round - 1)) * (calm(s.config) ? 1 : STORM.vc))
  const share = 0.14 + 0.09 * (1 - s.market.funding / 100) + 0.05 * r
  const amount = Math.round((pre * share) / (1 - share) / 500) * 500
  return { pre, amount, investorBp: Math.round((amount / (pre + amount)) * 10000) }
}
