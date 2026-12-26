import { describe, expect, it } from 'vitest'
import { BREAK, Book, autoPlan, bonusOf, cancelContract, decideOffer, deferredOf, makeLead, monthBrief, payableOf, previewMonth, receivableOf, shaky, signContract, signNeed, signRoom, startGame, teamMetrics, tick, type GameState } from '../../src/engine'
import { sealNote } from '../../src/ui/components/MonthSum'
import { derive } from '../../src/ui/derive'
import { stopFor } from '../../src/ui/store'
import { logText, warnText } from '../../src/ui/text'
import { cfg, playBot, setupOf } from './helpers'

const fresh = () => startGame(cfg('CONT-0001'), setupOf()).state

describe('계약과 현금', () => {
  it('서명 전에는 매출도 현금도 0, 서명해도 그 달 현금은 늘지 않는다', () => {
    const s = fresh(), c = makeLead(s, 1, '0')
    s.contracts = [c]
    c.advancePct = 30
    const before = s.cash
    expect([deferredOf(s), receivableOf(s)]).toEqual([0, 0])
    signContract(s, c, 1, bonusOf([]))
    expect(s.cash).toBe(before)
    expect(s.schedule).toHaveLength(1)
    expect(s.schedule[0]).toMatchObject({ kind: 'advance', month: 2, amount: Math.round(c.amount * 0.3) })
  })
  it('선금은 계약금을 넘지 않는다', () => {
    const s = fresh(), m = teamMetrics(s)
    for (let i = 0; i < 60; i++) {
      const c = makeLead(s, i + 1, '0')
      c.stage = 'offer'
      decideOffer(s, c, 'advance', i + 1, m, bonusOf(['S07']))
      expect(c.advancePct).toBeLessThanOrEqual(60)
    }
  })
  it('B. 선금 받은 뒤 취소하면 한 번만 환불하고 매출은 0', () => {
    const s = fresh(), c = makeLead(s, 1, '0')
    s.contracts = [c]
    c.stage = 'signed'
    c.received = 600
    s.cash += 600
    const cash = s.cash
    const b = new Book(s, 3)
    cancelContract(s, c, 3, b)
    expect(s.cash).toBe(cash - 600)
    cancelContract(s, c, 3, b)
    expect(s.cash).toBe(cash - 600)
    expect(c.received).toBe(0)
    expect(s.months.reduce((a, m) => a + m.revenue, 0)).toBe(0)
  })
  it('매출 인식 달과 입금 달이 다르고, 인식 매출 합 = 받은 돈 + 미수금', () => {
    for (let i = 0; i < 24; i++) {
      const { end } = playBot('balanced', 500 + i)
      const main = end.closed.filter(c => c.accepted > 0)
      for (const c of main) {
        const bal = end.ledger.find(r => r.id === `${c.id}:bal`)
        if (bal) expect(bal.month).toBeGreaterThan(c.accepted)
        if (c.stage === 'closed') expect(c.received).toBe(c.amount)
      }
      const recognized = main.reduce((a, c) => a + c.amount, 0)
      const got = main.reduce((a, c) => a + c.received, 0)
      const open = end.schedule.filter(x => x.kind === 'balance' && x.contractId).reduce((a, x) => a + x.amount, 0)
      const sold = end.ledger.filter(r => r.category === 'factoring').length
      if (!sold) expect(recognized - got).toBe(open)
    }
  })
  it('결정하지 않은 제안은 저절로 서명되지 않는다', () => {
    let s = startGame(cfg('ASKM-0003'), setupOf({ founderPoints: { SALES: 15, DOMAIN: 15 } })).state
    for (let t = 1; t <= 10 && s.phase !== 'ended'; t++) s = tick(s, { month: t })
    expect(s.log.filter(l => l.kind === 'offer').length).toBeGreaterThan(0)
    expect(s.log.filter(l => l.kind === 'signed')).toHaveLength(0)
  })
})

/** 봇 판에서 제안이 와 있는 달들 */
const offered: GameState[] = []
for (let i = 0; i < 60; i++) for (const s of playBot(i % 2 ? 'expert' : 'balanced', i).states) if (s.phase !== 'ended' && s.contracts.some(c => c.stage === 'offer')) offered.push(s)
const rule = (s: GameState): GameState => ({ ...s, policies: { ...s.policies, autoSign: 'capacity' } })

describe('방침대로 대신 서명하기', () => {
  it('급여 줄 돈을 건드리는 계약에는 대신 서명하지 않고, 거절하지도 않고 남겨 둔다', () => {
    let held = 0, signed = 0
    for (const s of offered) {
      const a = tick(rule(s), { month: s.turn + 1 }), room = signRoom(s), offers = s.contracts.filter(c => c.stage === 'offer')
      const log = a.log.filter(l => l.month === a.turn), did = offers.filter(c => log.some(l => l.kind === 'signed' && l.ref === c.id)), kept = offers.filter(c => log.some(l => l.kind === 'offerHeld' && l.ref === c.id))
      signed += did.length; held += kept.length
      expect(did.reduce((q, c) => q + signNeed(s, c), 0)).toBeLessThanOrEqual(Math.max(0, room) + 2)
      for (const c of kept) { expect(log.some(l => (l.kind === 'declined' || l.kind === 'signed') && l.ref === c.id)).toBe(false); expect(logText(log.find(l => l.kind === 'offerHeld' && l.ref === c.id)!)).toContain('남겨 두었습니다') }
    }
    expect(signed).toBeGreaterThan(20)
    expect(held).toBeGreaterThan(20)
  })
  it('대신 서명한 것 때문에 그달 지급이 밀리는 일은 없다', () => {
    let n = 0
    for (const s of offered) {
      if (s.payables.length) continue
      const none = tick(rule(s), { month: s.turn + 1, offers: Object.fromEntries(s.contracts.filter(c => c.stage === 'offer').map(c => [c.id, 'decline' as const])) }), auto = tick(rule(s), { month: s.turn + 1 })
      if (none.payables.length) continue
      n++
      expect(payableOf(auto), `${s.config.seed} ${s.turn}`).toBe(0)
    }
    expect(n).toBeGreaterThan(100)
  })
  it('지급이 밀린 달에는 대신 서명하지 않는다. 위기 화면의 모자라는 돈에도 답하지 않은 제안의 비용이 들어가지 않는다', () => {
    let seen = 0
    for (const s of offered) {
      const broke = rule({ ...s, phase: 'crisis', crisisSince: s.turn, payables: [{ id: 'wage:x', category: 'wage', label: '급여', amount: 300, since: s.turn }] })
      const a = tick(broke, { month: s.turn + 1 }), offers = broke.contracts.filter(c => c.stage === 'offer')
      seen++
      expect(a.log.some(l => l.month === a.turn && l.kind === 'signed' && offers.some(c => c.id === l.ref))).toBe(false)
      const cost = (offers: Record<string, 'decline'>) => previewMonth(broke, { offers }).outs.find(x => x.key === 'direct')?.amount ?? 0
      expect(cost({})).toBe(cost(Object.fromEntries(offers.map(c => [c.id, 'decline' as const]))))
      expect(autoPlan(broke).offers).toEqual(expect.not.objectContaining(Object.fromEntries(offers.map(c => [c.id, 'sign']))))
    }
    expect(seen).toBeGreaterThan(50)
  })
  it('서명을 남겨 둔 달에는 압축도 멈춰서 직접 고르게 한다', () => {
    const s = offered.map(rule).find(x => { const a = tick(x, { month: x.turn + 1 }); return a.phase === 'running' && a.turn % 12 && a.log.some(l => l.kind === 'offerHeld' && l.month === a.turn) && monthBrief(a).offers.length })!
    const a = tick(s, { month: s.turn + 1 })
    expect(['held', 'low', 'flash', 'hr', 'quit', 'gone', 'release', 'break', 'term', 'sale']).toContain(stopFor(s, a, 'fast'))
  })
})

describe('깨질 수 있는 계약', () => {
  it('깨질 수 있는 달에는 미리 알리고, 깨졌을 때의 통장까지 단추에 적는다', () => {
    let seen = 0, worst = 0, broke = 0, calm = 0
    for (let i = 0; i < 160; i++) for (const s of playBot(i % 2 ? 'random' : 'balanced', i, { capital: 30000 }).states) {
      if (s.phase !== 'running') continue
      const list = shaky(s).filter(x => x.now), ids = ['break', 'breakHold']
      if (!list.length) { calm++; continue }
      seen++
      const b = monthBrief(s), w = b.warnings.filter(x => ids.includes(x.id))
      expect(w.length).toBe(list.length)
      for (const x of w) { expect(warnText(x)).toContain(x.id === 'break' ? `${Math.round(BREAK.p * 100)}%` : '한 번 더 보류되면'); expect(warnText(x)).not.toMatch(/[{}]|undefined|NaN/) }
      const p = previewMonth(s, {}), a = tick(s, { month: s.turn + 1 }), gone = a.log.filter(l => l.month === a.turn && l.kind === 'canceled')
      if (gone.length) { broke++; for (const l of gone) expect(w.some(x => x.p.client === l.p.client)).toBe(true) }
      if (p.worst?.refund) {
        worst++
        expect(p.worst.end).toBeLessThan(p.end)
        if (p.end >= 0 && p.worst.end < 0) expect(sealNote(p).text).toMatch(/(깨지면|어긋나면) 모자람/)
      }
    }
    expect(seen).toBeGreaterThan(10)
    expect(worst).toBeGreaterThan(5)
    expect(broke).toBeGreaterThan(3)
    expect(calm).toBeGreaterThan(1000)
  })
  it('압축 단추는 석 달을 가지만 금액은 이번 달 것임을 밝힌다', () => {
    const s = playBot('expert', 2).states[6], p = derive(s, null).next
    expect(sealNote(p, true).text).toMatch(/^이달/)
    expect(sealNote(p).text).toMatch(/^월말|모자람$/)
  })
})
