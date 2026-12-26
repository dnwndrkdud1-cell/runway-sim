import { seedFromNumber, startGame, tick, type GameConfig } from '../src/engine'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../src/engine/policies'
const id = (process.argv[2] ?? 'random') as PolicyId, N = Number(process.argv[3] ?? 300)
const g: Record<string, number[]> = {}
const add = (k: string, v: number) => (g[k] ??= []).push(v)
for (let i = 0; i < N; i++) {
  const config: GameConfig = { scenarioVersion: 'x', seed: seedFromNumber(i), difficulty: 'normal', capital: 10000 }
  const setup = policySetup(id, config, sectorForSeed(i))
  let { state: s } = startGame(config, setup)
  const n = s.staff.length, pay = s.staff.reduce((a, p) => a + p.salary, 0)
  while (s.phase !== 'ended') s = tick(s, policyMonth(id, s))
  add('n=' + n, s.turn); add('pay<' + Math.ceil(pay / 300) * 300, s.turn); add('sector ' + setup.sector, s.turn)
  add('loan ' + (s.funding.loanCount > 0), s.turn); add('wins ' + Math.min(6, s.paidWins), s.turn)
}
for (const k of Object.keys(g).sort()) { const a = g[k].sort((x, y) => x - y); console.log(k.padEnd(18), 'n', a.length, 'median', a[a.length >> 1], '≥24:', Math.round(100 * a.filter(x => x >= 24).length / a.length) + '%', '60:', Math.round(100 * a.filter(x => x >= 60).length / a.length) + '%') }
