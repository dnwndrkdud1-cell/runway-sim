import { COEF, difficultyOf, sectorOf } from './data'
import { marketAt } from './market'
import { STORM, hookOf } from './relic'
import { powq } from './rng'
import { calm } from './storm'
import type { GameState, LedgerCategory, LedgerRow, Payable } from './types'

/** 용도 제한금(가상 연구비)을 쓸 수 있는 비용 항목 */
export const GRANT_OK: LedgerCategory[] = ['direct', 'cloud', 'model']
export const FINANCING: LedgerCategory[] = ['capital', 'loan', 'invest', 'grant', 'principal', 'rescue']

export interface Obligation { id: string; category: LedgerCategory; label: string; amount: number; ref?: string }

const EMPTY = {}
const idCache = new WeakMap<object, Set<string>>()

/** 한 달치 장부 기록기. 같은 전표 ID는 두 번 기록되지 않는다. */
export class Book {
  private ids: Set<string>
  duplicates: string[] = []
  constructor(public s: GameState, public t: number) {
    // 직전 상태의 전표 ID 집합을 물려받아 매달 처음부터 만들지 않는다
    const base = idCache.get(s.ledger.length ? s.ledger[s.ledger.length - 1] : EMPTY)
    this.ids = base && base.size === s.ledger.length ? new Set(base) : new Set(s.ledger.map(r => r.id))
  }
  /** 다음 달 계산이 이어받을 ID 집합을 남긴다 */
  seal() {
    const last = this.s.ledger[this.s.ledger.length - 1]
    if (last && this.ids.size === this.s.ledger.length) idCache.set(last, this.ids)
  }
  private push(row: Omit<LedgerRow, 'balance' | 'month'>) {
    this.ids.add(row.id)
    // 통장 날짜는 기록 순서대로 뒤로만 간다
    const last = this.s.ledger[this.s.ledger.length - 1]
    this.s.ledger.push({ ...row, day: last && last.month === this.t ? Math.max(last.day, row.day) : row.day, month: this.t, balance: this.s.cash })
  }
  /** 실제 입금. 중복 ID면 무시하고 false */
  receive(id: string, category: LedgerCategory, label: string, amount: number, day: number, ref?: string): boolean {
    const a = Math.round(amount)
    if (!Number.isSafeInteger(a) || a <= 0) return false
    if (this.ids.has(id)) { this.duplicates.push(id); return false }
    this.s.cash += a
    if (category === 'grant') this.s.restricted += a
    this.push({ id, day, category, label, in: a, out: 0, ref })
    return true
  }
  /** 지급. 모자라면 낼 수 있는 만큼만 내고 나머지는 미지급으로 남긴다. */
  pay(o: Obligation, day: number): { paid: number; unpaid: number } {
    const a = Math.round(o.amount)
    if (!Number.isSafeInteger(a) || a <= 0) return { paid: 0, unpaid: 0 }
    if (this.ids.has(o.id)) { this.duplicates.push(o.id); return { paid: 0, unpaid: 0 } }
    const s = this.s
    const fromGrant = GRANT_OK.includes(o.category) ? Math.min(s.restricted, a) : 0
    const free = Math.max(0, s.cash - s.restricted)
    const fromCash = Math.min(free, a - fromGrant)
    const paid = fromGrant + fromCash
    if (paid > 0) {
      s.cash -= paid
      s.restricted -= fromGrant
      this.push({ id: o.id, day, category: o.category, label: o.label, in: 0, out: paid, ref: o.ref, ...(fromGrant ? { restrictedUse: fromGrant } : {}) })
    } else this.ids.add(o.id)
    const unpaid = a - paid
    if (unpaid > 0) s.payables.push({ id: o.id, category: o.category, label: o.label, amount: unpaid, since: this.t, ...(o.ref ? { ref: o.ref } : {}) })
    return { paid, unpaid }
  }
  /** 밀린 미지급부터 갚는다. */
  settlePayables(day: number) {
    const s = this.s
    const keep: Payable[] = []
    for (const p of s.payables) {
      const id = `${p.id}~${this.t}`
      const fromGrant = GRANT_OK.includes(p.category) ? Math.min(s.restricted, p.amount) : 0
      const paid = fromGrant + Math.min(Math.max(0, s.cash - s.restricted), p.amount - fromGrant)
      if (paid > 0 && !this.ids.has(id)) {
        s.cash -= paid
        s.restricted -= fromGrant
        this.push({ id, day, category: p.category, label: `밀린 ${p.label}`, in: 0, out: paid, ref: p.ref, ...(fromGrant ? { restrictedUse: fromGrant } : {}) })
      }
      const rest = p.amount - paid
      if (rest > 0) keep.push({ ...p, amount: rest })
    }
    s.payables = keep
  }
}

export interface FixedCosts {
  wage: number; founder: number; burden: number; rent: number; cloud: number; misc: number; ad: number
  interest: number; principal: number; operating: number; total: number
}

/** 한 달 고정 지출. 문서 5장 예시: A+C+G 고용이면 1,260+250+151+160 = 1,821만원 */
/** 넷(대표 포함)을 넘는 자리의 값. 폭풍이 있는 판에서는 더 넓은 사무실로 옮기느라 비싸다. */
export const seatPrice = (s: Pick<GameState, 'config'>) => (calm(s.config) ? COEF.cost.extraSeat : STORM.seat)
/** 지금보다 한 사람씩 늘 때 사무실 값이 얼마나 더 드나 */
export const seatMore = (s: GameState, add: number) => { const n = s.staff.length + 1, f = COEF.cost.seatFree; return Math.round((Math.max(0, n + add - f) - Math.max(0, n - f)) * seatPrice(s) * difficultyOf(s.config.difficulty).costMult * (1 + hookOf(s, 'fixed'))) }
export function fixedCosts(s: GameState, t = s.turn + 1): FixedCosts {
  const c = COEF.cost
  const k = difficultyOf(s.config.difficulty).costMult * (1 + hookOf(s, 'fixed'))
  const market = marketAt(s, t)
  const wage = s.staff.reduce((a, p) => a + p.salary, 0)
  const founder = s.policies.founderPay
  const burden = Math.round(wage * c.burden)
  const n = s.staff.length + 1
  const rent = Math.round((c.rent + Math.max(0, n - c.seatFree) * seatPrice(s)) * k)
  const cloud = Math.round(c.cloud * k * (s.turn === 0 ? 1 : market.cloudCost) * (sectorOf(s.sector).model === 'saas' && s.product.released ? 1.4 : 1))
  const misc = Math.round(c.misc * k)
  const ad = s.policies.ad
  let interest = 0, principal = 0
  for (const l of s.loans) {
    if (l.balance <= 0) continue
    interest += Math.round((l.balance * l.rate) / 12)
    if (t > l.start + l.grace) principal += Math.min(l.balance, Math.ceil(l.principal / l.months))
  }
  const operating = wage + founder + burden + rent + cloud + misc + ad
  return { wage, founder, burden, rent, cloud, misc, ad, interest, principal, operating, total: operating + interest + principal }
}

export const available = (s: GameState) => s.cash - s.restricted
export const debtOf = (s: GameState) => s.loans.reduce((a, l) => a + l.balance, 0)
export const payableOf = (s: GameState) => s.payables.reduce((a, p) => a + p.amount, 0)

/** 미수금 = 매출로 인식해 청구했지만 아직 받지 못한 돈 */
export const receivableOf = (s: GameState) => s.schedule.reduce((a, x) => a + (x.kind === 'balance' ? x.amount : 0), 0)
/** 선수금 = 먼저 받았지만 아직 매출이 아닌 돈 */
export const deferredOf = (s: GameState) =>
  s.contracts.reduce((a, c) => a + (c.stage === 'signed' || c.stage === 'review' ? c.received : 0), 0)
/** 계약잔액 = 서명했지만 아직 인식하지 않은 금액 */
export const backlogOf = (s: GameState) => s.contracts.reduce((a, c) => a + (c.stage === 'signed' || c.stage === 'review' ? c.amount : 0), 0)

export interface Runway { months: number | null; basis: 'plan' | 'avg'; span: number; burn: number }

/** 잔여 런웨이 = 가용현금 ÷ 최근 최대 3개월 평균 순유출(금융 조달 제외) */
export function runway(s: GameState): Runway {
  const last = s.months.slice(-3)
  const avail = Math.max(0, available(s))
  if (last.length === 0) {
    const f = fixedCosts(s).total
    return { months: f > 0 ? avail / f : null, basis: 'plan', span: 0, burn: f }
  }
  const net = last.reduce((a, m) => a + m.opNet, 0) / last.length
  const burn = -net
  return { months: burn > 0 ? avail / burn : null, basis: 'avg', span: last.length, burn: Math.round(burn) }
}

export interface ForecastPoint { month: number; base: number; safe: number }
export interface Forecast { points: ForecastPoint[]; minBase: ForecastPoint; minSafe: ForecastPoint; fixed: FixedCosts }

/**
 * 앞으로 n개월 현금 예상. 난수를 미리 엿보지 않는다.
 * 보수: 청구가 끝난 돈만, 한 달씩 늦게. 기준: 납기대로 검수되고 반복매출이 유지된다고 가정.
 */
export function forecast(s: GameState, n = 6): Forecast {
  const f = fixedCosts(s)
  const saas = sectorOf(s.sector).model === 'saas'
  const mrr = s.saas.paid * s.saas.price + s.maintenance.reduce((a, m) => a + m.fee, 0)
  const unit = (sectorOf(s.sector).saas?.unitCost ?? 0) * (calm(s.config) ? 1 : STORM.unit)
  const recurringCost = Math.round(s.saas.paid * unit * s.market.modelCost + (saas && s.product.released ? 45 : 0) + s.maintenance.reduce((a, m) => a + m.fee * 0.12, 0))
  let base = available(s), safe = available(s)
  const owed = payableOf(s)
  base -= owed
  safe -= owed
  const points: ForecastPoint[] = []
  for (let i = 1; i <= n; i++) {
    const t = s.turn + i
    const due = (k: number) => s.schedule.filter(x => x.month === k && x.kind !== 'grant').reduce((a, x) => a + x.amount, 0)
    base += due(t)
    safe += due(t - 1)
    for (const c of s.contracts) {
      if (c.stage !== 'signed' && c.stage !== 'review') continue
      const expect = Math.max(c.due, s.turn + 1) + c.payLag
      if (expect === t) {
        // 입금 일정에 따로 잡힌 이 계약의 선금·중도금만 뺀다. 협상 비율은 입금이 아니다.
        const pending = s.schedule.reduce((sum, x) =>
          x.kind === 'advance' && x.contractId === c.id && x.month > s.turn ? sum + x.amount : sum, 0)
        base += c.amount - c.received - pending
      }
      const months = Math.max(1, c.due - s.turn)
      const directLeft = Math.max(0, Math.round(c.amount * c.directRate) - c.directPaid)
      if (i <= months) { const d = Math.round(directLeft / months); base -= d; safe -= d }
    }
    if (i > 1) { base += mrr; safe += Math.round(mrr * powq(0.88, i)) }
    let extra = 0
    for (const l of s.loans) if (l.balance > 0 && t > l.start + l.grace) extra += Math.min(l.balance, Math.ceil(l.principal / l.months))
    const cost = f.operating + f.interest + extra + recurringCost + (t % 6 === 0 ? s.taxAccrued : 0)
    base -= cost
    safe -= cost
    points.push({ month: t, base: Math.round(base), safe: Math.round(safe) })
  }
  const min = (k: 'base' | 'safe') => points.reduce((a, p) => (p[k] < a[k] ? p : a), points[0])
  return { points, minBase: min('base'), minSafe: min('safe'), fixed: f }
}
