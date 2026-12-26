import { describe, expect, it } from 'vitest'
import evidence from '../../data/evidence.v1.json' with { type: 'json' }
import { WAVES, WAVE_MONTHS as MONTHS, difficultyOf, eventOf, eventsFor, externalSchedule, idleOf, monthBrief, seedFromNumber, startGame, teamMetrics, tick, upkeepChurn, waveOf, wavesMet, type GameState } from '../../src/engine'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { reviewText } from '../../src/ui/text'
import { cardData } from '../../src/share/card'
import { goalsOf } from '../../src/ui/badges'
import { derive, pending } from '../../src/ui/derive'
import { cfg, ledgerProblems, playBot } from './helpers'

describe('해마다 오는 파도', () => {
  it('둘째 해부터 1월마다 하나씩, 한 판에 겹치지 않고, 시드로만 정해진다', () => {
    const orders = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const a = externalSchedule(seedFromNumber(i), 'normal'), ids = MONTHS.map(t => a[t]!)
      expect(ids.every(id => eventOf(id).wave)).toBe(true)
      expect(new Set(ids).size).toBe(4)
      expect(a.filter((id, t) => id && eventOf(id).wave && !MONTHS.includes(t))).toHaveLength(0)
      orders.add(ids.join())
    }
    expect(orders.size).toBeGreaterThan(20)
  })
  it('파도마다 답 셋, 예고, 교훈, 근거가 있고 근거 번호는 출처 목록에 있다', () => {
    const refs = new Set(evidence.entries.map(e => e.id))
    expect(WAVES).toHaveLength(5)
    for (const w of WAVES) {
      expect(w.choices).toHaveLength(3)
      expect(w.choices.some(c => c.id === w.def)).toBe(true)
      expect(w.signal && w.lesson && w.body).toBeTruthy()
      expect(refs.has(w.ref), w.id).toBe(true)
    }
  })
  it('해가 갈수록, 어려울수록 세진다', () => {
    const price = (t: number, d: 'story' | 'normal' | 'hard') => {
      for (let i = 0; i < 400; i++) { const seed = seedFromNumber(i); if (externalSchedule(seed, d)[t] !== 'W1') continue; const s = { ...startGame(cfg(seed, { difficulty: d }), policySetup('balanced', cfg(seed, { difficulty: d }), 'b2b')).state, turn: t - 1 } as GameState; const m = eventsFor(s, t)[0].def.impact.find(e => e.k === 'mod' && e.m === 'price'); return m && m.k === 'mod' ? m.mul! : NaN }
      return NaN
    }
    const y = MONTHS.map(t => price(t, 'normal'))
    expect(y).toEqual(y.slice().sort((a, b) => b - a))
    expect(y[3]).toBeLessThan(y[0])
    expect(price(25, 'story')).toBeGreaterThan(price(25, 'normal'))
    expect(price(25, 'hard')).toBeLessThan(price(25, 'normal'))
    expect(difficultyOf('story').wave).toBeLessThan(difficultyOf('hard').wave)
  })
  it('목표는 작년에 남긴 돈이고, 연말 회고의 판정은 장부의 합과 같다', () => {
    let seen = 0, won = 0
    for (let i = 0; i < 40; i++) {
      const { end } = playBot(i % 2 ? 'expert' : 'balanced', i)
      const net = (y: number) => end.months.slice((y - 1) * 12, y * 12).reduce((a, m) => a + m.opNet, 0)
      for (const m of end.milestones) {
        const a = m.answers.find(x => x.key === 'wave'), y = m.month / 12
        expect(!!a).toBe(y > 1)
        if (!a) continue
        seen++
        expect(a.p.got).toBe(net(y))
        expect(a.p.goal).toBe(Math.max(0, net(y - 1)))
        expect(a.ok).toBe(net(y) >= Math.max(0, net(y - 1)))
        if (a.ok) won++
        expect(reviewText('wave', a.ok, a.p)).not.toMatch(/[{}]|undefined|NaN/)
      }
      const w = wavesMet(end)
      expect(w.met).toBe(end.milestones.filter(m => m.month > 12).length)
      if (w.met) expect(cardData(end, '결말', []).rows[2]).toEqual(['넘은 파도', `${w.met}번 가운데 ${w.won}번`])
      expect(ledgerProblems(end)).toEqual([])
    }
    expect(seen).toBeGreaterThan(40)
    expect(won / seen).toBeGreaterThan(0.3)
    expect(won / seen).toBeLessThan(0.9)
  })
  it('파도가 온 해에는 그해의 목표가 다음 목표 맨 앞에 서고, 압축에서도 답은 내가 고른다', () => {
    let s = startGame(cfg('WAVE-0007'), policySetup('expert', cfg('WAVE-0007'), 'b2b')).state
    while (s.turn < 12 && s.phase !== 'ended') s = tick(s, policyMonth('expert', s))
    expect(s.turn).toBe(12)
    const w = waveOf(s)!, e = monthBrief(s).events.find(x => x.def.wave)!
    expect(e.id).toBe(w.id)
    expect(goalsOf(s, 1)[0].name).toBe(`‘${w.name}’ 넘기`)
    // 압축 진행에서도 파도만은 대신 정해 주지 않는다
    expect(pending(derive(s, null), null, true)).toEqual([`ev-${w.id}`])
    expect(pending(derive(s, null), { month: 13, events: { [w.id]: e.def.def } }, true)).toEqual([])
    const bonus = WAVES.find(x => x.id === 'W2')!.choices.find(c => c.id === 'bonus')!.effects[0]
    expect(bonus).toEqual({ k: 'do', id: 'keepBonus' })
  })
})

describe('사람이 없는 회사', () => {
  const alone = (s: GameState): GameState => ({ ...s, staff: [], founder: { ...s.founder, alloc: { build: 0, sell: 0, deliver: 100, secure: 0, care: 0, finance: 0 } } })
  it('만들고 지키고 돌볼 사람이 없으면 고객이 훨씬 빨리 떠난다', () => {
    const { states } = playBot('expert', 3), s = states[Math.min(14, states.length - 2)]
    const a = teamMetrics(s), b = teamMetrics(alone(s))
    expect(idleOf(a)).toBeLessThan(0.35)
    expect(idleOf(b)).toBe(1)
    expect(upkeepChurn(alone(s), b, s.turn + 1)).toBeGreaterThan(upkeepChurn(s, a, s.turn + 1) + 0.05)
  })
  it('모두 내보낸 구독 회사는 한 해쯤 지나면 벌이가 마른다', () => {
    let early = 0, late = 0, n = 0
    for (let i = 0; i < 40 && n < 8; i++) {
      const c = cfg(seedFromNumber(i + 7000))
      let s = startGame(c, policySetup('expert', c, 'consumer')).state
      while (s.phase !== 'ended' && s.turn < 30) s = tick(s, policyMonth('expert', s))
      if (s.phase !== 'running') continue
      n++
      for (let k = 1; k <= 24 && s.phase !== 'ended'; k++) {
        s = tick(s, { ...policyMonth('expert', s), letGo: s.staff.map(x => x.id), hires: [], postJob: false })
        const v = s.months[s.months.length - 1].opNet
        if (k <= 4) early += v / 4
        if (k > 18) late += v / 6
      }
    }
    expect(n).toBeGreaterThan(5)
    expect(early).toBeGreaterThan(0)
    expect(late).toBeLessThan(early * 0.2)
  })
  it('혼자 남은 대표에게 일을 나눌 동료를 고르게 하지 않는다', () => {
    let hit = 0
    for (let i = 0; i < 80 && hit < 3; i++) {
      const c = cfg(seedFromNumber(i + 900)), base = startGame(c, policySetup('balanced', c, 'consumer')).state
      for (let t = 3; t < 40; t++) {
        const s = { ...alone(base), turn: t - 1 } as GameState
        s.founder = { ...s.founder, fatigue: 90, morale: 50 }
        const e = eventsFor(s, t).find(x => x.id === 'E25')
        if (!e) continue
        hit++
        expect(e.def.choices.map(x => x.id)).toEqual(['rest', 'push'])
        expect(e.def.def).toBe('rest')
      }
    }
    expect(hit).toBeGreaterThan(0)
  })
})
