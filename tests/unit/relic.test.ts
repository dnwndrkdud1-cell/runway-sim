import { describe, expect, it } from 'vitest'
import { HAGGLE_MAX, RELICS, STORM, SUITS, betOdds, draftOf, eventOf, fixedCosts, haggleGone, haggleNext, haggleOdds, haggleUp, heatFull, hookOf, monthBrief, playScore, previewMonth, relicFor, rivalEarn, rivalOf, seedFromNumber, setsOf, startGame, stormsOf, teamMetrics, tick, type GameState, type MonthPlan } from '../../src/engine'
import { policyMonth } from '../../src/engine/policies'
import { cfg, playBot, setupOf, until, wild } from './helpers'

const own = (s: GameState, ...ids: string[]): GameState => ({ ...s, relics: ids.map(id => ({ id, month: 1 })) })
const seeds = Array.from({ length: 80 }, (_, i) => seedFromNumber(i))

describe('비법', () => {
  it('무늬마다 여섯 장, 흔한 것 셋, 귀한 것 둘, 전설 하나', () => {
    for (const x of SUITS) { const l = RELICS.filter(r => r.suit === x.id); expect(l.map(r => r.rare).sort()).toEqual([0, 0, 0, 1, 1, 2]) }
    expect(new Set(RELICS.map(r => r.name)).size).toBe(24)
  })
  it('적힌 수와 실제로 걸리는 수가 같다', () => {
    const nums = (t: string) => (t.match(/\d+(\.\d+)?/g) ?? []).map(Number)
    const real = (hook: Record<string, number> = {}, effects: { k: string; mul?: number; add?: number; v?: number; m?: string }[] = []) => [
      ...Object.entries(hook).flatMap(([k, v]) => (['life', 'stand', 'stay', 'stormRest'].includes(k) ? [] : [['morale', 'fatigue', 'play', 'duel', 'advance'].includes(k) ? Math.abs(v) : Math.round(Math.abs(v) * 1000) / 10])),
      ...effects.map(e => (e.mul !== undefined ? Math.round(Math.abs(e.mul - 1) * 1000) / 10 : e.add !== undefined ? Math.round(Math.abs(e.add) * 1000) / 10 : Math.abs(e.v ?? 0))),
    ]
    for (const r of RELICS) {
      if (r.id !== 'K22') for (const v of real(r.hook, (r.effects ?? []) as never)) expect(nums(r.text), `${r.name}: ${r.text}`).toContain(v) // K22는 '절반'이라고 적는다
      if (r.saas) for (const v of real({}, (r.saas.effects ?? []) as never)) expect(nums(r.saas.text), r.name).toContain(v)
    }
    for (const x of SUITS) for (const v of real(x.hook)) expect(nums(x.text), x.set).toContain(v)
    expect(RELICS.find(r => r.id === 'K22')!.hook!.haggle).toBe(0.5)
  })
  it('둘째 달과 폭풍 다음 달에 고르고, 맞대결을 이긴 폭풍 뒤에는 한 장이 더 놓인다', () => {
    for (let i = 0; i < 12; i++) {
      const { states } = playBot('balanced', i, wild(seedFromNumber(i)))
      for (const s of states) {
        if (s.phase === 'ended') continue
        const t = s.turn + 1, d = draftOf(s, t), storm = stormsOf(s.config).find(x => x.after === t)
        expect(!!d).toBe(t === 2 || !!storm)
        if (!d) continue
        const won = !!storm && s.duels.some(x => x.month === storm.end && x.won)
        expect(d).toHaveLength(won ? 4 : 3)
        expect(new Set(d).size).toBe(d.length)
        expect(d.some(id => s.relics.some(r => r.id === id))).toBe(false)
      }
    }
  })
  it('귀한 것과 전설은 드물게 놓인다', () => {
    const all = seeds.flatMap(seed => draftOf({ ...startGame(wild(seed), setupOf()).state, turn: 1 }, 2)!).map(id => RELICS.find(r => r.id === id)!.rare), share = (n: number) => all.filter(x => x === n).length / all.length
    expect(share(0)).toBeGreaterThan(0.55); expect(share(1)).toBeGreaterThan(0.12); expect(share(2)).toBeLessThan(0.14)
  })
  it('같은 무늬 셋이면 한 벌 효과가 더해진다', () => {
    const s = startGame(wild(), setupOf()).state
    expect(setsOf(own(s, 'K01', 'K02'))).toHaveLength(0)
    const three = own(s, 'K01', 'K02', 'K03'), coin = SUITS.find(x => x.id === 'coin')!
    expect(setsOf(three).map(x => x.id)).toEqual(['coin'])
    expect(hookOf(three, 'fixed')).toBeCloseTo(-0.12 + coin.hook.fixed!, 9)
    expect(fixedCosts(three).rent).toBeLessThan(fixedCosts(s).rent)
    expect(hookOf(three, 'life')).toBe(1)
  })
  it('고른 비법이 들어오고, 고르지 않으면 대신 하나를 집는다', () => {
    const s = until('balanced', x => !!monthBrief(x).draft), d = monthBrief(s).draft!
    for (const id of d) expect(tick(s, { month: s.turn + 1, relic: id }).relics.map(r => r.id)).toContain(id)
    const none = tick(s, { month: s.turn + 1 })
    expect(d).toContain(none.relics[none.relics.length - 1].id)
    const wrong = tick(s, { month: s.turn + 1, relic: RELICS.find(r => !d.includes(r.id))!.id })
    expect(d).toContain(wrong.relics[wrong.relics.length - 1].id)
    expect(wrong.fallbacks.some(f => f.what.startsWith('비법'))).toBe(true)
  })
  it('네잎클로버는 걸어 보는 답을 돕지만 명함의 진위는 바꾸지 못한다', () => {
    const s = startGame(wild(), setupOf()).state, lucky = own(s, 'K23'), m = teamMetrics(s), bet = eventOf('C01').choices.find(c => c.bet)!.bet!
    expect(betOdds(bet, lucky, m)).toBeCloseTo(betOdds(bet, s, m) + 0.09, 9)
    expect(betOdds(bet, lucky, m, true)).toBe(betOdds(bet, s, m, true))
  })
  it('구독 회사에는 구독 회사에 맞는 말과 효과가 걸린다', () => {
    for (const r of RELICS) if (r.saas) { expect(relicFor(r.id, 'consumer').text).toBe(r.saas.text); expect(relicFor(r.id, 'b2b').text).toBe(r.text) }
    for (const r of RELICS) for (const e of relicFor(r.id, 'consumer').effects) if (e.k === 'mod') expect(['win', 'payDelay', 'price', 'lead']).not.toContain(e.m)
  })
})

describe('더 부르기', () => {
  const deal = until('expert', s => monthBrief(s).offers.length > 0 && s.turn > 4), o = monthBrief(deal).offers[0]
  it('부를수록 값과 떠날 확률이 함께 오른다. 평판이 좋으면 덜 떠난다', () => {
    for (let k = 1; k <= HAGGLE_MAX; k++) { expect(haggleOdds(deal, k)).toBeGreaterThan(haggleOdds(deal, k - 1)); expect(haggleUp(k)).toBeGreaterThan(k > 1 ? haggleUp(k - 1) : 0); expect(haggleOdds({ ...deal, reputation: 90 }, k)).toBeLessThan(haggleOdds({ ...deal, reputation: 5 }, k)) }
    // 한 번 더 부를 때의 확률을 이어 곱하면 끝까지 떠날 확률이 된다
    let stay = 1
    for (let k = 1; k <= HAGGLE_MAX; k++) stay *= 1 - haggleNext(deal, k)
    expect(1 - stay).toBeCloseTo(haggleOdds(deal, HAGGLE_MAX), 9)
  })
  it('적힌 확률만큼 떠난다', () => {
    for (const k of [1, 3, 5]) {
      let gone = 0
      const N = 3000
      for (let i = 0; i < N; i++) if (haggleGone(deal, { ...o, id: `T${i}` }, k)) gone++
      expect(Math.abs(gone / N - haggleOdds(deal, k))).toBeLessThan(0.03)
    }
  })
  it('남으면 부른 만큼 더 받고, 떠나면 계약이 사라진다', () => {
    const go = (k: number) => tick(deal, { month: deal.turn + 1, offers: { [o.id]: 'sign' }, haggle: { [o.id]: k } })
    for (let k = 1; k <= HAGGLE_MAX; k++) {
      const n = go(k), c = [...n.contracts, ...n.closed].find(x => x.id === o.id)!
      if (haggleGone(deal, o, k)) { expect(c.stage).toBe('lost'); expect(n.log.some(l => l.kind === 'haggleLost')).toBe(true) }
      else expect(Math.abs(c.listAmount - o.amount * (1 + haggleUp(k)))).toBeLessThanOrEqual(10)
    }
  })
  it('1.6의 판에서는 불러도 값이 그대로다', () => {
    let s = startGame(cfg('TEST-0001'), setupOf()).state
    while (!monthBrief(s).offers.length && s.phase !== 'ended') s = tick(s, policyMonth('expert', s))
    const c = monthBrief(s).offers[0]
    if (!c) return
    const n = tick(s, { month: s.turn + 1, offers: { [c.id]: 'sign' }, haggle: { [c.id]: 3 } })
    expect([...n.contracts, ...n.closed].find(x => x.id === c.id)!.amount).toBe(c.amount)
  })
})

describe('맞수와 맞대결', () => {
  it('맞수의 길은 시드, 난이도, 업종으로만 정해지고 맞대결이 크기를 바꾼다', () => {
    const a = startGame(wild(), setupOf()).state, b = { ...a, reputation: 90, cash: 1, staff: [] }
    for (let t = 1; t <= 60; t++) expect(rivalEarn(a, t)).toBe(rivalEarn(b, t))
    const small = { ...a, rival: { ...a.rival!, adj: -0.3 } }
    expect(rivalEarn(small, 40)).toBeLessThan(rivalEarn(a, 40))
    expect(new Set(seeds.map(seed => rivalOf(startGame(wild(seed), setupOf()).state)!.id)).size).toBe(5)
  })
  it('점수와 회사의 실력을 더해 상대와 견준다. 같은 점수면 우리가 이긴다', () => {
    const s = until('balanced', x => !!monthBrief(x).duel), d = monthBrief(s).duel!, go = (v?: number) => tick(s, { month: s.turn + 1, ...(v === undefined ? {} : { play: { [d.id]: v } }) }).duels.slice(-1)[0]
    const foe = go(0).foe
    expect(foe).toBeGreaterThanOrEqual(d.foe[0]); expect(foe).toBeLessThanOrEqual(d.foe[1])
    expect(go().play).toBe(STORM.duel.auto); expect(go().auto).toBe(true)
    const line = foe - d.bonus
    if (line > 0 && line <= 100) { expect(go(line).won).toBe(true); expect(go(line - 1).won).toBe(false) }
    expect(playScore(140).v).toBe(100); expect(playScore('x').auto).toBe(true)
  })
  it('이기면 맞수가 작아지고 기세가 더 오른다', () => {
    const s = until('balanced', x => !!monthBrief(x).duel), d = monthBrief(s).duel!, win = tick(s, { month: s.turn + 1, play: { [d.id]: 100 } }), lose = tick(s, { month: s.turn + 1, play: { [d.id]: 0 } })
    if (win.duels.slice(-1)[0].won) expect(win.rival!.adj).toBeLessThan(lose.rival!.adj)
    expect(win.reputation).toBeGreaterThanOrEqual(lose.reputation)
  })
  it('월말 예상은 맞대결의 결과를 미리 알려 주지 않는다', () => {
    const s = until('balanced', x => !!monthBrief(x).duel), d = monthBrief(s).duel!
    const a = previewMonth(s, { play: { [d.id]: 0 } }), b = previewMonth(s, { play: { [d.id]: 100 } })
    expect(a.end).toBe(b.end)
    expect(a.after.duels.length).toBe(s.duels.length)
  })
})

describe('기세', () => {
  // 이번 달에 만들 것이 있는 회사라야 일하는 힘을 견줄 수 있다
  const full = until('expert', s => heatFull(s) && s.schedule.some(x => x.kind === 'balance' && x.month > s.turn + 1) && s.phase === 'running' && !!tick(s, { month: s.turn + 1 }).drivers.build?.some(d => d.label === '팀 개발력' && d.value > 0))
  const go = (x: Partial<MonthPlan>, s = full) => tick(s, { month: s.turn + 1, ...x })
  it('가득 찼을 때만 쓸 수 있고, 쓰면 비워진다', () => {
    expect(go({ ult: 'push' }).heat).toBeLessThan(40)
    const early = go({ ult: 'push' }, { ...full, heat: 60 })
    expect(early.fallbacks.some(f => f.what === '기세')).toBe(true)
    expect(early.heat).toBeGreaterThan(60)
  })
  it('총력전은 이번 달 일하는 힘을 키우고 피로를 남긴다', () => {
    const a = go({ ult: 'push' }), b = go({}), eff = (s: GameState) => s.drivers.build?.find(d => d.label === '팀 개발력')?.value ?? 0
    expect(eff(a) / eff(b)).toBeGreaterThan(1.25)
    expect(a.founder.fatigue).toBeGreaterThan(b.founder.fatigue)
  })
  it('몽땅 수금은 받을 돈을 수수료 없이 이번 달로 당긴다', () => {
    const a = go({ ult: 'collect' }), b = go({}), sum = full.schedule.filter(x => x.kind === 'balance').reduce((v, x) => v + x.amount, 0)
    const got = (s: GameState) => s.ledger.filter(r => r.month === s.turn && r.in > 0 && ['customer', 'side', 'subscription'].includes(r.category)).reduce((v, r) => v + r.in, 0)
    expect(got(a)).toBe(sum); expect(got(a)).toBeGreaterThan(got(b))
  })
  it('판 뒤집기는 이번 달 악재를 없던 일로 한다', () => {
    const s = { ...until('expert', x => monthBrief(x).events.some(e => e.def.flash === 'blow' && !e.noop && e.def.impact.some(i => i.k === 'cost'))), heat: 100 }, a = go({ ult: 'dodge' }, s), b = go({}, s), id = monthBrief(s).events.find(e => e.def.flash === 'blow')!.id
    const paid = (x: GameState) => x.ledger.filter(r => r.month === x.turn && r.id.startsWith('ev:B')).length
    expect(paid(a)).toBe(0); expect(paid(b)).toBeGreaterThan(0)
    expect(a.eventHistory.find(h => h.month === a.turn && h.id === id)?.noop).toBeTruthy()
  })
})
