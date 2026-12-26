import { SCENARIO_VERSION, seedFromNumber, startGame, tick, type GameConfig, type GameState, type MonthPlan, type Run, type SetupPlan } from '../../src/engine'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../../src/engine/policies'

export const cfg = (seed = 'TEST-0001', x: Partial<GameConfig> = {}): GameConfig => ({ scenarioVersion: 'season1-v1.3', seed, difficulty: 'normal', capital: 10000, ...x })
export const alloc = (build = 0, sell = 0, deliver = 0, secure = 0, care = 0, finance = 0) => ({ build, sell, deliver, secure, care, finance })
export const setupOf = (x: Partial<SetupPlan> = {}): SetupPlan => ({
  companyName: '시험회사', sector: 'b2b', context: 1, founderPoints: { SALES: 15, DOMAIN: 10, PM: 5 }, founderPay: 250, interviews: [], samples: [], rerolls: 0, hires: [],
  alloc: { founder: alloc(0, 60, 20, 0, 10, 10) }, priority: 'balanced', side: 'none', ad: 0, applyLoan: false, ...x,
})
export const hire = (...ids: string[]) => ids.map(id => ({ id, offer: 'standard' as const }))

export function playBot(id: PolicyId, i: number, x: Partial<GameConfig> = {}): { run: Run; end: GameState; states: GameState[] } {
  const config = cfg(seedFromNumber(i), x)
  const setup = policySetup(id, config, sectorForSeed(i))
  const plans: MonthPlan[] = []
  let s = startGame(config, setup).state
  const states = [s]
  while (s.phase !== 'ended') { const p = policyMonth(id, s); plans.push(p); s = tick(s, p); states.push(s) }
  return { run: { config, setup, plans }, end: s, states }
}

/** 장부 불변식: 전표 합계 = 잔액, 월별 시작+들어온 돈−나간 돈 = 끝, 음수 현금 없음, 지분 합 10,000bp */
export function ledgerProblems(s: GameState): string[] {
  const out: string[] = []
  let c = 0
  const ids = new Set<string>()
  for (const r of s.ledger) {
    if (ids.has(r.id)) out.push(`중복 전표 ${r.id}`)
    ids.add(r.id)
    if (![r.in, r.out, r.balance].every(v => Number.isSafeInteger(v) && v >= 0)) out.push(`정수 아님 ${r.id}`)
    c += r.in - r.out
    if (c !== r.balance) out.push(`잔액 불일치 ${r.id} ${c}≠${r.balance}`)
  }
  if (c !== s.cash) out.push('현금 불일치')
  for (const m of s.months) {
    if (m.opening + m.inflow - m.outflow !== m.closing) out.push(`${m.month}월 합계 불일치`)
    if (m.restricted > m.closing || m.restricted < 0) out.push(`${m.month}월 제한금 초과`)
    if (m.debt < 0 || m.payable < 0 || m.receivable < 0) out.push(`${m.month}월 음수`)
  }
  for (let i = 1; i < s.months.length; i++) if (s.months[i].opening !== s.months[i - 1].closing) out.push('월 이월 불일치')
  if (s.cap.reduce((a, h) => a + h.bp, 0) !== 10000) out.push('지분 합 오류')
  if (s.outcome && s.outcome.ending !== 'insolvent' && s.payables.length) out.push('미지급이 남았는데 폐업이 아님')
  // 계약마다 실제로 받은 돈(환불을 뺀 값)은 계약금액을 넘지 않는다
  const net: Record<string, number> = {}
  for (const r of s.ledger) if (r.ref && (r.category === 'customer' || r.category === 'advance' || r.category === 'side' || r.category === 'refund')) net[r.ref] = (net[r.ref] ?? 0) + r.in - r.out
  for (const p of s.payables) if (p.ref && p.category === 'refund') net[p.ref] = (net[p.ref] ?? 0) - p.amount // 아직 못 돌려준 환불
  for (const c of s.closed) {
    if (c.stage === 'canceled' && (net[c.id] ?? 0) !== 0) out.push(`취소 계약 정산 불일치 ${c.id}`)
    if ((c.stage === 'accepted' || c.stage === 'closed') && ((net[c.id] ?? 0) > c.amount || c.received > c.amount)) out.push(`계약금액보다 많이 받음 ${c.id}`)
  }
  return out
}

/** 폭풍이 있는 판의 설정 */
export const wild = (seed = 'STRM-0001', x: Partial<GameConfig> = {}): GameConfig => cfg(seed, { scenarioVersion: SCENARIO_VERSION, ...x })
/** 봇이 두던 판을 조건이 맞는 달에서 멈춰 그 직전 상태를 돌려준다 */
export function until(id: PolicyId, test: (s: GameState) => boolean, x: Partial<GameConfig> = {}, from = 0, tries = 120): GameState {
  for (let i = from; i < from + tries; i++) {
    const config = wild(seedFromNumber(i), x)
    let { state: s } = startGame(config, policySetup(id, config, sectorForSeed(i)))
    while (s.phase !== 'ended') { if (test(s)) return s; s = tick(s, policyMonth(id, s)) }
  }
  throw new Error('맞는 달을 찾지 못했습니다')
}
