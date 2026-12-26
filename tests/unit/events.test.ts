import { describe, expect, it } from 'vitest'
import { EVENTS, effectTags, eventsFor, monthBrief, tick, type GameState } from '../../src/engine'
import { autoPlan } from '../../src/engine/auto'
import { cfg, hire, ledgerProblems, playBot, setupOf } from './helpers'
import { startGame } from '../../src/engine'

/** 지급 연기 요청(E19)이 걸린 상태를 실제 플레이에서 찾는다 */
function findE19(): { s: GameState; cid: string; amount: number; rest: number }[] {
  const out: { s: GameState; cid: string; amount: number; rest: number }[] = []
  for (let i = 0; i < 60 && out.length < 6; i++) {
    for (const s of playBot('balanced', i).states) {
      if (s.phase === 'ended') continue
      const e = eventsFor(s).find(x => x.id === 'E19')
      if (!e) continue
      const due = s.schedule.filter(x => x.contractId === e.contractId && x.kind === 'balance' && x.month === s.turn + 1).sort((a, b) => b.amount - a.amount)
      if (due.length > 1) continue // 같은 달에 두 건이 겹치면 나머지 한 건은 따로 미뤄질 수 있어 비교에서 뺀다
      out.push({ s, cid: e.contractId!, amount: due[0].amount, rest: 0 })
      break
    }
  }
  return out
}
const got = (s: GameState, cid: string, month: number) => s.ledger.filter(r => r.month === month && r.ref === cid && r.in > 0).reduce((a, r) => a + r.in, 0)

describe('사건', () => {
  it('45건, 외부 23 + 내부 22, 선택지 2~4개, 기본값이 실제 선택지에 있다', () => {
    expect(EVENTS.length).toBe(45)
    expect(EVENTS.filter(e => e.scope === 'external').length).toBe(23)
    for (const e of EVENTS) {
      expect(e.choices.length, e.id).toBeGreaterThanOrEqual(2)
      expect(e.choices.length, e.id).toBeLessThanOrEqual(4)
      expect(e.choices.some(c => c.id === e.def), e.id).toBe(true)
      for (const c of e.choices) for (const t of effectTags(c.effects)) expect(t.text, `${e.id}/${c.id}`).not.toMatch(/undefined|NaN/)
    }
  })

  it('지급 연기 협의는 그달 입금에 바로 반영된다: 절반, 한 달 연기, 거절', () => {
    const list = findE19()
    expect(list.length).toBeGreaterThan(2)
    for (const { s, cid, amount } of list) {
      const t = s.turn + 1, plan = autoPlan(s)
      const split = tick(s, { ...plan, events: { ...plan.events, E19: 'split' } })
      expect(got(split, cid, t)).toBe(Math.floor(amount / 2))
      expect(split.schedule.filter(x => x.contractId === cid && x.kind === 'balance' && x.month === t + 1).reduce((a, x) => a + x.amount, 0)).toBe(amount - Math.floor(amount / 2))
      const agree = tick(s, { ...plan, events: { ...plan.events, E19: 'agree' } })
      expect(got(agree, cid, t)).toBe(0)
      expect(agree.schedule.some(x => x.contractId === cid && x.month === t + 1 && x.amount === amount)).toBe(true)
      const claim = tick(s, { ...plan, events: { ...plan.events, E19: 'claim' } })
      expect([0, amount]).toContain(got(claim, cid, t))
      for (const x of [split, agree, claim]) expect(ledgerProblems(x)).toEqual([])
    }
  })

  it('같은 일이 다시 오면 다른 말로 온다', () => {
    const many = EVENTS.filter(e => e.heads)
    expect(many.length).toBeGreaterThan(10)
    for (const e of many) expect(new Set([e.headline, ...e.heads!]).size, e.id).toBe(e.heads!.length + 1)
    const { states } = playBot('balanced', 4), s = states[20], had = (n: number): GameState => ({ ...s, eventHistory: [...s.eventHistory.filter(h => h.id !== 'E19'), ...Array.from({ length: n }, (_, k) => ({ month: k + 1, id: 'E19', choice: 'wait' }))] })
    const e19 = EVENTS.find(e => e.id === 'E19')!, all = [e19.headline, ...e19.heads!]
    let seen = 0
    for (let n = 0; n < 6; n++) for (let t = s.turn + 1; t < s.turn + 40; t++) { const e = eventsFor({ ...had(n), flags: {} }, t).find(x => x.id === 'E19'); if (e) { seen++; expect(e.def.headline).toBe(all[n % all.length]) } }
    expect(seen).toBeGreaterThan(0)
  })
  it('우리와 상관없는 사건은 이유를 남기고 다른 사건으로 바꾸지 않는다', () => {
    let seen = 0
    for (let i = 0; i < 30; i++) for (const h of playBot('balanced', i).end.eventHistory) if (h.noop) { seen++; expect(h.choice).toBe('') }
    expect(seen).toBeGreaterThan(5)
  })

  it('면접과 샘플은 대표의 첫 달 시간만 쓰고 최대 1주(25%)를 넘지 않는다', () => {
    const ids = ['RN-001@1', 'RN-101@1', 'RN-201@1']
    const free = startGame(cfg(), setupOf({ hires: hire(ids[0]) })).state
    const busy = startGame(cfg(), setupOf({ hires: hire(ids[0]), interviews: ids, samples: ids.slice(0, 2) })).state
    expect(free.founder.setup).toBe(0)
    expect(busy.founder.setup).toBeCloseTo(1, 9)
    const a = tick(free, { month: 1 }), b = tick(busy, { month: 1 })
    expect(b.founder.setup).toBe(0)
    expect(b.cash).toBe(a.cash)
    expect(b.staff[0].skills).toEqual(a.staff[0].skills) // 면접했다고 능력이 오르지 않는다
  })

  it('안건이 없는 달에도 진행되고, 안건은 화면과 엔진이 같은 함수로 계산한다', () => {
    const { states } = playBot('expert', 3)
    for (const s of states.slice(0, 20)) if (s.phase !== 'ended') { const b = monthBrief(s); expect(b.month).toBe(s.turn + 1); expect(b.events.length).toBeLessThanOrEqual(2) }
  })
})
