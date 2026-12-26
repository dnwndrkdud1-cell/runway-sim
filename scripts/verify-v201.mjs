// node --import tsx scripts/verify-v201.mjs <의존성이 설치된 be4d22d 소스 폴더>
import { strict as assert } from 'node:assert'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

async function modules(base) {
  const load = path => import(pathToFileURL(resolve(base, path + '.ts')).href)
  return { ...await load('src/engine/index'), ...await load('tests/unit/helpers'), ...await load('src/state/save') }
}

assert(process.argv[2], '기준 소스 폴더를 지정해 주세요.')
const old = await modules(process.argv[2]), current = await modules('.')
assert.equal(old.ENGINE_VERSION, '2.0.1')
let saves = 0

for (const mode of ['60개월', '12개월', '일일']) {
  const rows = []
  for (let i = 0; i < (mode === '일일' ? 31 : 80); i++) {
    const day = '2026-12-' + String(i + 1).padStart(2, '0')
    const config = mode === '일일' ? old.dailyOf(day).config : {
      scenarioVersion: old.SCENARIO_VERSION, difficulty: ['normal', 'hard', 'nightmare', 'story'][i % 4],
      ...(mode === '12개월' ? { months: 12 } : {}),
    }
    if (mode === '일일') assert.deepEqual(old.dailyOf(day), current.dailyOf(day))
    const { run, states, end } = old.playBot('balanced', i, config)
    const next = current.playBot('balanced', i, config)
    assert.deepEqual(next.run, run)
    assert.equal(current.digest(next.end), old.digest(end))
    for (const turn of [Math.floor(end.turn / 2), end.turn]) {
      const state = states[turn], partial = { ...run, plans: run.plans.slice(0, turn) }
      const raw = JSON.stringify(old.makeSave(partial, state, 'baseline' + i, '2026-12-01T00:00:00Z'))
      const r = current.decodeSave(raw)
      assert(r.ok, r.why)
      assert.equal(r.changed, false)
      assert.equal(r.state.governance, undefined)
      assert.equal(current.digest(r.state), old.digest(state))
      assert.deepEqual(r.state.outcome, state.outcome)
      assert.deepEqual(r.state.ledger, state.ledger)
      assert.deepEqual(current.ledgerProblems(r.state), [])
      saves++
    }
    rows.push([old.digest(end), end.outcome.score, end.turn, end.outcome.ending])
  }
  console.log(mode, rows.length, '판 일치, 결과 요약값', old.hash53(JSON.stringify(rows)))
}
console.log('검증한 이전 저장 수', saves)
