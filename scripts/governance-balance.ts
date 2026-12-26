import { GOVERNANCE_SCENARIO, SCENARIO_VERSION, boardAgenda, digest, replay, seedFromNumber, startGame, tick, type GameConfig, type MonthPlan } from '../src/engine'
import { policyMonth, policySetup, sectorForSeed } from '../src/engine/policies'
import { ledgerProblems } from '../tests/unit/helpers'

const n = Number(process.argv[2] || 100)
for (const difficulty of ['normal', 'hard', 'nightmare'] as const) {
  for (const strategy of ['기존', '확인', '신뢰', '조언'] as const) {
    let survived = 0, closed = 0, score = 0, months = 0, warnings = 0, losses = 0, verified = 0, reused = 0
    for (let i = 0; i < n; i++) {
      const config: GameConfig = { seed: seedFromNumber(i), capital: 10000, difficulty, scenarioVersion: strategy === '기존' ? SCENARIO_VERSION : GOVERNANCE_SCENARIO }
      const setup = policySetup('expert', config, sectorForSeed(i)), plans: MonthPlan[] = []
      if (strategy !== '기존' && setup.hires.length) setup.appointment = { id: setup.hires[0].id, mission: 'quality', bp: 50 }
      let { state: s } = startGame(config, setup)
      while (s.phase !== 'ended') {
        const p = policyMonth('expert', s), a = boardAgenda(s)
        const events = p.events ??= {}
        if (a?.field) events[a.field.id] = (strategy === '조언' && a.field.choices.find(x => x.id === 'advise') || a.field.choices[0]).id
        if (a?.ally) {
          const ids = a.ally.choices.map(x => x.id)
          events[a.ally.id] = ids.includes('both') ? strategy === '신뢰' ? 'trust' : 'both' : ids.includes('accept') ? 'accept' : 'pass'
        }
        if (a?.elect) p.appointment = s.governance?.seat ?? { id: s.staff[0].id, mission: 'quality', bp: 50 }
        plans.push(p)
        s = tick(s, p)
      }
      const problems = ledgerProblems(s)
      if (problems.length || digest(replay({ config, setup, plans })) !== digest(s)) throw new Error([config.seed, difficulty, strategy, ...problems].join(' '))
      if (s.turn === 60 && s.outcome!.ending !== 'insolvent') survived++
      if (s.outcome!.ending === 'insolvent') closed++
      score += s.outcome!.score
      months += s.turn
      warnings += s.governance?.warnings ?? 0
      losses += s.governance?.losses ?? 0
      verified += s.governance?.verified ?? 0
      reused += s.governance?.reuse ?? 0
    }
    const avg = (v: number) => +(v / n).toFixed(2)
    console.log({ difficulty, strategy, n, survived, closed, score: avg(score), months: avg(months), warnings, losses, verified, reused })
  }
}
