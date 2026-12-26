import { describe, expect, it } from 'vitest'
import { SCENARIO_VERSION, STORM, dailyOf, startGame, tick, type GameState } from '../../src/engine'
import { autoPlan } from '../../src/engine/auto'
import { policySetup } from '../../src/engine/policies'
import { Vault, type Kv } from '../../src/state/storage'
import { BULBS, FIRES, LEAST, aimsOf, beatPoint, findPoint, firePoint, scored, slipsOf, sparksOf } from '../../src/ui/contest'
import { back, dailyText, dayKey, dayName, markOf, readDaily, recordDaily, streakOf } from '../../src/ui/daily'

const seeds = Array.from({ length: 300 }, (_, i) => `CONT-${1000 + i}`)

describe('한 판 승부의 셈', () => {
  it('박수: 과녁은 전구 줄 안에 있고, 네 번 모두 딱 맞히면 100점이다', () => {
    for (const s of seeds) for (const a of aimsOf(s)) { expect(a).toBeGreaterThanOrEqual(4); expect(a).toBeLessThan(BULBS - 3) }
    expect([0, 1, 2, 3].reduce((n, r) => n + beatPoint(0, r), 0)).toBe(100)
    for (const r of [0, 1, 2, 3]) { expect(beatPoint(9, r)).toBe(0); expect(beatPoint(1, r)).toBeGreaterThanOrEqual(beatPoint(2, r)) }
  })
  it('지고 있어도 나가는 편이 이로운 일은 없다: 끝까지 하면 바닥 아래로 내려가지 않고, 나가면 바닥이며, 바닥은 맡긴 점수보다 낮다', () => {
    for (let v = 0; v <= 100; v++) expect(scored(v)).toBeGreaterThanOrEqual(LEAST)
    expect([scored(0), scored(LEAST + 1), scored(100), scored(130)]).toEqual([LEAST, LEAST + 1, 100, 100])
    expect(LEAST).toBeLessThan(Math.min(STORM.duel.auto, STORM.stand.auto))
  })
  it('불: 열여섯 곳에 불이 붙고 고양이는 넷이며, 뒤로 갈수록 몰려 붙고, 타고 있는 자리에 또 붙지 않는다', () => {
    for (const s of seeds) {
      const l = sparksOf(s)
      expect(l.filter(x => !x.cat)).toHaveLength(FIRES)
      expect(l.filter(x => x.cat)).toHaveLength(4)
      const near = (from: number, to: number) => l.filter(x => x.at >= from && x.at < to).length, half = l[l.length - 1].at / 2
      expect(near(half, 1e6)).toBeGreaterThan(near(0, half))
      l.forEach((a, i) => { expect(a.slot).toBeGreaterThanOrEqual(0); expect(a.slot).toBeLessThan(9); for (const b of l.slice(i + 1)) if (b.at < a.at + a.life) expect(b.slot).not.toBe(a.slot) })
    }
    expect(firePoint(FIRES, 0)).toBe(100)
    expect(FIRES).toBe(16)
    expect(firePoint(0, 3)).toBe(0)
    expect(firePoint(FIRES, 2)).toBe(84)
  })
  it('서류: 여섯 장 가운데 꼭 한 장만 다르고, 다른 곳은 숫자 한 칸이다', () => {
    for (const s of seeds) for (const round of [0, 1, 2]) {
      const { list, bad } = slipsOf(s, round), text = list.map(x => JSON.stringify(x.rows)), norm = text[(bad + 1) % 6]
      expect(list).toHaveLength(6)
      text.forEach((t, i) => expect(t === norm).toBe(i !== bad))
      const diff = list[bad].rows.filter((r, i) => r[1] !== list[(bad + 1) % 6].rows[i][1])
      expect(diff).toHaveLength(1)
      expect(diff[0][1]).toHaveLength(list[(bad + 1) % 6].rows.find(r => r[0] === diff[0][0])![1].length)
    }
    expect([0, 1, 2].reduce((n, r) => n + findPoint(r, 0.1, 0), 0)).toBe(100)
    expect(findPoint(0, 1, 0)).toBeGreaterThan(0)
    expect(findPoint(0, 1, 5)).toBe(0)
  })
  it('같은 시드면 언제 열어도 같은 문제다', () => { expect(slipsOf('SAME-1', 2)).toEqual(slipsOf('SAME-1', 2)); expect(sparksOf('SAME-1')).toEqual(sparksOf('SAME-1')) })
})

const mem = (): Kv => { const m = new Map<string, string>(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v) }, removeItem: k => { m.delete(k) } } }
function play(day: string): GameState {
  const d = dailyOf(day), setup = { ...policySetup('expert', d.config, d.sector), context: d.context }
  let s = startGame(d.config, setup).state
  while (s.phase !== 'ended') s = tick(s, autoPlan(s))
  return s
}
describe('오늘의 한 판', () => {
  it('같은 날짜면 누구에게나 같은 판이고, 열두 달을 넘지 않는다', () => {
    const a = dailyOf('2026-12-26')
    expect(a).toEqual(dailyOf('2026-12-26'))
    expect(a.config).toMatchObject({ scenarioVersion: SCENARIO_VERSION, months: 12, daily: '2026-12-26', difficulty: 'nightmare' })
    expect(play('2026-12-28').turn).toBeLessThanOrEqual(12)
  })
  it('첫 판은 그대로 남고 가장 잘한 판만 바뀐다. 모르는 글자는 읽지 않는다', () => {
    const v = new Vault(mem()), s = play('2026-12-28')
    recordDaily(v, s)
    const m = markOf(s)
    expect(readDaily(v)['2026-12-28']).toEqual({ n: 1, first: m, best: m })
    recordDaily(v, { ...s, outcome: { ...s.outcome!, score: s.outcome!.score + 50 } })
    const r = readDaily(v)['2026-12-28']
    expect(r.n).toBe(2)
    expect(r.first.score).toBe(m.score)
    expect(r.best.score).toBe(m.score + 50)
    v.write('daily', { x: 1, '2026-12-01': { first: 'no' } })
    expect(readDaily(v)).toEqual({})
  })
  it('이어 한 날을 센다. 오늘 아직 안 했으면 어제까지를 센다', () => {
    const m = { month: 12, score: 1, ok: true, grid: 'u' }, d = { n: 1, first: m, best: m }
    expect(streakOf({}, '2027-01-02')).toBe(0)
    expect(streakOf({ '2027-01-01': d, '2026-12-31': d, '2026-12-29': d }, '2027-01-02')).toBe(2)
    expect(streakOf({ '2027-01-02': d, '2027-01-01': d }, '2027-01-02')).toBe(2)
    expect(back('2027-01-01', 1)).toBe('2026-12-31')
    expect(dayKey(new Date(2026, 11, 26, 23, 59))).toBe('2026-12-26')
    expect(dayName('2026-12-26')).toBe('12월 26일(토)')
  })
  it('나눌 글에는 회사 이름도 사람 이름도 없고 칸이 열둘이다', () => {
    const s = play('2026-12-28'), t = dailyText('2026-12-28', markOf(s), { won: 1, all: 2 }, 'https://example.test/#daily')
    expect([...t.split('\n')[1].replace(/\uFE0F/g, '')]).toHaveLength(12)
    expect(t).not.toContain(s.companyName)
    for (const p of s.staff) expect(t).not.toContain(p.alias)
    expect(t).toContain('1승 1패')
  })
})
