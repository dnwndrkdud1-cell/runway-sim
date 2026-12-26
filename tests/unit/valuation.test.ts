import { describe, expect, it } from 'vitest'
import { dilute, eventsFor, startGame, tick, valuation } from '../../src/engine'
import { cfg, playBot, setupOf } from './helpers'

describe('K. 투자와 지분', () => {
  it('프리 15,000 + 투자 5,000 → 투자자 25%, 합계 10,000bp', () => {
    const cap = dilute([{ id: 'founder', name: '대표', bp: 10000 }], '투자사', 5000, 15000)
    expect(cap.map(h => h.bp)).toEqual([7500, 2500])
  })
  it('기존 지분은 비율대로 줄고 나머지 1bp까지 정확히 나눈다', () => {
    const cap = dilute([{ id: 'founder', name: '대표', bp: 8333 }, { id: 'team', name: '팀', bp: 1667 }], '투자사', 3333, 17777)
    expect(cap.reduce((a, h) => a + h.bp, 0)).toBe(10000)
    expect(cap[0].bp / cap[1].bp).toBeCloseTo(8333 / 1667, 1)
  })
  it('수락해도 실제 납입 전에는 현금이 늘지 않는다', () => {
    let seen = 0
    for (let i = 0; i < 60 && seen < 3; i++) {
      const { states } = playBot('vc', 700 + i)
      for (let k = 1; k < states.length; k++) {
        const y = states[k].log.filter(l => l.kind === 'termYes' && l.month === states[k].turn)[0]
        if (!y) continue
        seen++
        const inv = (s: (typeof states)[number]) => s.ledger.filter(r => r.category === 'invest').reduce((a, r) => a + r.in, 0)
        expect(inv(states[k])).toBe(inv(states[k - 1]))
        if (states[k + 1]) expect(inv(states[k + 1]) - inv(states[k])).toBe(Number(y.p.amount))
      }
    }
    expect(seen).toBeGreaterThan(0)
  })
})

describe('기업가치', () => {
  it('계약이 없으면 산정 불가', () => {
    const v = valuation(startGame(cfg(), setupOf()).state)
    expect(v.na).toBe(true)
    expect(v.evHigh).toBe(0)
  })
  it('범위의 순서가 맞고 주주 가치는 0 아래로 내려가지 않는다', () => {
    for (let i = 0; i < 40; i++) for (const s of playBot('growth', 800 + i).states) {
      const v = valuation(s)
      if (v.na) continue
      expect(v.evLow).toBeLessThanOrEqual(v.evHigh)
      expect(v.equityLow).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('M. 가치와 현금은 따로 움직인다', () => {
  it('높은 추정가치인데 지급불능이 된 판과, 가치는 낮아도 버틴 판이 모두 있다', () => {
    let richDead = 0, poorAlive = 0
    for (let i = 0; i < 160; i++) {
      const { end } = playBot(i % 2 ? 'vc' : 'service', 1200 + i)
      const v = Math.max(...end.months.map(m => m.evHigh ?? 0))
      if (end.outcome!.ending === 'insolvent' && v >= 25000) richDead++
      if (end.turn === 60 && end.outcome!.ending !== 'insolvent' && end.funding.raised === 0 && (end.outcome!.valuation.evLow || 0) < 60000) poorAlive++
    }
    expect(richDead).toBeGreaterThan(0)
    expect(poorAlive).toBeGreaterThan(0)
  })
})

describe('회사를 넘기는 달', () => {
  it('못 준 돈은 인수 회사가 이어받아 갚고, 그만큼 대금에서 뺀다', () => {
    let seen = 0
    for (let i = 0; i < 200 && seen < 4; i++) for (const s of playBot('expert', i).states) {
      const broke = { ...s, cash: 30, restricted: 0, schedule: [] }, find = (x: typeof s) => (x.phase === 'running' ? eventsFor(x).find(q => q.id === 'E36') : undefined), e = find(broke), full = find(s)
      if (!e || !full) continue
      const a = tick(broke, { month: s.turn + 1, events: { E36: 'accept' } }), paid = a.ledger.filter(r => r.id.startsWith('sale:') && r.out > 0).reduce((q, r) => q + r.out, 0)
      if (!paid) continue // 그달 들어온 돈으로 모두 줄 수 있던 판
      seen++
      expect(a.outcome!.ending).toBe('acquired')
      expect(a.payables).toEqual([])
      expect(a.outcome!.payable).toBe(0)
      expect(a.outcome!.exitPrice).toBe(e.price! - paid)
      expect(a.ledger.find(r => r.id === `sale:${a.turn}`)!.in).toBe(paid)
      expect(a.log.some(l => l.kind === 'crisis' && l.month === a.turn)).toBe(false)
      // 돈이 넉넉하면 대금을 깎지 않는다
      const b = tick(s, { month: s.turn + 1, events: { E36: 'accept' } })
      if (!b.ledger.some(r => r.id.startsWith('sale:'))) expect(b.outcome!.exitPrice).toBe(full.price)
      break
    }
    expect(seen).toBeGreaterThan(1)
  })
})
