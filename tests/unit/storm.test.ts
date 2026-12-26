import { describe, expect, it } from 'vitest'
import { DUELS, EVENTS, FLASH, STORM, TWISTS, effectTags, eventOf, eventsFor, isBad, marketPath, modAdd, modMul, monthBrief, scheduleOf, seedFromNumber, startGame, stormCards, stormForce, stormsOf, tick, twistDef, type DifficultyId, type GameState } from '../../src/engine'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { cfg, playBot, setupOf, until, wild } from './helpers'

const LEVELS: DifficultyId[] = ['story', 'normal', 'hard', 'nightmare']
const seeds = Array.from({ length: 60 }, (_, i) => seedFromNumber(i))

describe('폭풍의 일정', () => {
  it('해마다 한 번, 첫 해는 8~9월, 그 뒤로는 3·4·8월에 시작한다', () => {
    for (const difficulty of LEVELS) for (const seed of seeds) {
      const l = stormsOf(wild(seed, { difficulty }))
      expect(l).toHaveLength(5)
      expect([l[0].start, l[0].end]).toEqual([8, 9])
      l.forEach((s, y) => {
        expect(Math.floor((s.start - 1) / 12)).toBe(y)
        if (y) { expect([3, 4, 8]).toContain(s.start - y * 12); expect(s.end - s.start + 1).toBe(STORM.months[difficulty]) }
        // 전야, 폭풍, 비법을 고르는 달이 모두 그해 안에 있고 1월의 파도와 겹치지 않는다
        expect([s.eve, s.after]).toEqual([s.start - 1, s.end + 1])
        expect(s.after).toBeLessThanOrEqual(y * 12 + 11)
        expect(s.eve).toBeGreaterThan(y * 12 + 1)
        // 모임과 그다음 달의 명함은 폭풍과 겹치지 않는다
        for (const t of [s.meet, s.meet + 1]) expect(t < s.start || t > s.end).toBe(true)
      })
    }
  })
  it('한 판에서 같은 변수가 두 번 오지 않고, 시드마다 다르게 온다', () => {
    const seen = new Set<string>(), starts = new Set<number>()
    for (const seed of seeds) { const l = stormsOf(wild(seed)); expect(new Set(l.map(s => s.twist)).size).toBe(5); expect(new Set(l.map(s => s.duel)).size).toBe(5); l.forEach(s => { seen.add(s.twist); starts.add((s.start - 1) % 12) }) }
    expect(seen.size).toBe(TWISTS.length)
    expect(starts.size).toBe(3)
  })
  it('폭풍 달마다 악재와 기회가 함께 오고, 마지막 달에는 맞대결이 온다', () => {
    for (const difficulty of LEVELS) for (const seed of seeds) {
      const c = wild(seed, { difficulty }), cards = stormCards(c)
      for (const s of stormsOf(c)) for (let t = s.start; t <= s.end; t++) {
        const x = cards.get(t)!, last = t === s.end
        expect(x.blows).toHaveLength(STORM.blows[difficulty][last ? 2 : t - s.start])
        expect(new Set(x.blows).size).toBe(x.blows.length)
        expect(x.blows.every(id => eventOf(id).flash === 'blow')).toBe(true)
        expect(!!x.duel).toBe(last)
        if (last) expect(DUELS.some(d => d.id === x.duel)).toBe(true)
        else expect(eventOf(x.chance!).flash).toBe('chance')
      }
    }
  })
  it('같은 악재는 열네 달 안에 다시 오지 않는다', () => {
    for (const difficulty of LEVELS) for (const seed of seeds) {
      const at: Record<string, number> = {}
      for (const [t, x] of [...stormCards(wild(seed, { difficulty }))].sort((a, b) => a[0] - b[0])) for (const id of x.blows) { if (at[id]) expect(t - at[id]).toBeGreaterThanOrEqual(14); at[id] = t }
    }
  })
  it('폭풍과 그 앞뒤 달에는 다른 바깥 소식이 없고, 나머지 달에는 덜 온다', () => {
    let calmN = 0, stormN = 0
    for (const seed of seeds) {
      const c = wild(seed), plan = scheduleOf(c)
      for (const s of stormsOf(c)) { expect(plan[s.eve]).toBeNull(); expect(plan[s.after]).toBeNull(); expect(eventOf(plan[s.meet]!).flash).toBe('net') }
      const outside = (l: (string | null)[]) => l.filter(id => id && EVENTS.some(e => e.id === id)).length
      calmN += outside(scheduleOf(cfg(seed)))
      stormN += outside(plan)
    }
    expect(stormN).toBeLessThan(calmN)
  })
  it('시장, 폭풍, 닥치는 일은 시드와 난이도로만 정해진다. 팀과 결정은 끼어들지 못한다', () => {
    for (const seed of seeds.slice(0, 12)) {
      const c = wild(seed), plain = (s: GameState) => ({ storms: stormsOf(s.config), cards: [...stormCards(s.config)], plan: scheduleOf(s.config), path: marketPath(seed, 'normal') })
      const a = startGame(c, setupOf()).state, b = startGame(c, policySetup('expert', c, 'consumer')).state
      expect(plain(a)).toEqual(plain(b))
      let x = a, y = b
      for (let i = 0; i < 10; i++) {
        const ids = (s: GameState) => eventsFor(s).filter(e => e.def.scope === 'external' && !e.def.card).map(e => e.id)
        expect(ids(x)).toEqual(ids(y))
        x = tick(x, { month: x.turn + 1 }); y = tick(y, policyMonth('expert', y))
        if (x.phase === 'ended' || y.phase === 'ended') break
      }
    }
  })
  it('첫 세 달 연습과 시험용 고정 조건에는 폭풍이 없다', () => {
    expect(stormsOf(wild('STRM-0001', { tutorial: true }))).toEqual([])
    expect(stormsOf(wild('STRM-0001', { fixture: {} }))).toEqual([])
  })
})

describe('변수와 자세', () => {
  it('변수는 폭풍이 시작하는 달부터 끝나는 달까지만 걸린다', () => {
    const s = until('balanced', x => !!monthBrief(x).eve && TWISTS.find(q => q.id === monthBrief(x).eve!.twist)!.effects.some(e => e.k === 'mod'))
    const eve = monthBrief(s).eve!, def = twistDef(eve.twist, s, eve), mod = def.impact.find(e => e.k === 'mod')!
    if (mod.k !== 'mod') throw new Error('변수에 걸리는 효과가 없습니다')
    const after = tick(s, { month: s.turn + 1 }), own = after.mods.filter(m => m.source === eve.twist)
    expect(own.length).toBeGreaterThan(0)
    for (const m of own) expect([m.from, m.until]).toEqual([eve.start, eve.end])
    const at = (t: number) => (mod.mul !== undefined ? modMul({ ...after, mods: own }, mod.m, t) : modAdd({ ...after, mods: own }, mod.m, t)), none = mod.mul !== undefined ? 1 : 0
    expect(at(eve.eve)).toBe(none)
    expect(at(eve.start)).not.toBe(none)
    expect(at(eve.end + 1)).toBe(none)
  })
  it('해가 갈수록 어두운 면만 심해진다', () => {
    const s = startGame(wild(), setupOf()).state, five = stormsOf(s.config)
    for (const x of TWISTS) {
      const first = twistDef(x.id, s, five[0]).impact, last = twistDef(x.id, s, five[4]).impact
      const size = (e: (typeof first)[number]) => (e.k === 'mod' ? Math.abs(e.mul !== undefined ? e.mul - 1 : e.add ?? 0) : e.k === 'stat' ? Math.abs(e.v) : 0)
      first.forEach((e, i) => { if (isBad(e)) expect(size(last[i])).toBeGreaterThan(size(e)); else expect(size(last[i])).toBe(size(e)) })
    }
  })
  it('변수마다 어두운 면과 밝은 면이 함께 있다', () => {
    for (const x of TWISTS) for (const l of [x.effects, x.saas ?? x.effects]) {
      if (x.id === 'V6') continue // 평판이 두 배로 오르내리는 변수는 어두운 면이 스스로 만든다
      expect(l.some(isBad), x.name).toBe(true)
      expect(l.some(e => !isBad(e)), x.name).toBe(true)
    }
  })
  it('자세에 적힌 비율은 실제 배수와 같다', () => {
    const c = twistDef('V1', startGame(wild(), setupOf()).state, stormsOf(wild())[0]).choices, k = STORM.stance, pct = (v: number) => `${Math.round(Math.abs(v - 1) * 100)}%`
    for (const [id, a, b] of [['guard', k.guard.blow, k.guard.chance], ['bet', k.bet.blow, k.bet.chance]] as const) {
      const x = c.find(q => q.id === id)!
      expect(x.trade).toContain(pct(a)); expect(x.trade).toContain(pct(b))
      const tag = effectTags(x.effects)[0].text
      expect(tag).toContain(pct(a)); expect(tag).toContain(pct(b))
    }
  })
  it('문단속하면 악재가 약해지고, 판돈을 올리면 둘 다 커진다', () => {
    const s = until('balanced', x => !!monthBrief(x).eve), t = s.turn + 1, eve = monthBrief(s).eve!
    const go = (stance: string) => { const n = tick(s, { month: t, events: { [eve.twist]: stance } }); return { f: stormForce(n, t + 1), n } }
    const [guard, hold, bet] = ['guard', 'hold', 'bet'].map(go)
    expect(guard.f.cash).toBeLessThan(hold.f.cash); expect(hold.f.cash).toBeLessThan(bet.f.cash)
    expect(guard.f.chance).toBeLessThan(hold.f.chance); expect(hold.f.chance).toBeLessThan(bet.f.chance)
    // 화면에 적히는 악재의 비용도 그 순서다
    const cost = (x: GameState) => eventsFor(x).filter(e => e.def.flash === 'blow').flatMap(e => [...e.def.impact, ...e.def.choices.flatMap(c => c.effects)]).reduce((a, e) => a + (e.k === 'cost' ? e.v : 0), 0)
    if (cost(hold.n) > 0) { expect(cost(guard.n)).toBeLessThanOrEqual(cost(hold.n)); expect(cost(hold.n)).toBeLessThanOrEqual(cost(bet.n)) }
  })
  it('악재 하나가 가져가는 돈에는 끝이 있다', () => {
    for (let i = 0; i < 25; i++) for (const s of playBot('expert', i, wild(undefined, { difficulty: 'hard', seed: seedFromNumber(i) })).states) {
      if (s.phase === 'ended' || !monthBrief(s).storm) continue
      const spend = s.months[s.months.length - 1].opOut, most = Math.max(STORM.cap.spend * spend, Math.min(STORM.cap.most * spend, STORM.cap.wealth * (s.cash - s.restricted)))
      for (const e of eventsFor(s)) if (e.def.flash === 'blow') for (const x of [...e.def.impact, ...e.def.choices.flatMap(c => c.effects)]) if (x.k === 'cost') expect(x.v).toBeLessThanOrEqual(Math.max(most, 460 * 12) + 10)
    }
  })
  it('폭풍 달의 악재는 어떤 것이든 통장부터 때리고, 결재하면 적힌 만큼 나간다', () => {
    let n = 0
    for (let i = 0; i < 10; i++) for (const s of playBot('balanced', i, wild(seedFromNumber(i))).states) {
      if (s.phase === 'ended' || !monthBrief(s).storm) continue
      for (const e of eventsFor(s)) if (e.def.flash === 'blow' && !e.noop) {
        const hit = e.def.impact.flatMap(x => (x.k === 'cost' ? [x] : []))
        expect(hit).toHaveLength(1)
        expect(hit[0].v).toBeGreaterThanOrEqual(STORM.hit)
        const free = e.def.choices.find(c => !c.effects.some(x => x.k === 'cost'))
        if (!free || s.phase === 'crisis') continue
        const next = tick(s, { month: s.turn + 1, events: { [e.id]: free.id } })
        // 통장이 모자라면 나눠 갚으므로, 나간 돈과 밀린 돈을 더해 견준다
        const own = (id: string) => id.startsWith(`ev:${e.id}:${next.turn}:`), out = next.ledger.filter(r => own(r.id)).reduce((a, r) => a + r.out, 0) + next.payables.filter(p => own(p.id)).reduce((a, p) => a + p.amount, 0)
        expect(out, e.id).toBe(hit[0].v)
        n++
      }
    }
    expect(n).toBeGreaterThan(15)
  })
  it('모두가 우리를 보는 동안에는 평판이 두 배로 움직인다', () => {
    const s = until('balanced', x => { const b = monthBrief(x); return !!b.storm && b.storm.storm.twist === 'V6' })
    const plain = { ...s, flags: { ...s.flags, spotFrom: 999 } }, p = { month: s.turn + 1 }, a = tick(s, p), b = tick(plain, p)
    expect(a.reputation - s.reputation).toBeCloseTo(Math.max(-s.reputation, 2 * (b.reputation - s.reputation)), 6)
  })
})

it('폭풍 달의 일은 모두 이번 달 안건으로 나온다', () => {
  const s = until('balanced', x => { const b = monthBrief(x); return !!b.storm && b.storm.i === 0 }, { difficulty: 'nightmare' }), b = monthBrief(s), x = stormCards(s.config).get(b.month)!
  expect(b.events.filter(e => FLASH.some(f => f.id === e.id)).map(e => e.id)).toEqual([...x.blows, ...(x.chance ? [x.chance] : [])])
  expect(x.blows).toHaveLength(2)
})
