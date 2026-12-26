/** 문서 11장 검증용 고정 자료 생성: 장부 A 두 판, 1판 저장 견본 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { startGame, tick, type GameConfig, type GameState } from '../src/engine'

mkdirSync('docs/fixtures', { recursive: true })
const base = { companyName: '고정자료', sector: 'b2b' as const, context: 1, founderPoints: { SALES: 15, DOMAIN: 10, PM: 5 }, founderPay: 250, interviews: [], samples: [], rerolls: 0, hires: [], alloc: { founder: { build: 0, sell: 60, deliver: 20, secure: 0, care: 10, finance: 10 } }, priority: 'balanced' as const, side: 'none' as const, ad: 0, applyLoan: false }
const book = (name: string, receipts: { month: number; amount: number; kind: 'advance' | 'balance' }[]) => {
  const c: GameConfig = { scenarioVersion: 'season1-v1.3', seed: 'FIXT-000A', difficulty: 'normal', capital: 15000, fixture: { fixedMonthlyCost: 4500, noEvents: true, noMarket: true, scripted: [{ id: 'FA', client: '새벽두시물류', amount: 8000, acceptMonth: 3, receipts }] } }
  let s: GameState = startGame(c, base).state
  for (let t = 1; t <= 5; t++) s = tick(s, { month: t })
  const rows = ['월,일,적요,들어온 돈,나간 돈,남은 돈', ...s.ledger.map(r => [r.month, r.day, r.label, r.in, r.out, r.balance].join(','))]
  const months = ['', '월,시작,들어옴,나감,끝,인식매출,선수금,미수금,미지급', ...s.months.map(m => [m.month, m.opening, m.inflow, m.outflow, m.closing, m.revenue, m.deferred, m.receivable, m.payable].join(','))]
  writeFileSync(`docs/fixtures/ledger-A-${name}.csv`, '\ufeff' + [...rows, ...months].join('\n') + '\n')
  console.log(name, s.months.map(m => `M${m.month} ${m.closing}${m.payable ? ` (미지급 ${m.payable})` : ''}`).join(' → '))
}
book('no-advance', [{ month: 5, amount: 8000, kind: 'balance' }])
book('advance', [{ month: 1, amount: 4000, kind: 'advance' }, { month: 5, amount: 4000, kind: 'balance' }])
// 1판 저장 견본: capital 대신 cash, plans 대신 months, flex·seen 없음
writeFileSync('docs/fixtures/save.v1.json', JSON.stringify({
  app: 'runway', schema: 1, id: 'old-1', savedAt: '2026-12-20T09:00:00Z',
  config: { scenarioVersion: 'season1-v1.0', seed: 'OLDS-0001', difficulty: 'normal', cash: 10000 },
  setup: { ...base, companyName: '옛날회사', hires: [{ id: 'RN-008@1', offer: 'standard' }], alloc: { founder: base.alloc.founder, 'RN-008@1': { build: 100, sell: 0, deliver: 0, secure: 0, care: 0, finance: 0 } }, side: 'education' },
  months: [{ focus: 'interview' }, {}, { ad: 100 }, {}],
}, null, 2) + '\n')
