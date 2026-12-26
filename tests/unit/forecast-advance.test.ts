import { describe, expect, it } from 'vitest'
import { forecast, GOVERNANCE_SCENARIO, startGame, tick } from '../../src/engine'
import { deferredOf, receivableOf } from '../../src/engine/economy'
import { cfg, ledgerProblems, setupOf } from './helpers'

function example(advance: number) {
  const s = startGame(cfg('TEST-R011', {
    scenarioVersion: GOVERNANCE_SCENARIO, capital: 5500,
    fixture: { fixedMonthlyCost: 970, noEvents: true, noMarket: true, scripted: [{
      id: 'TEST', client: '가상 예약 사업', amount: 6500, acceptMonth: 4,
      receipts: [
        ...(advance ? [{ kind: 'advance' as const, month: 2, amount: advance }] : []),
        { kind: 'balance', month: 6, amount: 6500 - advance },
      ],
    }] },
  }), setupOf()).state
  Object.assign(s.contracts[0], { due: 4, payLag: 2, advancePct: advance ? 30 : 0 })
  return s
}

describe('기준 전망의 선금과 잔금', () => {
  it('예약 선금은 예정 월의 입금에만 넣고 완납 시 두 계약의 전망과 실제 경로 차이가 모두 사라진다', () => {
    let a = example(1950), b = example(0)
    const before = JSON.stringify(a)
    const scheduled = forecast(a).points, plain = forecast(b).points
    expect(scheduled.map((p, i) => p.base - plain[i].base)).toEqual([0, 1950, 1950, 1950, 1950, 0])
    expect(scheduled.map((p, i) => p.safe - plain[i].safe)).toEqual([0, 0, 1950, 1950, 1950, 1950])
    expect(scheduled[5].base).toBe(9540)
    expect(JSON.stringify(a)).toBe(before)
    expect(deferredOf(a)).toBe(0)
    for (let month = 1; month <= 6; month++) {
      a = tick(a, { month })
      b = tick(b, { month })
      expect(a.cash - b.cash).toBe(scheduled[month - 1].base - plain[month - 1].base)
      if (month === 2) {
        expect(deferredOf(a)).toBe(1950)
        expect(a.schedule.some(x => x.kind === 'advance')).toBe(false)
        expect(forecast(a, 4).points[3].base).toBe(forecast(b, 4).points[3].base)
      }
      if (month === 4) {
        expect(deferredOf(a)).toBe(0)
        expect(receivableOf(a)).toBe(4550)
        expect(forecast(a, 2).points[1].base).toBe(forecast(b, 2).points[1].base)
      }
    }
    expect([a.cash, b.cash]).toEqual([6180, 6180])
    expect([...ledgerProblems(a), ...ledgerProblems(b)]).toEqual([])
  })

  it('선금을 요청했어도 예약이나 실수령이 없으면 전망에 선금을 넣거나 잔금을 깎지 않는다', () => {
    const s = example(0)
    const plain = forecast(s)
    s.contracts[0].negotiated = true
    s.contracts[0].advancePct = 30
    expect(forecast(s)).toEqual(plain)
  })

  it('검수 중인 계약의 실수령액과 여러 예약분을 구분하고 다른 계약 입금은 그대로 둔다', () => {
    const s = example(1950), plain = forecast(example(0)).points
    const c = s.contracts[0]
    c.stage = 'review'
    c.received = 500
    s.cash += 500
    s.schedule.push({ ...s.schedule[0], id: 'TEST:mid', amount: 400, month: 3 },
      { ...s.schedule[0], id: 'OTHER:adv', contractId: 'OTHER', amount: 200, month: 5 })
    expect(forecast(s).points.map((p, i) => p.base - plain[i].base)).toEqual([500, 2450, 2850, 2850, 3050, 200])
  })
})
