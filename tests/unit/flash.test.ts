import { describe, expect, it } from 'vitest'
import {
  COEF, FLASH, HR_MONTHS, MOVE_MONTHS, WAVE_MONTHS, betOdds, chancesMet, difficultyOf, effectTags, eventFor, eventOf, modMul, eventsFor, externalSchedule, hrOf, monthBrief, moreOf, previewMonth, seedFromNumber, starOf, startGame, teamMetrics, tick, u,
  bonusOf, type DifficultyId, type GameState, type MonthPlan,
} from '../../src/engine'
import { bigDealOf, flashDef } from '../../src/engine/events'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { logText } from '../../src/ui/text'
import { cutsOf } from '../../src/ui/cuts'
import { derive, pending } from '../../src/ui/derive'
import { stopFor } from '../../src/ui/store'
import { cfg, ledgerProblems, playBot } from './helpers'

const LEVELS: DifficultyId[] = ['story', 'normal', 'hard']
/** 어떤 달에 어떤 일이 오는 판을 찾아 그 달 직전까지 둔다 */
function until(id: string, sector: 'b2b' | 'consumer' = 'b2b', from = 0): GameState {
  for (let i = from; i < from + 400; i++) {
    const c = cfg(seedFromNumber(i)), at = externalSchedule(c.seed, 'normal').indexOf(id)
    if (at < 2) continue
    let s = startGame(c, policySetup('expert', c, sector)).state
    while (s.turn < at - 1 && s.phase !== 'ended') s = tick(s, policyMonth('expert', s))
    if (s.phase === 'running' && s.turn === at - 1 && !eventsFor(s).find(e => e.id === id)?.noop) return s
  }
  throw new Error(`${id}가 오는 판을 찾지 못함`)
}

describe('기회와 악재', () => {
  it('해마다 2~10월에만, 두 달 이상 떨어져, 한 판에 겹치지 않게 온다', () => {
    for (const d of LEVELS) for (let i = 0; i < 80; i++) {
      const a = externalSchedule(seedFromNumber(i), d), at = a.map((id, t) => ({ id, t })).filter(x => x.id && eventOf(x.id).flash)
      expect(new Set(at.map(x => x.id)).size).toBe(at.length)
      for (const { t } of at) { const m = ((t - 1) % 12) + 1; expect(m).toBeGreaterThanOrEqual(2); expect(m).toBeLessThanOrEqual(10); expect(WAVE_MONTHS.includes(t) || HR_MONTHS.includes(t) || MOVE_MONTHS.includes(t)).toBe(false) }
      for (let k = 1; k < at.length; k++) expect(at[k].t - at[k - 1].t).toBeGreaterThanOrEqual(2)
      const year = (y: number) => at.filter(x => Math.floor((x.t - 1) / 12) === y).map(x => eventOf(x.id!).flash)
      const bets = at.filter(x => eventOf(x.id!).flash !== 'net')
      expect(year(0).filter(k => k !== 'net')).toEqual(['chance', 'blow'])
      // 첫 기회는 3~5월에 온다. 첫판을 여는 사람이 일찍 만나야 한다.
      expect(bets[0].t).toBeGreaterThanOrEqual(3)
      expect(bets[0].t).toBeLessThanOrEqual(5)
      // 모임은 해마다 한 번. 다음 달에 명함이 오므로 인사이동(7월)과 인사 시즌(11월) 바로 앞은 비운다.
      const meet = at.filter(x => eventOf(x.id!).flash === 'net').map(x => x.t)
      expect(meet.map(t => Math.floor((t - 1) / 12))).toEqual([0, 1, 2, 3, 4])
      for (const t of meet) expect([6, 10]).not.toContain(((t - 1) % 12) + 1)
      for (const x of at) expect(x.t).toBeGreaterThanOrEqual(eventOf(x.id!).minMonth ?? 1)
      for (let y = 1; y < 5; y++) expect(year(y)).toHaveLength(4)
      const n = (k: string) => at.filter(x => eventOf(x.id!).flash === k).length
      expect([n('chance'), n('blow')]).toEqual(d === 'story' ? [9, 5] : d === 'hard' ? [5, 9] : [7, 7])
      expect(at.every(x => x.t <= 58)).toBe(true)
    }
  })
  it('기회 15건과 악재 15건, 모임 5건: 답 셋, 비워 둔 기본값, 걸어 보는 답의 두 결말이 모두 있다', () => {
    expect(FLASH.filter(f => f.flash === 'chance')).toHaveLength(15)
    expect(FLASH.filter(f => f.flash === 'blow')).toHaveLength(15)
    expect(FLASH.filter(f => f.flash === 'net')).toHaveLength(5)
    for (const f of FLASH) {
      expect(f.choices.length, f.id).toBe(f.id === 'B09' ? f.choices.length : 3)
      expect(f.choices.some(c => c.id === f.def), f.id).toBe(true)
      expect(f.body && f.headline && f.lesson, f.id).toBeTruthy()
      expect(!!f.crowd, f.id).toBe(f.flash !== 'blow')
      if (f.flash === 'chance') expect(f.choices.some(c => c.id === 'pass'), f.id).toBe(true)
      for (const c of f.choices) {
        for (const t of effectTags([...c.effects, ...(c.bet?.win ?? []), ...(c.bet?.lose ?? [])])) expect(t.text, `${f.id}/${c.id}`).not.toMatch(/undefined|NaN/)
        if (!c.bet) continue
        expect(c.bet.due).toBeGreaterThanOrEqual(1)
        expect(c.bet.due).toBeLessThanOrEqual(3)
        expect(c.bet.won && c.bet.lost, `${f.id}/${c.id}`).toBeTruthy()
        expect(c.bet.p + (c.bet.by?.k ?? 0), `${f.id}/${c.id}`).toBeLessThan(1.1)
      }
    }
  })
  it('드는 돈은 지난달에 쓴 돈에 맞춰 커지고, 우리 사업에 없는 효과는 걸지 않는다', () => {
    const s = playBot('expert', 3).states[10], of = (out: number, sector: GameState['sector']) => ({ ...s, sector, months: [{ ...s.months[9], opOut: out }] }) as GameState
    const cost = (d: ReturnType<typeof flashDef>) => d.choices[0].effects.find(e => e.k === 'cost') as { v: number }
    const c1 = eventOf('C01'), base = cost(c1).v
    expect(cost(flashDef(c1, of(500, 'b2b'))).v).toBe(base)
    expect(cost(flashDef(c1, of(COEF.flash.size * 3, 'b2b'))).v).toBe(base * 3)
    expect(cost(flashDef(c1, of(COEF.flash.size * 50, 'b2b'))).v).toBe(base * COEF.flash.max)
    // 악재는 가진 돈에도 맞춰 커진다. 기회의 값은 통장이 두껍다고 오르지 않는다.
    const rich = { ...of(500, 'b2b'), cash: COEF.flash.wealth * 4 }, b1 = eventOf('B07'), one = cost(flashDef(b1, { ...rich, cash: 3000 })).v
    expect(cost(flashDef(b1, rich)).v).toBe(one * 4)
    expect(cost(flashDef(c1, rich)).v).toBe(base)
    expect(cost(flashDef(b1, { ...rich, cash: COEF.flash.wealth * 99 })).v).toBe(one * COEF.flash.maxBlow)
    for (const f of FLASH) for (const sector of ['b2b', 'consumer'] as const) {
      const d = flashDef(eventFor(f.id, sector), of(1800, sector)), all = [...d.impact, ...d.choices.flatMap(c => [...c.effects, ...(c.bet?.win ?? []), ...(c.bet?.lose ?? [])])]
      const keys = all.map(e => (e.k === 'mod' ? e.m : `+${e.k}`))
      for (const k of sector === 'consumer' ? ['+job', 'win', 'payDelay', 'price', 'direct', 'lead'] : ['trial', 'modelCost']) expect(keys, `${f.id} ${sector}`).not.toContain(k)
      // 걸어 볼 만한 까닭이 사업마다 하나는 있다
      for (const c of d.choices) if (c.bet && f.flash === 'chance') expect(c.bet.win.length, `${f.id}/${c.id} ${sector}`).toBeGreaterThan(0)
    }
  })
  it('구독 회사에는 그 회사에 맞는 이야기로 닥치고, 답의 이름표는 같다', () => {
    for (const f of FLASH) {
      const a = eventFor(f.id, 'b2b'), b = eventFor(f.id, 'consumer')
      expect(a).toEqual(f)
      expect(b.choices.map(c => c.id)).toEqual(f.choices.map(c => c.id))
      expect(b.choices.some(c => c.id === b.def)).toBe(true)
    }
    expect(eventFor('B04', 'consumer').name).not.toBe(eventOf('B04').name)
  })
  it('묶인 정산: 기다리면 이번 달 구독료가 한 달 밀리고, 수수료를 내면 깎여서 들어온다', () => {
    let seen = 0
    for (let from = 0; from < 1600 && seen < 3; from += 200) {
      let s: GameState
      try { s = until('B06', 'consumer', from) } catch { continue }
      const t = s.turn + 1, due = s.schedule.find(x => x.id === `SAAS-${t - 1}`)
      if (!due) continue
      seen++
      const plan = policyMonth('expert', s), got = (c: string, m = t) => { let a = tick(s, { ...plan, events: { ...plan.events, B06: c } }); if (m > t) a = tick(a, policyMonth('expert', a)); return a.ledger.filter(r => r.id === due.id && r.month === m).reduce((q, r) => q + r.in, 0) }
      expect(got('call')).toBe(due.amount)
      expect(got('early')).toBe(Math.round(due.amount * 0.88))
      expect(got('wait')).toBe(0)
      expect(got('wait', t + 1)).toBe(due.amount)
    }
    expect(seen).toBeGreaterThan(0)
  })
  it('아직 내놓은 것이 없는 구독 회사의 체험 효과는 출시한 달부터 센다', () => {
    const base = playBot('expert', 0, {}).states.find(s => s.turn === 4)!, s = { ...base, sector: 'consumer', product: { ...base.product, released: false } } as GameState
    const win = flashDef(eventOf('C07'), s).choices[0].bet!.win, e = win.find(x => x.k === 'mod' && x.m === 'trial')!
    expect(effectTags([e])[0].text).toContain('출시 뒤')
    const c = cfg('HOLD-0001'), run = startGame(c, policySetup('expert', c, 'consumer'))
    let g = run.state
    g.bets = [{ id: 'C07', name: 'x', month: 1, due: 1, choice: 'go', p: 1, taken: true, win: [e], lose: [], won: 'x', lost: 'x' }]
    g = tick(g, policyMonth('expert', g))
    expect(modMul(g, 'trial', g.turn + 1)).toBe(1)
    let guard = 0
    while (!g.product.released && g.phase !== 'ended' && guard++ < 40) { expect(modMul(g, 'trial', g.turn)).toBe(1); g = tick(g, { ...policyMonth('expert', g), events: {} }) }
    expect(g.product.released).toBe(true)
    const m = g.mods.find(x => x.source === 'C07:end' && x.key === 'trial')!
    expect(m.from).toBe(g.product.releaseMonth)
    expect(m.until - m.from + 1).toBe(e.k === 'mod' ? e.months : 0)
  })
  it('걸어 둔 답의 결과는 화면에 보인 확률과 시드로만 정해지고, 보낸 기회의 결과도 같다', () => {
    let taken = 0, won = 0, sum = 0
    for (let i = 0; i < 60; i++) {
      const { end } = playBot(i % 2 ? 'expert' : 'random', i)
      for (const b of end.bets) {
        if (b.hit === undefined) { expect(b.due).toBeGreaterThan(end.turn); continue }
        expect(b.hit).toBe(u(end.config.seed, 'market', b.month, b.id, 'roll') < b.p)
        const l = end.log.find(x => x.month === b.due && x.p.id === b.id && /^(bet|net|scam)/.test(x.kind))!
        const met = !!eventOf(b.id).card, trust = b.choice === 'trust'
        expect(l.kind).toBe(met ? (b.hit ? (b.taken ? 'netWon' : 'netMissed') : b.taken ? (trust ? 'scammed' : 'scamSeen') : 'scamGone') : b.taken ? (b.hit ? 'betWon' : 'betLost') : b.hit ? 'betMissed' : 'betDodged')
        expect(logText(l)).toContain(b.name)
        if (b.taken) { taken++; sum += b.p; if (b.hit) won++ }
      }
      const m = chancesMet(end)
      expect(m.won).toBeLessThanOrEqual(m.taken)
      expect(m.dodged).toBeLessThanOrEqual(m.passed)
      expect(ledgerProblems(end)).toEqual([])
    }
    expect(taken).toBeGreaterThan(80)
    expect(Math.abs(won / taken - sum / taken)).toBeLessThan(0.12)
  })
  it('보낸 기회의 뒷소식은 듣기만 할 뿐 회사를 바꾸지 않는다', () => {
    let seen = 0
    for (let i = 0; i < 40 && seen < 12; i++) for (const s of playBot('balanced', i).states) {
      const b = s.bets.find(x => !x.taken && x.hit === undefined && x.due === s.turn + 1)
      if (!b || s.phase === 'ended') continue
      seen++
      const p = policyMonth('balanced', s), a = tick(s, p), z = tick({ ...s, bets: s.bets.filter(x => x !== b) }, p)
      expect([a.cash, a.reputation, a.mods.length, a.contracts.length]).toEqual([z.cash, z.reputation, z.mods.length, z.contracts.length])
    }
    expect(seen).toBeGreaterThan(5)
  })
  it('예상 화면은 걸어 둔 기회의 결과를 미리 알려 주지 않는다', () => {
    let seen = 0
    for (let i = 0; i < 60 && seen < 10; i++) for (const s of playBot('expert', i).states) {
      const b = s.bets.find(x => x.taken && x.hit === undefined && x.due === s.turn + 1)
      if (!b || s.phase === 'ended') continue
      seen++
      const plan = policyMonth('expert', s), as = (p: number) => previewMonth({ ...s, bets: s.bets.map(x => (x === b ? { ...x, p } : x)) }, plan).end
      expect(as(0)).toBe(as(1)) // 될 판이든 안 될 판이든 예상은 같다
      expect(previewMonth(s, plan).waiting.some(w => w.name.includes(b.name))).toBe(true) // 대신 이번 달에 결과가 나온다고 알려 준다
    }
    expect(seen).toBeGreaterThan(5)
  })
  it('이름난 사람은 시드와 달로만 정해진다: 부른 값이면 바로 오고, 맞춰 보면 올 수도 안 올 수도 있다', () => {
    let deal = 0, n = 0
    for (let from = 0; from < 240; from += 12) {
      let s: GameState
      try { s = until('C04', 'b2b', from) } catch { continue }
      const t = s.turn + 1, x = starOf(s, t)!, plan = policyMonth('expert', s), go = (c: string) => tick(s, { ...plan, letGo: [], hires: [], events: { ...plan.events, C04: c } })
      expect(starOf({ ...s, cash: 5, reputation: 90 }, t)).toEqual(x)
      expect([...s.staff, ...s.alumni].some(p => p.id === x.id)).toBe(false)
      const a = go('grab'), z = go('pass'), who = a.staff.find(p => p.id === x.id)!
      expect(who.salary).toBe(x.pay)
      expect(a.ledger.find(r => r.id === `sign:${t}`)?.out).toBe(x.sign)
      expect(z.staff.some(p => p.id === x.id)).toBe(false)
      expect(z.mods.some(m => m.key === 'competition' && m.source === 'C04')).toBe(true)
      const d = go('deal'), came = d.staff.some(p => p.id === x.id)
      n++
      if (came) { deal++; expect(d.staff.find(p => p.id === x.id)!.salary).toBe(x.base) } else expect(d.log.some(l => l.month === t && l.kind === 'starNo')).toBe(true)
      expect(ledgerProblems(a)).toEqual([])
    }
    expect(n).toBeGreaterThan(5)
    expect(deal).toBeGreaterThan(0)
    expect(deal).toBeLessThan(n)
  })
  it('한꺼번에 맡는 큰 계약: 반만 맡으면 돈도 일도 절반이고, 요구 기준은 지금 우리 수준을 넘지 않는다', () => {
    const s = until('C09'), t = s.turn + 1, all = bigDealOf(s, t, false), half = bigDealOf(s, t, true)
    expect(half.amount / all.amount).toBeCloseTo(0.5, 1)
    expect(half.buildNeed).toBeLessThan(all.buildNeed * 0.6)
    expect(all.needSecure).toBeLessThanOrEqual(s.product.secure)
    const a = tick(s, { ...policyMonth('expert', s), events: { C09: 'take' } }), c = a.contracts.find(x => x.id === `X${t}`)!
    expect(c.amount).toBe(all.amount)
    expect(a.schedule.some(x => x.contractId === c.id && x.kind === 'advance')).toBe(true)
    const tag = effectTags(eventOf('C09').choices[0].effects, moreOf(s, teamMetrics(s), bonusOf(s.activeSynergies)))[0].text
    expect(tag).toContain(all.amount.toLocaleString('ko-KR'))
  })
  it('치고 들어온 일에는 모든 속도가 멈추고, 압축에서도 답은 내가 고른다', () => {
    for (const id of ['C06', 'B05', 'B01']) {
      const s = until(id), e = eventsFor(s).find(x => x.id === id)!, before = { ...s, turn: s.turn - 1 } as GameState
      if (s.turn % 12 && !monthBrief(s).release?.ready && !monthBrief(s).crisis) for (const pace of ['fast', 'standard', 'hardcore'] as const) expect(['flash', 'term', 'sale', 'low', 'gone']).toContain(stopFor(before, s, pace))
      expect(pending(derive(s, null), null, true)).toContain(`ev-${id}`)
      expect(pending(derive(s, null), { month: s.turn + 1, events: { [id]: e.def.def } } as MonthPlan, true)).not.toContain(`ev-${id}`)
      expect(cutsOf(s, 0)[0]).toEqual({ kind: eventOf(id).flash, sub: e.def.name })
    }
  })
  it('확률 막대의 값은 엔진이 굴리는 값이고, 관련 수치가 높을수록 오른다', () => {
    const s = playBot('expert', 5).states[8], m = teamMetrics(s)
    for (const f of FLASH) for (const c of f.choices) if (c.bet?.by && !['care', 'finance'].includes(c.bet.by.stat)) {
      const at = (v: number) => betOdds(c.bet!, { ...s, [c.bet!.by!.stat]: v } as GameState, m)
      expect(at(80)).toBeGreaterThan(at(20))
      expect(at(100)).toBeLessThanOrEqual(0.9)
    }
  })
  it('어려울수록 악재가 많다', () => {
    const blows = (d: DifficultyId) => externalSchedule('SAME-0001', d).filter(id => id && eventOf(id).flash === 'blow').length
    expect(blows('story')).toBeLessThan(blows('normal'))
    expect(blows('normal')).toBeLessThan(blows('hard'))
    expect(difficultyOf('hard').eventRate).toBeGreaterThan(0)
    expect(hrOf(playBot('expert', 1).states[3], 4)).toBeNull()
  })
})
