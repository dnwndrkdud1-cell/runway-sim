import { describe, expect, it } from 'vitest'
import { COEF, makeLead, marketPath, pricePressure, seedFromNumber, startGame, teamMetrics, tick, upkeepChurn, type GameConfig } from '../../src/engine'
import { policyMonth, policySetup } from '../../src/engine/policies'

const config = (i: number): GameConfig => ({ scenarioVersion: 'season1-v1.3', seed: seedFromNumber(i), difficulty: 'normal', capital: 10000 })
const at = (month: number, i = 3) => { let { state: s } = startGame(config(i), policySetup('expert', config(i), 'b2b')); while (s.phase !== 'ended' && s.turn < month) s = tick(s, policyMonth('expert', s)); return s }

describe('뒤로 갈수록 세지는 압력', () => {
  it('경쟁은 해마다 조금씩 오르고 팀과 무관하게 시드로 정해진다', () => {
    let first = 0, last = 0
    for (let i = 0; i < 40; i++) { const p = marketPath(seedFromNumber(i), 'normal'); first += p[6].competition; last += p[58].competition }
    expect(last / 40).toBeGreaterThan(first / 40 + 15)
  })
  it('가격 압력은 경쟁이 세면 커지고 차별화가 쌓이면 줄며 상한을 넘지 않는다', () => {
    const s = at(20)
    const p = (competition: number, diff: number) => pricePressure({ ...s, diff, market: { ...s.market, competition } })
    expect(p(20, 0)).toBe(0)
    expect(p(50, 10)).toBeGreaterThan(p(40, 10))
    expect(p(50, 40)).toBeLessThan(p(50, 10))
    expect(p(95, 0)).toBeLessThanOrEqual(COEF.press.max)
  })
  it('압력은 새 계약의 금액만 줄이고 일의 양은 그대로 둔다', () => {
    const s = at(20)
    const calm = makeLead({ ...s, diff: 0, market: { ...s.market, competition: 10 } }, 21, 'probe')
    const hard = makeLead({ ...s, diff: 0, market: { ...s.market, competition: 45 } }, 21, 'probe')
    expect(hard.amount).toBeLessThan(calm.amount)
    expect(hard.buildNeed).toBe(calm.buildNeed)
    expect(hard.deliverNeed).toBe(calm.deliverNeed)
  })
  it('유지관리 고객은 돌볼 사람이 모자랄 때 더 자주 떠난다', () => {
    const s = at(20), m = teamMetrics(s, 21)
    const c = (care: number) => upkeepChurn(s, { ...m, coverage: { ...m.coverage, care } }, 21)
    expect(c(20)).toBeGreaterThan(c(60))
    expect(c(75)).toBe(c(100))
    expect(c(0)).toBeLessThanOrEqual(COEF.upkeep.max)
  })
})
