import { describe, expect, it } from 'vitest'
import { BOTTLENECK_META, COEF, SYNERGY_RULES, bonusOf, bottlenecks, ruleViews, startGame, teamMetrics, tick } from '../../src/engine'
import { alloc, cfg, hire, setupOf } from './helpers'

const st = (hires: string[], a: Record<string, ReturnType<typeof alloc>>, x = {}) => startGame(cfg('SYNG-0001', { tutorial: true, capital: 30000 }), setupOf({ hires: hire(...hires), alloc: a, ...x })).state

describe('조합식 18종', () => {
  it('18종이고 이름·효과·조건이 모두 있다', () => {
    expect(SYNERGY_RULES).toHaveLength(18)
    expect(new Set(SYNERGY_RULES.map(r => r.name)).size).toBe(18)
    for (const v of ruleViews(st([], {}), teamMetrics(st([], {})))) { expect(v.conds.length).toBeGreaterThanOrEqual(2); expect(v.effect.length).toBeGreaterThan(4) }
  })
  it('같은 사람이라도 역할 배분이 다르면 조합이 성립하지 않는다', () => {
    const on = (a: Record<string, ReturnType<typeof alloc>>) => { let s = st(['T-C@1', 'T-H@1'], a); s = tick(s, { month: 1, flex: false }); s = tick(s, { month: 2 }); return ruleViews(s, teamMetrics(s)).find(v => v.id === 'S07')!.state }
    expect(on({ founder: alloc(100), 'T-C@1': alloc(0, 80, 20), 'T-H@1': alloc(0, 0, 40, 0, 0, 60) })).toBe('on')
    expect(on({ founder: alloc(100), 'T-C@1': alloc(0, 0, 100), 'T-H@1': alloc(0, 0, 100) })).not.toBe('on')
  })
  it('실적이 필요한 조합은 시작할 때 "준비됨"으로 남는다', () => {
    const s = st(['T-A@1', 'T-I@1'], { founder: alloc(0, 60, 40), 'T-A@1': alloc(100), 'T-I@1': alloc(0, 0, 40, 60) })
    s.staff.forEach(p => { p.tenure = 4; p.setup = 0 })
    expect(ruleViews(s, teamMetrics(s)).find(v => v.id === 'S01')!.state).toBe('ready')
    s.paidWins = 1
    expect(ruleViews(s, teamMetrics(s)).find(v => v.id === 'S01')!.state).toBe('on')
  })
  it('겹쳐도 비용 절감은 상한을 넘지 않는다', () => {
    const all = bonusOf(SYNERGY_RULES.map(r => r.id))
    expect(all.modelCostMult).toBeGreaterThanOrEqual(1 - COEF.synergyCap)
    expect(all.buildNeedMult).toBeGreaterThanOrEqual(1 - COEF.synergyCap)
    expect(all.reuseAdd).toBeLessThanOrEqual(0.4)
  })
})

describe('병목 10종', () => {
  it('10종이고 모두 풀이가 있다', () => {
    expect(Object.keys(BOTTLENECK_META)).toHaveLength(10)
    for (const b of Object.values(BOTTLENECK_META)) expect(b.fix.length).toBeGreaterThan(8)
  })
  it('개발만 하면 "고객 없는 공장", 재무를 비우면 "장부 없는 통장"', () => {
    const s = st(['T-A@1', 'T-B@1'], { founder: alloc(80, 10, 10), 'T-A@1': alloc(100), 'T-B@1': alloc(100) })
    s.staff.forEach(p => { p.tenure = 4; p.setup = 0 })
    const ids = bottlenecks(s, teamMetrics(s), 1800).map(b => b.id)
    expect(ids).toContain('B01')
    expect(ids).toContain('B07')
  })
  it('같은 직무 셋이어도 병목이 없으면 벌점이 없다', () => {
    const s = st(['T-A@1', 'T-G@1', 'T-J@1'], { founder: alloc(0, 60, 0, 0, 0, 40), 'T-A@1': alloc(70, 0, 0, 30), 'T-G@1': alloc(50, 30, 20), 'T-J@1': alloc(40, 0, 30, 0, 30) })
    s.staff.forEach(p => { p.tenure = 4; p.setup = 0 })
    expect(bottlenecks(s, teamMetrics(s), 1800).map(b => b.id)).not.toContain('B01')
  })
})
