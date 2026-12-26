import { seedFromNumber, startGame, tick, teamMetrics, type GameConfig } from '../src/engine'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../src/engine/policies'
const id = (process.argv[2] ?? 'balanced') as PolicyId, i = Number(process.argv[3] ?? 1), upto = Number(process.argv[4] ?? 60)
const config: GameConfig = { scenarioVersion: 'x', seed: seedFromNumber(i), difficulty: 'normal', capital: 10000 }
const setup = policySetup(id, config, sectorForSeed(i))
let { state: s } = startGame(config, setup)
console.log(sectorForSeed(i), 'ctx', setup.context, s.staff.map(p => `${p.alias}/${p.archetype}/${p.salary}/setup${p.setup}`).join(', '))
for (const p of [s.founder, ...s.staff]) console.log(p.alias, JSON.stringify(p.alloc))
while (s.phase !== 'ended' && s.turn < upto) {
  const plan = policyMonth(id, s)
  s = tick(s, plan)
  const m = teamMetrics(s, s.turn)
  const c = s.months[s.months.length - 1]
  const st = (k: string) => s.contracts.filter(x => x.stage === k).length
  console.log(`M${String(s.turn).padStart(2)} cash${String(s.cash).padStart(6)} rev${String(c.revenue).padStart(5)} net${String(c.opNet).padStart(6)} ar${c.receivable} bk${c.backlog} mrr${c.mrr} paid${s.saas.paid} | ev${s.evidence.toFixed(0)} fit${s.fit.toFixed(0)} rep${s.reputation.toFixed(0)} cla${s.clarity.toFixed(0)} doc${s.docs.toFixed(0)} rel${s.product.reliability.toFixed(0)} def${s.product.defect.toFixed(0)} sec${s.product.secure.toFixed(0)} mod${s.product.modules.toFixed(0)} pr${s.product.progress.toFixed(0)}/${s.product.required}${s.product.released ? 'R' : ''} | L${st('lead')} P${st('proposal')} O${st('offer')} S${st('signed')} win${s.paidWins} side${s.sideDone} | cov ${Object.values(m.coverage).map(x => x.toFixed(0)).join('/')} qa${m.qaCov.toFixed(0)} n${m.n} fat${Math.max(...m.people.map(p => p.fatigue)).toFixed(0)} syn${s.activeSynergies.length} bot[${s.activeBottlenecks}] ${s.phase === 'crisis' ? 'CRISIS' : ''}`)
}
console.log(s.outcome?.ending, s.outcome?.score, s.outcome?.valuation)
if (process.argv[5]) for (const l of s.log) console.log(l.month, l.kind, JSON.stringify(l.p))
