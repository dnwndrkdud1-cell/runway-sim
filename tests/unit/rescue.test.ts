import { describe, expect, it } from 'vitest'
import { ROPE, STORM, eventsFor, fixedCosts, monthBrief, payableOf, previewMonth, relicOf, replay, ropeDef, ropesLeft, seatMore, seedFromNumber, standLine, standMoney, standsLeft, stormTally, tick, type GameState, type MonthPlan } from '../../src/engine'
import { policyMonth } from '../../src/engine/policies'
import { derive } from '../../src/ui/derive'
import { cfg, ledgerProblems, playBot, until, wild } from './helpers'

const rope = (s: GameState) => monthBrief(s).events.find(e => e.def.rope)
const next = (s: GameState, x: Partial<MonthPlan> = {}): GameState => tick(s, { ...policyMonth('balanced', s), ...x, month: s.turn + 1 })

describe('동아줄', () => {
  it('이번 달 돈이 모자라거나 지급이 밀렸을 때만 내려오고, 적힌 돈이 그대로 들어온다', () => {
    const s = until('balanced', x => !!rope(x)), e = rope(s)!, f = fixedCosts(s, s.turn + 1).total
    const due = s.schedule.reduce((a, x) => a + (x.month <= s.turn + 1 && x.timing === 'start' && x.kind !== 'grant' ? x.amount : 0), 0)
    expect(s.payables.length > 0 || s.cash - s.restricted + due < f).toBe(true)
    for (const c of e.def.choices) {
      const gain = c.effects.find(x => x.k === 'gain'), n = next(s, { events: { ...policyMonth('balanced', s).events, L0: c.id } }), row = n.ledger.filter(r => r.month === n.turn && r.category === 'rescue')
      expect(row.reduce((a, r) => a + r.in, 0)).toBe(gain?.k === 'gain' ? gain.v : 0)
      expect(n.flags.ropes ?? 0).toBe((s.flags.ropes ?? 0) + (c.id === 'no' ? 0 : 1))
      expect(ledgerProblems(n)).toEqual([])
    }
  })
  it('구한 돈은 영업으로 번 돈이 아니라 조달로 센다', () => {
    const s = until('balanced', x => !!rope(x)), a = next(s, { events: { L0: 'rival' } }), b = next(s, { events: { L0: 'no' } })
    const got = a.ledger.filter(r => r.month === a.turn && r.category === 'rescue').reduce((v, r) => v + r.in, 0)
    expect(got).toBeGreaterThan(0)
    expect(a.months[a.turn - 1].finNet - b.months[b.turn - 1].finNet).toBeGreaterThanOrEqual(got)
    expect(a.months[a.turn - 1].opIn).toBe(b.months[b.turn - 1].opIn)
  })
  it('한 번 오면 열 달 동안 다시 오지 않고, 난이도마다 정해진 수만 잡을 수 있다', () => {
    for (const difficulty of ['story', 'normal', 'hard', 'nightmare'] as const) for (let i = 0; i < 20; i++) {
      const { states, end } = playBot('random', i, wild(seedFromNumber(i), { difficulty })), at = states.filter(s => s.phase !== 'ended' && rope(s)).map(s => s.turn + 1)
      at.forEach((t, k) => { if (k) expect(t - at[k - 1]).toBeGreaterThanOrEqual(STORM.life.gap) })
      expect(stormTally(end).ropes).toBeLessThanOrEqual(STORM.life.max[difficulty] + 1) // 돈 한 벌을 모으면 한 번 더
      if (end.phase !== 'ended') expect(ropesLeft(end)).toBeGreaterThanOrEqual(0)
    }
  })
  it('급여를 미루거나 깎는 줄은 없다', () => {
    expect(ROPE.choices.map(c => `${c.label} ${c.trade}`).join(' ')).not.toMatch(/급여|월급|임금/)
  })
})

describe('마지막 승부', () => {
  const brink = (x: Partial<Parameters<typeof wild>[1]> = {}) => until('random', s => s.flags.stand === s.turn + 1, x)
  it('문을 닫을 달에 한 번 멈추고, 다음 달에 승부가 온다', () => {
    const s = brink(), b = monthBrief(s).stand!
    expect(s.phase).toBe('crisis')
    expect(s.flags.insolvent).toBeUndefined()
    expect(b.owed).toBe(payableOf(s))
    expect(b.need).toBe(b.owed + fixedCosts(s, s.turn + 1).total)
    expect(b.ways).toHaveLength(3)
  })
  it('점수만큼 돈이 들어온다. 맡기면 정해진 점수로 친다', () => {
    const s = brink(), b = monthBrief(s).stand!
    const got = (n: GameState) => n.ledger.filter(r => r.month === n.turn && r.id === `stand:${n.turn}`).reduce((a, r) => a + r.in, 0)
    const low = tick(s, { month: s.turn + 1, stand: { how: 'find', score: 0 } }), high = tick(s, { month: s.turn + 1, stand: { how: 'find', score: 100 } }), left = tick(s, { month: s.turn + 1, stand: { how: 'find' } })
    expect(got(low)).toBe(standMoney(b, 'find', 0).money)
    expect(got(high)).toBe(standMoney(b, 'find', 100).money)
    expect(got(left)).toBe(standMoney(b, 'find', STORM.stand.auto).money)
    expect(got(low)).toBeLessThan(got(left)); expect(got(left)).toBeLessThan(got(high))
    expect(got(high)).toBeGreaterThan(b.need)
    for (const n of [low, high, left]) expect(ledgerProblems(n)).toEqual([])
  })
  it('살아나는 점수를 넘기면 그달에는 문을 닫지 않고, 모자라면 하나라도 못 갚은 순간 끝난다', () => {
    let won = 0, lost = 0, slim = 0
    for (let i = 0; i < 60; i++) {
      const { states } = playBot(i % 3 ? 'random' : 'balanced', i, wild(seedFromNumber(i))), s = states.find(x => x.phase !== 'ended' && x.flags.stand === x.turn + 1)
      if (!s) continue
      const b = monthBrief(s).stand!, hand = b.line - b.ways.find(w => w.def.id === 'find')!.bonus
      const by = (score: number) => tick(s, { ...policyMonth('balanced', s), month: s.turn + 1, stand: { how: 'find', score } })
      if (hand <= 100) {
        const r = standMoney(b, 'find', hand), n = by(hand)
        expect(r.won).toBe(true)
        expect(r.money).toBeGreaterThanOrEqual(b.need)
        expect(n.phase).not.toBe('ended')
        expect(n.payables.every(p => p.since === n.turn)).toBe(true)
        won++
      }
      const r = standMoney(b, 'find', hand - 1), n = by(Math.max(0, hand - 1))
      expect(r.won).toBe(false)
      expect(r.money).toBeLessThan(b.need * STORM.stand.short + 10)
      if (n.phase === 'ended') { expect(n.outcome!.ending).toBe('insolvent'); lost++ } else if (n.payables.length) expect(n.flags.stand).toBe(n.turn + 1) // 비법으로 한 번 더
      else slim++
    }
    expect(won).toBeGreaterThan(20)
    expect(lost).toBeGreaterThan(5)
    expect(slim).toBeGreaterThan(0) // 들어올 돈이 넉넉하면 져도 아슬아슬하게 넘긴다
  })
  it('몸집이 클수록 살아나는 점수가 높고 동아줄이 건지는 몫이 작다', () => {
    for (const d of ['story', 'normal', 'hard', 'nightmare'] as const) {
      expect(standLine(STORM.stand.light, d)).toBe(STORM.stand.line[d])
      expect(standLine(STORM.stand.light + 300, d)).toBeGreaterThan(standLine(STORM.stand.light, d))
      expect(standLine(99999, d)).toBe(STORM.stand.top)
    }
    const s = until('balanced', x => !!rope(x)), got = (burn: number) => ropeDef(s, burn, s.turn + 1).choices.map(c => c.effects.reduce((a, e) => a + (e.k === 'gain' ? e.v : 0), 0))
    const small = got(1000), edge = got(STORM.life.light), big = got(STORM.life.light * 2)
    small.forEach((v, i) => { if (!v) return; expect(edge[i] / STORM.life.light).toBeCloseTo(v / 1000, 1); expect(big[i]).toBeLessThan(edge[i] * (1 + STORM.life.rest) + 10); expect(big[i]).toBeGreaterThan(edge[i]) })
  })
  it('이기면 돌아오고, 다 쓴 뒤에 다시 밀리면 더는 없다', () => {
    const s = brink(), win = tick(s, { month: s.turn + 1, stand: { how: 'beat', score: 100 } })
    expect(win.phase).not.toBe('ended')
    expect(win.payables.every(p => p.since === win.turn)).toBe(true)
    expect(standsLeft(win)).toBe(0)
    let x = win
    while (x.phase !== 'ended') x = tick(x, policyMonth('random', x))
    expect(x.log.filter(l => l.kind === 'standCall').length).toBe(1)
  })
  it('악몽에서는 비법이 있어야 한다', () => {
    for (let i = 0; i < 25; i++) {
      const { end } = playBot('random', i, wild(seedFromNumber(i), { difficulty: 'nightmare' })), kept = end.relics.some(r => relicOf(r.id)!.hook?.stand)
      if (!kept) expect(end.log.some(l => l.kind === 'standCall')).toBe(false)
    }
  })
  it('월말 예상에도 승부로 구할 돈이 들어 있다', () => {
    const s = brink(), p = previewMonth(s, { stand: { how: 'beat', score: 80 } }), b = monthBrief(s).stand!
    expect(p.ins.find(x => x.key === 'rescue')?.amount).toBe(standMoney(b, 'beat', 80).money)
  })
  it('아직 겨루지 않은 승부의 돈은 월말 예상에 넣지 않고, 답하지 않은 서류로 센다', () => {
    const s = brink(), wait = derive(s, null).next, auto = derive(s, { month: s.turn + 1, stand: { how: 'fire' } }).next
    expect(wait.ins.find(x => x.key === 'rescue')).toBeUndefined()
    expect(auto.ins.find(x => x.key === 'rescue')?.amount).toBeGreaterThan(0)
    expect(wait.asks).toBe(auto.asks + 1)
    expect(wait.end).toBeLessThan(auto.end)
  })
  it('1.6의 판에는 동아줄도 마지막 승부도 없다', () => {
    for (let i = 0; i < 20; i++) {
      const { states, end } = playBot('random', i, cfg(seedFromNumber(i)))
      expect(states.some(s => s.phase !== 'ended' && eventsFor(s).some(e => e.def.rope))).toBe(false)
      expect(end.log.some(l => l.kind === 'standCall' || l.kind === 'rope')).toBe(false)
    }
  })
})

it('난이도마다 봇 여러 판의 장부가 맞고, 기록을 다시 계산하면 같은 판이 나온다', () => {
  for (const difficulty of ['story', 'normal', 'hard', 'nightmare'] as const) for (const id of ['random', 'balanced', 'expert'] as const) for (let i = 0; i < 6; i++) {
    const { run, end, states } = playBot(id, i * 7 + 3, wild(seedFromNumber(i * 7 + 3), { difficulty }))
    for (const s of states) expect(ledgerProblems(s)).toEqual([])
    const again = replay(run)
    expect([again.turn, again.cash, again.outcome?.score, again.log.length, again.heat, again.rival?.sum]).toEqual([end.turn, end.cash, end.outcome?.score, end.log.length, end.heat, end.rival?.sum])
  }
})

describe('사무실', () => {
  it('대표까지 다섯째 사람부터 넓은 사무실 값이 붙고, 화면이 미리 적는 값과 같다', () => {
    const s = until('growth', x => x.staff.length >= 4), n = s.staff.length, less = { ...s, staff: s.staff.slice(0, 3) }
    expect(fixedCosts(s).rent - fixedCosts(less).rent).toBe(seatMore(less, n - 3))
    expect(seatMore(less, 1)).toBe(STORM.seat)
    expect(seatMore({ ...s, staff: s.staff.slice(0, 1) }, 2)).toBe(0)
  })
  it('1.6에서 시작한 판의 사무실 값은 그대로다', () => {
    const { states } = playBot('growth', 3, cfg(seedFromNumber(3))), s = states.find(x => x.staff.length >= 4)!
    expect(seatMore({ ...s, staff: s.staff.slice(0, 3) }, 1)).toBe(20)
  })
})
