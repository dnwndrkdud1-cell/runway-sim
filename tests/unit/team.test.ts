import { describe, expect, it } from 'vitest'
import { effortOf, releaseCheck, rampOf, startGame, suggestAlloc, teamMetrics, tick, validAlloc, allocSum, SKILLS, type SkillVec } from '../../src/engine'
import { alloc, cfg, hire, setupOf } from './helpers'

const vec = (v: number, x: Partial<SkillVec> = {}): SkillVec => ({ ...(Object.fromEntries(SKILLS.map(k => [k, v])) as SkillVec), ...x })
const team = (hires: string[], a: Record<string, ReturnType<typeof alloc>>) => startGame(cfg('TEAM-0001', { tutorial: true }), setupOf({ hires: hire(...hires), alloc: a })).state

describe('F. 역할 배분 검사', () => {
  it('합계 110%, 음수, NaN, 소수, 빠진 역할을 거절한다', () => {
    expect(validAlloc(alloc(60, 50))).toBe(false)
    expect(validAlloc(alloc(-10, 50))).toBe(false)
    expect(validAlloc({ ...alloc(), build: NaN })).toBe(false)
    expect(validAlloc({ ...alloc(), build: Infinity })).toBe(false)
    expect(validAlloc({ ...alloc(), build: 33.3 })).toBe(false)
    expect(validAlloc({ build: 10 })).toBe(false)
    expect(validAlloc('{"build":100}')).toBe(false)
    expect(validAlloc(alloc(50, 50))).toBe(true)
  })
  it('잘못된 배분은 무시하고 이전 배분을 지키며 이유를 남긴다', () => {
    const s = team(['T-A@1'], { founder: alloc(0, 60, 40), 'T-A@1': alloc(100) })
    const n = tick(s, { month: 1, alloc: { 'T-A@1': alloc(80, 40) }, flex: false })
    expect(n.staff[0].alloc).toEqual(alloc(100))
    expect(n.fallbacks[0].why).toContain('100%')
  })
  it('추천 배분은 항상 100% 이하', () => {
    const r = suggestAlloc({ sector: 'gov' }, [{ id: 'a', founder: true, skills: vec(50) }, { id: 'b', founder: false, skills: vec(40, { SEC: 90 }) }])
    for (const k in r) expect(allocSum(r[k])).toBeLessThanOrEqual(100)
    expect(r.b.secure).toBeGreaterThan(30)
  })
})

describe('노력과 처리량', () => {
  it('겸직해도 한 사람의 시간은 100%를 넘지 않고, 역할이 셋을 넘으면 전환 비용이 든다', () => {
    const s = team(['T-A@1'], { founder: alloc(0, 100), 'T-A@1': alloc(100) })
    const p = { ...s.staff[0], setup: 0 }
    const one = effortOf(p, 'normal').total, five = effortOf({ ...p, alloc: alloc(20, 20, 20, 20, 20) }, 'normal').total
    expect(five).toBeLessThan(one)
    expect(five / one).toBeCloseTo(0.88, 2)
  })
  it('같은 일을 두 명이 나누면 한 명보다 처리량이 는다', () => {
    const a = team(['T-A@1'], { founder: alloc(0, 100), 'T-A@1': alloc(100) }), b = team(['T-A@1', 'T-G@1'], { founder: alloc(0, 100), 'T-A@1': alloc(100), 'T-G@1': alloc(100) })
    for (const p of [...a.staff, ...b.staff]) { p.tenure = 4; p.setup = 0 }
    expect(teamMetrics(b).power.build).toBeGreaterThan(teamMetrics(a).power.build * 1.5)
  })
  it('새로 온 사람은 세 달에 걸쳐 제 속도를 찾는다', () => {
    const s = team(['T-C@1', 'T-J@1'], {})
    expect([0, 1, 2, 3].map(t => rampOf({ ...s.staff[0], tenure: t }, 0))).toEqual([0.55, 0.8, 1, 1])
    expect([0, 1, 2].map(t => rampOf({ ...s.staff[1], tenure: t }, 0))).toEqual([0.45, 0.75, 1])
  })
})

describe('H. 과로·휴식·문서화', () => {
  const run = (mode: 'crunch' | 'rest' | 'normal', n = 10) => {
    let s = startGame(cfg('REST-0001', { tutorial: true, capital: 100000 }), setupOf({ hires: hire('T-A@1', 'T-C@1'), alloc: { founder: alloc(0, 40, 40, 0, 10, 10), 'T-A@1': alloc(100), 'T-C@1': alloc(0, 60, 30, 0, 10) } })).state
    for (let t = 1; t <= n; t++) s = tick(s, { month: t, workMode: mode })
    return s
  }
  it('집중 근무를 계속하면 피로가 쌓이고, 경고 뒤에야 떠난다', () => {
    const c = run('crunch', 14), r = run('rest', 14)
    const f = (s: typeof c) => Math.max(...[s.founder, ...s.staff].map(p => p.fatigue))
    expect(f(c)).toBeGreaterThan(f(r) + 40)
    const quit = c.log.filter(l => l.kind === 'quit')
    for (const q of quit) expect(c.log.some(l => l.kind === 'quitWarn' && l.p.who === q.p.who && l.month < q.month)).toBe(true)
    expect(quit.length + c.log.filter(l => l.kind === 'quitWarn').length).toBeGreaterThan(0)
  })
  it('첫 달 집중 근무는 노력을 늘리지만 15%를 넘지 않는다', () => {
    const s = run('normal', 3), p = s.staff[0]
    expect(effortOf(p, 'crunch').total / effortOf(p, 'normal').total).toBeLessThanOrEqual(1.151)
  })
})

describe('G. 기능 100%와 출시 준비는 다르다', () => {
  const base = () => startGame(cfg('RELE-0001'), setupOf({ sector: 'gov', context: 2 })).state
  it('시험이 부족하면 출시가 보류된다', () => {
    const s = base()
    s.product.progress = 99; s.product.reliability = 20; s.evidence = 80; s.product.secure = 80
    expect(releaseCheck(s).ready).toBe(false)
    const n = tick(s, { month: 1, release: 'launch' })
    expect(n.product.released).toBe(false)
    expect(n.fallbacks.some(f => f.what === '출시' && f.why.includes('신뢰도'))).toBe(true)
  })
  it('보안 기준에 못 미치면 제한 공개도 할 수 없다', () => {
    const s = base()
    s.product.progress = 99; s.product.reliability = 90; s.evidence = 80; s.product.secure = 20
    const c = releaseCheck(s)
    expect([c.ready, c.beta]).toEqual([false, false])
    expect(tick(s, { month: 1, release: 'beta' }).product.released).toBe(false)
  })
})
