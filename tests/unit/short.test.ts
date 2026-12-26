import { describe, expect, it } from 'vitest'
import { SCENARIO_VERSION, dailyOf, digest, lastOf, monthBrief, replay, seedFromNumber, startGame, stormsOf, tick, weekday, type MonthPlan } from '../../src/engine'
import { decodeSave, encodeSave, makeSave, validateRun } from '../../src/state/save'
import { cfg, ledgerProblems, playBot, setupOf, wild } from './helpers'

describe('열두 달짜리 판', () => {
  it('폭풍이 두 번 오고 12개월에 끝난다', () => {
    for (let i = 0; i < 25; i++) {
      const c = wild(seedFromNumber(i), { months: 12 }), l = stormsOf(c), { end, states } = playBot('expert', i, c)
      expect(l.map(s => s.start)).toEqual([4, 8])
      expect(l.every(s => s.after <= 11)).toBe(true)
      expect(end.turn).toBeLessThanOrEqual(12)
      expect(end.outcome!.score).toBeGreaterThanOrEqual(0); expect(end.outcome!.score).toBeLessThanOrEqual(1000)
      expect(end.outcome!.parts.every(p => p.value >= 0 && p.value <= p.max)).toBe(true)
      if (end.turn === 12 && !end.flags.insolvent) expect(end.outcome!.ending).toBe('oneYear')
      for (const s of states) expect(ledgerProblems(s)).toEqual([])
      expect(tick(end, { month: 13 })).toBe(end)
    }
  })
  it('끝까지 버틴 판의 생존 점수는 만점이다', () => {
    for (let i = 0; i < 40; i++) { const { end } = playBot('expert', i, wild(seedFromNumber(i), { months: 12 })); if (end.outcome!.ending === 'oneYear') { expect(end.outcome!.parts[0].value).toBe(250); return } }
    throw new Error('끝까지 버틴 판이 없습니다')
  })
  it('끝난 뒤의 달에는 아무 일도 예고하지 않는다', () => {
    const { states } = playBot('expert', 3, wild(seedFromNumber(3), { months: 12 }))
    const s = states.filter(x => x.phase !== 'ended').pop()!
    expect(lastOf(s.config)).toBe(12)
    if (s.turn === 11) expect(monthBrief(s).signal).toBeNull()
  })
})

describe('오늘의 한 판', () => {
  it('날짜가 같으면 누구에게나 같은 판이고, 날마다 다르다', () => {
    const a = dailyOf('2026-12-26'), b = dailyOf('2026-12-26'), c = dailyOf('2026-12-27')
    expect(a).toEqual(b)
    expect(a.config.seed).not.toBe(c.config.seed)
    expect(a.config.months).toBe(12)
    expect(a.config.daily).toBe('2026-12-26')
    expect(validateRun({ config: a.config, setup: setupOf({ sector: a.sector, context: a.context }), plans: [] }).config).toEqual(a.config)
  })
  it('토요일은 악몽, 수요일과 금요일은 하드코어다', () => {
    expect(dailyOf('2026-12-26').config.difficulty).toBe('nightmare') // 토
    expect(dailyOf('2026-12-30').config.difficulty).toBe('hard') // 수
    expect(dailyOf('2026-12-28').config.difficulty).toBe('normal') // 월
  })
  it('요일은 달력과 같다', () => {
    for (let i = 0; i < 1500; i++) { const d = new Date(Date.UTC(2026, 0, 1 + i)); expect(weekday(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())).toBe(d.getUTCDay()) }
  })
  it('한 해 동안 업종이 고르게 온다', () => {
    const n: Record<string, number> = {}
    for (let i = 0; i < 365; i++) { const d = new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10); n[dailyOf(d).sector] = (n[dailyOf(d).sector] ?? 0) + 1 }
    expect(Object.keys(n)).toHaveLength(5)
    expect(Math.min(...Object.values(n))).toBeGreaterThan(45)
  })
})

describe('2.0의 저장', () => {
  it('비법, 점수, 부른 값, 기세, 마지막 승부가 그대로 되살아난다', () => {
    const seen = new Set<keyof MonthPlan>()
    for (let i = 0; i < 24; i++) {
      const { run, end } = playBot(i % 2 ? 'random' : 'expert', i, wild(seedFromNumber(i), i % 3 ? {} : { months: 12, daily: '2026-12-26' })), back = decodeSave(encodeSave(makeSave(run, end, 'test', '')))
      if (!back.ok) throw new Error(back.why)
      expect(back.changed).toBe(false)
      expect([back.save.run.config, back.save.run.plans]).toEqual(JSON.parse(JSON.stringify([run.config, run.plans])))
      expect(digest(back.state)).toBe(digest(end))
      for (const p of run.plans) for (const k of ['relic', 'play', 'haggle', 'ult', 'stand'] as const) if (p[k] !== undefined) seen.add(k)
    }
    expect([...seen].sort()).toEqual(['haggle', 'play', 'relic', 'stand', 'ult'])
  })
  it('엉뚱한 값은 받지 않는다', () => {
    const base = (plan: object, config: object = {}) => ({ config: { ...wild(), ...config }, setup: setupOf(), plans: [{ month: 1, ...plan }] })
    expect(() => validateRun(base({}))).not.toThrow()
    for (const bad of [{ relic: 'K99' }, { play: { D1: 101 } }, { play: { D9: 10 } }, { play: { D1: 1.5 } }, { haggle: { 'C1-0': 6 } }, { haggle: { '<b>': 1 } }, { ult: 'win' }, { stand: { how: 'pay' } }, { stand: { how: 'beat', score: -1 } }, { stand: 3 }]) expect(() => validateRun(base(bad)), JSON.stringify(bad)).toThrow()
    expect(() => validateRun(base({}, { difficulty: 'nightmare' }))).not.toThrow()
    expect(() => validateRun({ ...base({}), config: { ...cfg(), difficulty: 'nightmare' } })).toThrow() // 옛 시나리오에는 악몽이 없다
    expect(validateRun(base({}, { months: 7 })).config.months).toBeUndefined()
    expect(validateRun(base({}, { months: 12, daily: 'x' })).config).toEqual({ ...wild(), months: 12 })
    expect(() => validateRun({ ...base({}, { months: 12 }), plans: Array.from({ length: 13 }, (_, i) => ({ month: i + 1 })) })).toThrow()
  })
  it('1.6에서 저장한 판은 1.6의 규칙으로 이어진다', () => {
    const { run, end } = playBot('balanced', 5, cfg(seedFromNumber(5))), back = decodeSave(encodeSave({ ...makeSave(run, end, 'old', ''), engine: '1.6.0' }))
    if (!back.ok) throw new Error(back.why)
    expect(back.save.run.config.scenarioVersion).toBe('season1-v1.3')
    expect(back.changed).toBe(false)
    expect(back.state.rival).toBeNull()
  })
  it('새 판은 새 시나리오로 시작한다', () => {
    expect(SCENARIO_VERSION).toBe('season1-v2.0')
    const { state } = startGame(wild(), setupOf())
    expect(state.rival).not.toBeNull()
    expect(replay({ config: wild(), setup: setupOf(), plans: [] }).rival).toEqual(state.rival)
  })
})
