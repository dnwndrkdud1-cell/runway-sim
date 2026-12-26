import { COEF } from './data'
import { available, forecast, payableOf, type ForecastPoint } from './economy'
import { hrOf } from './hr'
import { reviewContracts, shaky, workContracts } from './pipeline'
import { buildPoints } from './product'
import { PREVIEW } from './rng'
import { bonusOf } from './synergy'
import { teamMetrics } from './team'
import { UNANSWERED, cloneState, tick } from './tick'
import type { GameState, LedgerCategory, MonthPlan } from './types'
import { lastOf } from './version'

/** 같은 성격의 돈을 한 줄로 묶는다. 화면의 '이번 달 계산'이 이 순서를 그대로 쓴다. */
const IN: [string, string, LedgerCategory[]][] = [
  ['client', '고객이 줄 돈', ['customer', 'advance', 'side']],
  ['sub', '구독·유지관리', ['subscription']],
  ['factoring', '조기회수', ['factoring']],
  ['loan', '빌린 돈', ['loan']],
  ['rescue', '동아줄과 마지막 승부', ['rescue']],
  ['invest', '투자금', ['invest', 'capital']],
]
const OUT: [string, string, LedgerCategory[]][] = [
  ['wage', '급여와 사업주 부담', ['wage', 'founder', 'burden']],
  ['office', '사무실·도구', ['rent', 'cloud', 'misc', 'fixture']],
  ['direct', '납품 직접비', ['direct']],
  ['model', '모델·서버 사용료', ['model']],
  ['ad', '홍보비', ['ad']],
  ['event', '사건·전환 비용', ['event']],
  ['people', '채용·정산', ['recruit', 'onboarding', 'settlement']],
  ['refund', '환불·지체금', ['refund']],
  ['debt', '대출 이자와 원금', ['interest', 'principal']],
  ['tax', '세금', ['tax']],
]
/** 결재한 뒤의 회사: 괜찮음, 지급이 밀림, 지난달 것도 못 갚아 마지막 승부로 몰림, 문을 닫음, 팔림, 스스로 정리함 */
export type Fate = 'ok' | 'crisis' | 'brink' | 'closed' | 'sold' | 'wound'
const fateOf = (s: GameState): Fate => (s.flags.acquired ? 'sold' : s.flags.windDown ? 'wound' : s.flags.insolvent ? 'closed' : s.payables.length ? (s.flags.stand === s.turn + 1 ? 'brink' : 'crisis') : 'ok')
const endOf = (s: GameState) => available(s) - payableOf(s)
export interface CashLine { key: string; name: string; amount: number }
export interface MonthPreview {
  month: number
  /** 지금 자유롭게 쓸 수 있는 돈 */
  open: number
  ins: CashLine[]
  outs: CashLine[]
  /** 월말에 남는 돈. 모자라면 음수이고 그 크기가 밀리는 금액이다. */
  end: number
  /** 아직 답하지 않아 값을 넣지 않은 서류의 수 */
  asks: number
  /** 이번 달에 들어오기로 했지만 늦어질 수 있는 고객 잔금 */
  mayLate: number
  /** 그 돈이 모두 늦고, 깨질 수 있는 계약이 모두 깨지고, 떠날 수 있는 사람이 모두 떠났을 때의 월말과 회사 상태. refund는 깨지면 돌려줄 돈, quit은 떠날 사람과 퇴직 정산 */
  worst?: { end: number; fate: Fate; refund: number; quit?: { who: string[]; cost: number } }
  /** 이번 달에 결과가 나오지만 셈에 넣지 않은 심사 */
  waiting: CashLine[]
  /** 이대로 결재했을 때의 회사 상태 */
  fate: Fate
  /** 조기회수를 골랐다면 넘긴 채권과 받은 현금 */
  factoring?: { sum: number; got: number }
  /** 이번 달부터 여섯 달 */
  points: ForecastPoint[]
  /** 예행 계산이 끝난 뒤의 회사. 월말에 정리하면 얼마가 남는지처럼 이어지는 셈에 쓴다. */
  after: GameState
}

/**
 * 앞으로 n달의 통장. 맡아 둔 일은 지금 사람들이 지금 속도로 해 나간다고 보고, 직접비와 검수와 지체금은 실제 결재와 같은 코드로 셈한다.
 * 새로 딸 계약은 넣지 않는다. base는 약속한 달에 돈이 들어올 때, safe는 한 달씩 늦을 때다.
 */
export function aheadOf(now: GameState, n: number): ForecastPoint[] {
  if (now.config.fixture) return forecast(now, n).points
  const rest = forecast({ ...now, contracts: [], schedule: [] }, n).points, s = cloneState(now)
  s.config = { ...s.config, marketSeed: PREVIEW, late: false }
  const b = bonusOf(s.activeSynergies), m = teamMetrics(s, s.turn + 1, b.rampAdd), points = buildPoints(s, m, b, s.turn + 1)
  const share = s.policies.priority === 'product' ? 0.35 : s.policies.priority === 'balanced' ? 0.6 : 0.88, deliver = m.power.deliver * (0.8 + 0.2 * (s.clarity / 100))
  let base = 0, safe = 0, before = 0
  return rest.map(p => {
    const t = p.month, due = s.schedule.filter(x => x.month <= t)
    let got = 0, paid = 0
    s.schedule = s.schedule.filter(x => x.month > t)
    for (const x of due) {
      if (x.kind !== 'grant') got += x.amount // 용도 제한금은 급여에 쓸 수 없다
      const c = s.contracts.find(q => q.id === x.contractId)
      if (c) c.received += x.amount
    }
    const book = { pay: (o: { amount: number }) => { paid += o.amount; return { paid: o.amount, unpaid: 0 } } }
    const need = s.contracts.reduce((a, c) => a + (c.stage === 'signed' ? Math.max(0, c.buildNeed - c.buildDone) : 0), 0)
    workContracts(s, t, Math.min(need, points * share), deliver, b, book)
    reviewContracts(s, t, m, b, book)
    base += got - paid
    safe += before - paid
    before = got
    return { month: t, base: Math.round(p.base + base), safe: Math.round(p.safe + safe) }
  })
}

/**
 * 지금 고른 결정대로 한 달을 미리 계산한다. 실제 결재와 같은 코드가 돌지만 숨은 주사위는 굴리지 않는다.
 * 고객은 제때 주고, 심사 중인 대출·지원금은 아직 없는 돈이며, 장애나 퇴사는 일어나지 않는다고 본다.
 */
export function previewMonth(s: GameState, plan: Partial<MonthPlan> = {}): MonthPreview {
  const month = s.turn + 1
  const after = tick(s, { ...plan, month }, true)
  const sums: Partial<Record<LedgerCategory, number>> = {}
  const add = (k: LedgerCategory, v: number) => { sums[k] = (sums[k] ?? 0) + v }
  let old = 0, due = false
  for (let i = after.ledger.length - 1; i >= 0 && after.ledger[i].month === month; i--) {
    const r = after.ledger[i]
    if (r.category === 'grant') continue // 용도 제한금은 급여에 쓸 수 없어 따로 센다
    const out = r.out - (r.restrictedUse ?? 0)
    if (r.id.includes('~')) old += out
    else add(r.category, r.in + out)
    if (r.in && (r.category === 'customer' || r.category === 'side')) due = true
  }
  for (const p of after.payables) if (p.since === month) add(p.category, p.amount); else old += p.amount
  const group = (rows: typeof IN): CashLine[] => rows.map(([key, name, cats]) => ({ key, name, amount: cats.reduce((a, c) => a + (sums[c] ?? 0), 0) })).filter(x => x.amount > 0)
  const ins = group(IN), outs = group(OUT)
  if (old > 0) outs.unshift({ key: 'old', name: '밀린 돈 갚기', amount: old })
  const end = endOf(after)
  // 들어올 잔금, 깨질 수 있는 계약, 떠날 수 있는 사람이 있으면 모두 나쁘게 풀리는 달도 한 번 더 돌려 본다
  const shake = due || shaky(s, month).some(x => x.now) || s.staff.some(p => p.warned > 0 && p.warned === s.turn) || !!hrOf(s, month)?.items.some(i => i.scout)
  const slow = shake ? tick(s, { ...plan, month }, 'late') : null, got = (x: GameState) => x.ledger.reduce((a, r) => a + (r.month === month && (r.category === 'customer' || r.category === 'side') ? r.in : 0), 0)
  const fresh = (x: GameState, ...kinds: string[]) => x.log.slice(s.log.length).filter(l => l.month === month && kinds.includes(l.kind)), back = (x: GameState) => fresh(x, 'canceled').reduce((a, l) => a + Number(l.p.refund), 0)
  const mayLate = slow ? got(after) - got(slow) : 0, refund = slow ? back(slow) - back(after) : 0, left = slow ? fresh(slow, 'quit', 'scouted') : []
  const quit = left.length ? { who: left.map(l => String(l.p.who)), cost: left.reduce((a, l) => a + Number(l.p.cost), 0) } : undefined
  // 나쁘게 풀린 협의는 이번 달 일감도 줄여 돈이 덜 나가기도 한다. 바닥은 보통의 예상보다 높게 적지 않는다.
  const low = slow ? Math.min(end, endOf(slow)) : end
  const f = s.funding, waiting: CashLine[] = []
  if (f.loanReview === month) waiting.push({ key: 'loan', name: '대출 심사 결과', amount: f.loanCount ? 0 : COEF.loan.amount })
  if (f.grantReview?.month === month) waiting.push({ key: 'grant', name: '지원사업 심사 결과', amount: f.grantReview.amount })
  for (const b of s.bets) if (b.taken && b.hit === undefined && b.due === month) waiting.push({ key: `bet:${b.id}`, name: `‘${b.name}’의 결과`, amount: 0 })
  const sale = after.log.slice(s.log.length).find(l => l.kind === 'factoring')
  return {
    month, open: available(s), ins, outs, end, asks: Object.values(plan.events ?? {}).filter(v => v === UNANSWERED).length + (plan.relic === UNANSWERED ? 1 : 0) + ((plan.stand?.how as string) === UNANSWERED ? 1 : 0), mayLate, waiting, fate: fateOf(after), ...(slow && mayLate + refund + (quit?.cost ?? 0) > 0 && low < end ? { worst: { end: low, fate: fateOf(slow), refund, ...(quit ? { quit } : {}) } } : {}),
    ...(sale ? { factoring: { sum: Number(sale.p.sum), got: Number(sale.p.got) } } : {}),
    // 판이 끝난 뒤의 달은 넣지 않는다
    points: [{ month, base: end, safe: low }, ...aheadOf(after, 5)].filter(p => p.month <= Math.max(month, lastOf(s.config))), after,
  }
}
