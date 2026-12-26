/** 경험의 폭: 7가지 운영 방식 × 5개 사업 × 여러 시드. 실패 유형, 살아남은 방식, 원인 경로를 실제 기록에서 센다.
 *  사용: npx tsx scripts/diversity.ts [시드 수=200] [저장할 파일] */
import { writeFileSync } from 'node:fs'
import { SCENARIO_VERSION, causalChain, seedFromNumber, sectorOf, startGame, tick, type GameConfig, type GameState } from '../src/engine'
import { POLICY_NAMES, policyMonth, policySetup, type PolicyId } from '../src/engine/policies'

const N = Number(process.argv[2] ?? 200), out = process.argv[3]
const policies: PolicyId[] = ['random', 'balanced', 'specialist', 'bootstrap', 'growth', 'service', 'vc']
const sectors = ['consumer', 'b2b', 'gov', 'mfg', 'research'] as const
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)
const med = (a: number[]) => (a.length ? a.slice().sort((x, y) => x - y)[a.length >> 1] : 0)
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0)
const count = (l: string[]) => Object.fromEntries(Object.entries(l.reduce<Record<string, number>>((m, k) => ((m[k] = (m[k] ?? 0) + 1), m), {})).sort((a, b) => b[1] - a[1]))

/** 멈춘 회사가 마지막에 어떤 상태였는지. 위에서부터 먼저 맞는 하나로 센다. 사람이 아니라 돈·일정·구조로만 나눈다. */
export function failureType(s: GameState): string {
  const last = s.months[s.months.length - 1], six = s.months.slice(-7, -1)
  const owed = s.payables.reduce((a, p) => a + p.amount, 0)
  const rev6 = sum(six.map(m => m.revenue)), out6 = sum(six.map(m => m.opOut))
  const hired = s.log.filter(l => l.kind === 'hired' && l.month > s.turn - 9).length
  const quits = s.log.filter(l => l.kind === 'quit' && l.month > s.turn - 9).length
  const rework = s.log.filter(l => l.kind === 'rework' && l.month > s.turn - 9).length
  const saas = sectorOf(s.sector).model === 'saas'
  if (s.funding.raised > 0) return '투자받은 뒤 늘어난 고정비'
  if (last.receivable >= owed && rev6 >= out6 * 0.6) return '입금보다 빠른 지급일'
  if (quits >= 1 && rev6 > 0) return '과로 이탈 뒤 납품 차질'
  if (hired >= 1 && rev6 > 0) return '추가 채용 뒤 커진 급여'
  if (rework >= 3) return '검수 보류와 재작업'
  if (saas && s.product.released) return '유료 고객보다 큰 운영비'
  if (last.backlog >= owed && last.backlog > 0) return '끝내지 못한 납품'
  if (!s.product.released && s.paidWins === 0) return '첫 매출 전에 떨어진 자본금'
  if (s.paidWins <= 2) return '한두 건에서 멈춘 매출'
  return '줄어든 계약과 그대로인 고정비'
}
/** 살아남은 회사가 돈을 번 방식. 매출이 어디서 왔고 바깥 돈을 썼는지로 나눈다. */
export function winType(s: GameState): string {
  const cash = (k: string[]) => sum(s.ledger.filter(r => k.includes(r.category)).map(r => r.in))
  const sub = cash(['subscription']), side = cash(['side']), all = cash(['customer', 'advance', 'subscription', 'side']) || 1
  const money = s.funding.raised > 0 ? '투자' : s.funding.loanCount > 0 ? '대출' : '자력'
  const src = sub / all >= 0.5 ? '반복매출' : side / all >= 0.2 ? '보조 상품 병행' : '납품 계약'
  return `${src}·${money}`
}

const games: { policy: PolicyId; sector: string; s: GameState }[] = []
const t0 = Date.now()
for (const policy of policies) for (let i = 0; i < N; i++) {
  const sector = sectors[i % 5], config: GameConfig = { scenarioVersion: SCENARIO_VERSION, seed: seedFromNumber(i), difficulty: 'normal', capital: 10000 }
  let { state: s } = startGame(config, policySetup(policy, config, sector))
  while (s.phase !== 'ended') s = tick(s, policyMonth(policy, s))
  games.push({ policy, sector, s })
}
const dead = (s: GameState) => s.outcome!.ending === 'insolvent'
const paths = games.map(g => causalChain(g.s).map(c => c.kind).join('>'))
const byPolicy = Object.fromEntries(policies.map(p => {
  const l = games.filter(g => g.policy === p).map(g => g.s), alive = l.filter(s => !dead(s))
  const first = l.map(s => s.log.find(x => x.kind === 'hired' && x.month > 1)?.month ?? 0).filter(Boolean)
  const adv = l.map(s => { const c = [...s.closed, ...s.contracts].filter(x => x.signed > 0); return c.length ? c.filter(x => x.advancePct > 0).length / c.length : 0 })
  return [POLICY_NAMES[p], {
    games: l.length, nonFail: pct(alive.length, l.length), survive12: pct(l.filter(s => s.turn > 12 || (s.turn === 12 && !dead(s))).length, l.length), survive60: pct(l.filter(s => s.turn >= 60 && !dead(s)).length, l.length), acquired: pct(l.filter(s => s.outcome!.ending === 'acquired').length, l.length),
    medianEnd: med(l.map(s => s.turn)), minCashMedian: med(l.map(s => s.minCash)), quitPerGame: Math.round((10 * sum(l.map(s => s.log.filter(x => x.kind === 'quit').length))) / l.length) / 10,
    laterHires: Math.round((10 * sum(l.map(s => s.log.filter(x => x.kind === 'hired' && x.month > 1).length))) / l.length) / 10, firstHireMonth: med(first), advanceShare: Math.round(100 * (sum(adv) / l.length)), pivots: pct(l.filter(s => s.log.some(x => x.kind === 'pivot')).length, l.length),
    loans: pct(l.filter(s => s.funding.loanCount > 0).length, l.length), raised: pct(l.filter(s => s.funding.raised > 0).length, l.length), endings: count(l.map(s => s.outcome!.ending)),
  }]
}))
const fails = count(games.filter(g => dead(g.s)).map(g => failureType(g.s))), wins = count(games.filter(g => !dead(g.s) && g.s.outcome!.ending !== 'windDown').map(g => winType(g.s)))
const pathCount = count(paths), repeated = Object.entries(pathCount).filter(([, n]) => n >= 5)
/** 경로가 길어지면 처음부터 끝까지 똑같은 판은 드물다. 끝나기 전 네 단계가 같은 것끼리도 묶어 센다. */
const tails = count(paths.map(p => p.split('>').slice(-4).join('>'))), tails5 = Object.entries(tails).filter(([, n]) => n >= 5)
const combos = new Set(games.map(g => `${g.sector}|${g.s.config.seed}|${g.policy}|${[...g.s.staff.map(p => p.id), ...g.s.alumni.map(a => a.id)].sort().join(',')}`)).size
const grid = Object.fromEntries(sectors.map(k => [k, Object.fromEntries(policies.map(p => { const l = games.filter(g => g.policy === p && g.sector === k); return [POLICY_NAMES[p], pct(l.filter(g => !dead(g.s)).length, l.length)] }))]))
const report = {
  note: '정책 봇이 만든 기록이다. 사람이 해 본 결과가 아니며 실제 창업 통계도 아니다.', seedsPerPolicy: N, games: games.length, teamSectorCombos: combos, ms: Date.now() - t0,
  byPolicy, bySector: grid, endings: count(games.map(g => g.s.outcome!.ending)), failureTypes: fails, failureTypesSeen5: Object.values(fails).filter(n => n >= 5).length, winTypes: wins, winTypesSeen5: Object.values(wins).filter(n => n >= 5).length,
  causalPaths: Object.keys(pathCount).length, causalPathsSeen5: repeated.length, topPaths: Object.fromEntries(repeated.slice(0, 15)), causalTails: Object.keys(tails).length, causalTailsSeen5: tails5.length, topTails: Object.fromEntries(tails5.slice(0, 15)),
}
console.log(JSON.stringify(report, null, 1))
if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n')
