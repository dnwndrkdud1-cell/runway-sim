/** 계수를 하나씩 바꿔 세 정책의 60개월 생존률이 어떻게 움직이는지 본다. 데이터 파일은 바꾸지 않는다. */
import { COEF, SECTORS, seedFromNumber, startGame, tick, type GameConfig } from '../src/engine'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../src/engine/policies'
const N = Number(process.argv[2] ?? 200), only = process.argv[3]
const base = JSON.stringify(COEF), sec = JSON.stringify(SECTORS)
const reset = () => { Object.assign(COEF, JSON.parse(base)); const s = JSON.parse(sec); SECTORS.forEach((x, i) => Object.assign(x, s[i])) }
const C = COEF as unknown as { sign: Record<string, number>; loan: Record<string, number>; morale: Record<string, number>; factoring: Record<string, number> }
const ease = (w: number, d: number, trial = 1) => { for (const s of SECTORS) { s.workBuild *= w; s.workDeliver *= w; s.direct = [s.direct[0] * d, s.direct[1] * d]; if (s.saas) s.saas.trialBase *= trial } }
const cases: Record<string, () => void> = {
  'w.88 t1.06': () => ease(0.88, 1, 1.06),
  'w.84 t1.08': () => ease(0.84, 1, 1.08),
  'w.80 t1.10': () => ease(0.8, 1, 1.1),
}
for (const name in cases) {
  if (only && !name.includes(only) && name !== '지금') continue
  reset(); cases[name]()
  const out: string[] = []
  for (const id of ['random', 'balanced', 'expert'] as PolicyId[]) {
    let ok = 0, acq = 0, m12 = 0; const t: number[] = [], bs: Record<string, [number, number]> = {}
    for (let i = 0; i < N; i++) {
      const config: GameConfig = { scenarioVersion: 'x', seed: seedFromNumber(i), difficulty: 'normal', capital: 10000 }
      let { state: s } = startGame(config, policySetup(id, config, sectorForSeed(i)))
      while (s.phase !== 'ended') s = tick(s, policyMonth(id, s))
      t.push(s.turn); if (s.turn >= 12) m12++; if (s.turn >= 60 && s.outcome!.ending !== 'insolvent') ok++; if (s.outcome!.ending === 'acquired') acq++; const q = (bs[s.sector] ??= [0, 0]); q[1]++; if (s.outcome!.ending !== 'insolvent') q[0]++
    }
    t.sort((a, b) => a - b)
    out.push(`${id} ${(100 * ok / N).toFixed(1)}%(+${(100 * acq / N).toFixed(1)}) 1년 ${(100 * m12 / N).toFixed(0)}% 중앙 ${t[N >> 1]} [${Object.values(bs).map(([x, y]) => Math.round(100 * x / y)).join('/')}]`)
  }
  console.log(name.padEnd(28), out.join(' | '))
}
