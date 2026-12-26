import type { GameState } from '../engine/types'

/** 종료 시점의 보유분과 이미 끝난 계약·전표를 구분한다. 금액은 엔진과 같은 만원 단위다. */
export function readPath(s: GameState) {
  const projects = s.closed.filter(c => (c.kind === 'main' || c.kind === 'repeat') && c.accepted > 0 && c.amount > 0)
  const clients = new Map<string, number>()
  for (const c of projects) clients.set(c.client, (clients.get(c.client) ?? 0) + c.amount)
  const projectAmount = projects.reduce((sum, c) => sum + c.amount, 0)
  const largest = projectAmount ? Math.max(...clients.values()) : null
  const collected = projects.filter(c => c.received > 0)
  const launch = s.product.released ? s.product.releaseMonth : null
  // makeLead는 출시 전 문의에 시범 검증 조건을 적용한다. 사건·부업·단순 문의는 빼고 수금된 건만 센다.
  const pilots = collected.filter(c => c.kind === 'main' && (!launch || c.created < launch))
  const settlements = s.ledger.filter(r => r.category === 'subscription' && r.in > 0)
  const monthsPaid = (prefix: string) => new Set(settlements.filter(r => r.id.startsWith(prefix)).map(r => r.month)).size
  const funding = (category: 'invest' | 'loan' | 'grant') =>
    s.ledger.reduce((sum, r) => sum + (r.category === category ? r.in : 0), 0)
  const recent = s.months.slice(-12)
  return {
    months: s.months.length, sector: s.sector,
    projects: projects.length, collected: collected.length, pilots: pilots.length,
    repeats: collected.filter(c => c.kind === 'repeat').length,
    projectAmount, largest, clients: clients.size,
    launch, version: launch ? s.product.version : null, interviews: s.interviews,
    trials: s.saas.trialsTotal, conversions: s.saas.signedTotal,
    paidMonths: s.months.filter(m => m.paid > 0).length,
    subscriptionMonths: monthsPaid('SAAS-'), maintenanceMonths: monthsPaid('MNT-'),
    cashMonths: recent.filter(m => m.opNet >= 0).length,
    operatingCash: recent.reduce((sum, m) => sum + m.opNet, 0),
    investment: funding('invest'), loan: funding('loan'), grant: funding('grant'),
    firstTeam: s.months[0]?.headcount ?? null, lastTeam: s.months.at(-1)?.headcount ?? null,
    peakTeam: s.months.length ? Math.max(...s.months.map(m => m.headcount)) : null,
  }
}

export type Path = ReturnType<typeof readPath>
