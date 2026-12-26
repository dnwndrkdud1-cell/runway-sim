/** 보조 상품 하나가 모든 판을 이기게 만드는지 확인한다. 같은 시드·같은 운영에서 보조 상품만 바꾼다. 사용: tsx scripts/side-check.ts [사업당 시드 수] */
import { SCENARIO_VERSION, seedFromNumber, startGame, tick, type GameConfig, type SideKind } from '../src/engine'
import { POLICY_NAMES, policyMonth, policySetup, type PolicyId } from '../src/engine/policies'
const N = Number(process.argv[2] ?? 60)
const ids = (process.argv[3]?.split(',') ?? ['balanced', 'expert', 'service']) as PolicyId[]
for (const id of ids) for (const side of ['policy', 'none', 'education', 'diagnosis', 'consulting'] as (SideKind | 'policy')[]) {
  const row: string[] = []
  for (const sector of ['consumer', 'b2b', 'gov', 'mfg', 'research'] as const) {
    let ok = 0
    for (let i = 0; i < N; i++) {
      const c: GameConfig = { scenarioVersion: SCENARIO_VERSION, seed: seedFromNumber(4000 + i), difficulty: 'normal', capital: 10000 }
      const setup = policySetup(id, c, sector)
      if (side !== 'policy') setup.side = side
      let { state: s } = startGame(c, setup)
      while (s.phase !== 'ended') { const p = policyMonth(id, s); if (side !== 'policy') p.side = side; s = tick(s, p) }
      if (s.outcome!.ending !== 'insolvent') ok++
    }
    row.push(`${sector} ${String(Math.round((100 * ok) / N)).padStart(3)}%`)
  }
  console.log(POLICY_NAMES[id].padEnd(6), side.padEnd(11), row.join('  '))
}
