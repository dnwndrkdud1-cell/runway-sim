import { describe, expect, it } from 'vitest'
import {
  COEF, CONTACTS, betOdds, contactOf, doubtAt, effectTags, eventFor, eventOf, eventsFor, externalSchedule, metPeople, previewMonth, seedFromNumber, startGame, teamMetrics, tick,
  type GameState, type MonthPlan,
} from '../../src/engine'
import { flashDef } from '../../src/engine/events'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { cutsOf } from '../../src/ui/cuts'
import { derive, pending } from '../../src/ui/derive'
import { stopFor } from '../../src/ui/store'
import { BADGES } from '../../src/ui/badges'
import { chainText, logText, metLine } from '../../src/ui/text'
import { causalChain } from '../../src/engine/autopsy'
import { cfg, ledgerProblems, playBot } from './helpers'

/** 첫 초대장이 온 달까지 둔 판 */
function atInvite(i: number, sector: 'b2b' | 'consumer' = 'b2b'): GameState | null {
  const c = cfg(seedFromNumber(i)), t = externalSchedule(c.seed, 'normal').findIndex(id => !!id && eventOf(id).flash === 'net')
  let s = startGame(c, policySetup('expert', c, sector)).state
  while (s.turn < t - 1 && s.phase !== 'ended') s = tick(s, policyMonth('expert', s))
  return s.phase === 'running' ? s : null
}
const answer = (s: GameState, x: Record<string, string>): MonthPlan => { const p = policyMonth('expert', s); return { ...p, events: { ...p.events, ...x } } }
/** 모임에 나가 명함을 받은 판들 */
const met = (n: number, sector: 'b2b' | 'consumer' = 'b2b') => {
  const out: { s: GameState; id: string; doubt: number }[] = []
  for (let i = 0; i < 400 && out.length < n; i++) {
    const a = atInvite(i, sector), id = a && eventsFor(a).find(e => e.def.flash === 'net')?.id
    if (!a || !id) continue
    const s = tick(a, answer(a, { [id]: 'go' })), c = contactOf(s, s.turn + 1)
    if (s.phase === 'running' && c) out.push({ s, id: c.id, doubt: c.doubt! })
  }
  return out
}

describe('모임과 사기', () => {
  const list = met(60)
  it('끝까지 남은 달에만 다음 달 명함이 온다. 일찍 나오거나 쉰 달에는 아무도 오지 않는다', () => {
    let seen = 0
    for (let i = 0; i < 30; i++) {
      const s = atInvite(i)
      if (!s) continue
      const e = eventsFor(s).find(x => x.def.flash === 'net')!
      seen++
      expect(e.def.choices.map(c => c.id)).toEqual(['go', 'brief', 'home'])
      for (const [x, n] of [['go', 1], ['brief', 0], ['home', 0]] as const) { const a = tick(s, answer(s, { [e.id]: x })); if (a.phase === 'running') expect(eventsFor(a).filter(q => q.def.card).length, x).toBe(n) }
    }
    expect(seen).toBeGreaterThan(10)
  })
  it('열 사람 모두 진짜 단서 셋, 수상한 단서 셋, 결정적인 단서, 두 결말, 배울 말이 있고 사람을 특정하지 않는다', () => {
    expect(CONTACTS).toHaveLength(10)
    for (const c of CONTACTS) {
      expect([c.good.length, c.bad.length], c.id).toEqual([3, 3])
      expect(c.sure.length, c.id).toBeGreaterThan(0)
      expect(new Set([...c.good, ...c.bad, ...c.sure]).size, c.id).toBe(6 + c.sure.length)
      expect(c.real && c.fake && c.tell && c.lesson && c.headline && c.body, c.id).toBeTruthy()
      expect(JSON.stringify(c), c.id).not.toMatch(/대학|나이|여자|남자|외국인|출신|장애/)
      for (const sector of ['b2b', 'consumer'] as const) for (const x of flashDef(eventFor(c.id, sector), { ...list[0].s, sector } as GameState).choices) if (x.bet) {
        expect(x.bet.win.length, `${c.id}/${x.id} ${sector}`).toBeGreaterThan(0)
        for (const t of effectTags([...x.effects, ...x.bet.win, ...x.bet.lose])) expect(t.text, c.id).not.toMatch(/undefined|NaN/)
      }
    }
  })
  it('단서 셋 가운데 수상한 것의 수가 확률을 정하고, 화면의 표가 그 값이다', () => {
    const n = [0, 0, 0, 0], real = [0, 0, 0, 0]
    let sure = 0
    for (const { s, id, doubt } of list) {
      const c = contactOf(s, s.turn + 1)!, def = CONTACTS.find(x => x.id === id)!
      expect(c.clues).toHaveLength(3)
      expect(new Set(c.clues).size).toBe(3)
      const loud = c.clues!.filter(x => def.sure.includes(x)).length
      expect(c.clues!.filter(x => def.bad.includes(x)).length + loud).toBe(doubt)
      expect(c.clues!.filter(x => def.good.includes(x)).length).toBe(3 - doubt)
      for (const x of c.def.choices) if (x.bet) expect(betOdds(x.bet, s, teamMetrics(s))).toBe(COEF.net.odds[doubt])
      // 돈이나 팀이 달라도 같은 사람, 같은 단서다
      expect(contactOf({ ...s, cash: 3, reputation: 99, docs: 0 }, s.turn + 1)!.clues).toEqual(c.clues)
      n[doubt]++
      if (tick(s, answer(s, { [id]: 'pass' })).phase !== 'ended') { const z = tick(tick(s, answer(s, { [id]: 'pass' })), policyMonth('expert', tick(s, answer(s, { [id]: 'pass' })))); const hit = z.bets.find(b => b.id === id)?.hit; if (hit) real[doubt]++; /* 상품권이나 개인 계좌처럼 결정적인 단서는 진짜인 사람에게서 나오지 않는다 */ if (loud) { sure++; expect(hit, id).toBe(false) } }
    }
    expect(n.every(v => v > 0)).toBe(true)
    expect(sure).toBeGreaterThan(3)
    expect(real[0] / n[0]).toBeGreaterThan(real[3] / n[3])
  })
  it('다섯 해 동안 수상한 정도가 고루 섞여, 끝까지 모임에 나간 판은 거의 모두 사기꾼을 한 번은 만난다', () => {
    let safe = 0
    for (let i = 0; i < 200; i++) {
      const seed = seedFromNumber(i), d = [0, 1, 2, 3, 4].map(y => doubtAt(seed, y * 12 + 4))
      for (const k of [0, 1, 2, 3]) expect(d, seed).toContain(k)
      safe += d.reduce((a, k) => a * COEF.net.odds[k], 1)
    }
    expect(safe / 200).toBeLessThan(0.03)
  })
  it('믿었는데 사기면 보낸 돈만 사라지고, 다음 달에 할 일이 온다. 확인했다면 돈은 그대로다', () => {
    let scam = 0, real = 0
    for (const { s, id } of list) {
      const t = s.turn + 1, go = (x: string) => { const a = tick(s, answer(s, { [id]: x })); return { a, z: tick(a, policyMonth('expert', a)) } }
      const trust = go('trust'), check = go('check'), pass = go('pass')
      if ([trust, check, pass].some(x => x.a.phase !== 'running' || x.z.phase !== 'running')) continue
      const fee = trust.a.ledger.filter(r => r.id.startsWith(`ev:${id}:${t}:`)).reduce((v, r) => v + r.out, 0), hit = trust.z.bets.find(b => b.id === id)!.hit
      expect(fee).toBeGreaterThan(0)
      expect(check.a.ledger.some(r => r.id.startsWith(`ev:${id}:${t}:`))).toBe(false)
      const kind = (x: GameState) => x.log.find(l => l.month === t + 1 && l.p.id === id && /^(net|scam)/.test(l.kind))!
      expect(kind(trust.z).kind).toBe(hit ? 'netWon' : 'scammed')
      expect(kind(check.z).kind).toBe(hit ? 'netWon' : 'scamSeen')
      expect(kind(pass.z).kind).toBe(hit ? 'netMissed' : 'scamGone')
      for (const x of [trust, check, pass]) { expect(ledgerProblems(x.z)).toEqual([]); expect(logText(kind(x.z))).not.toMatch(/undefined|NaN|\{/) }
      const later = (x: GameState) => x.ledger.filter(r => r.id.startsWith(`ev:${id}:end:${t + 1}:`)).reduce((v, r) => v + r.out, 0)
      if (hit) { real++; expect(later(check.z)).toBeGreaterThan(0); continue }
      scam++
      expect(later(trust.z) + later(check.z)).toBe(0)
      expect(trust.z.flags.scamLoss).toBe(fee)
      expect(metPeople(trust.z)).toMatchObject({ met: 1, real: 0, scams: 1, lost: fee, dodged: 0 })
      expect(metPeople(check.z)).toMatchObject({ scams: 0, dodged: 1 })
      expect(metLine(metPeople(trust.z))).toContain('사기당함 1')
      const after = eventsFor(trust.z).find(e => e.id === 'E45')!
      expect(after.def.choices).toHaveLength(3)
      expect(eventsFor(check.z).some(e => e.id === 'E45')).toBe(false)
      // 신고해서 되찾는 돈은 잃은 돈을 넘지 않는다
      const back = after.def.choices.flatMap(c => c.bet?.win ?? []).find(e => e.k === 'gain') as { v: number }
      expect(back.v).toBeLessThanOrEqual(fee)
      expect(chainText('scammed', causalChain(trust.z).find(c => c.kind === 'scammed')!.p)).toContain('사기당했습니다')
      expect(cutsOf(trust.z, 1).some(c => c.kind === 'scam')).toBe(true)
      expect(cutsOf(check.z, 1).some(c => c.kind === 'safe')).toBe(true)
      expect(BADGES.find(b => b.id === 'sharp')!.got(check.z)).toBe(true)
      expect(BADGES.find(b => b.id === 'sharp')!.got(trust.z)).toBe(false)
    }
    expect(scam).toBeGreaterThan(8)
    expect(real).toBeGreaterThan(8)
  }, 120_000)
  it('예상 화면은 진짜인지 미리 알려 주지 않고, 모든 속도가 멈춰 직접 답하게 한다', () => {
    for (const { s, id } of list.slice(0, 12)) {
      const a = tick(s, answer(s, { [id]: 'trust' }))
      if (a.phase !== 'running') continue
      const plan = policyMonth('expert', a), as = (p: number) => previewMonth({ ...a, bets: a.bets.map(b => (b.id === id ? { ...b, p } : b)) }, plan).end
      expect(as(0)).toBe(as(1))
      expect(pending(derive(s, null), null, true)).toContain(`ev-${id}`)
      expect(cutsOf(s, 0).some(c => c.kind === 'card')).toBe(true)
      if (s.turn % 12) for (const pace of ['fast', 'standard', 'hardcore'] as const) expect(['net', 'term', 'sale', 'low', 'gone', 'release', 'break', 'crisis']).toContain(stopFor({ ...s, turn: s.turn - 1 } as GameState, s, pace))
    }
  })
  it('걸어 보는 답의 결과는 모두 끝나기 전에 온다. 마지막 달에는 사기 뒷수습을 묻지 않는다', () => {
    let late = 0, end = 0
    for (let i = 0; i < 60; i++) {
      const c = { ...cfg(seedFromNumber(i + 20)), capital: 30000 as const }
      let s = startGame(c, policySetup('expert', c, 'b2b')).state
      while (s.phase !== 'ended') {
        const t = s.turn + 1, now = eventsFor(s), x: Record<string, string> = {}
        for (const e of now) {
          for (const k of e.def.choices) if (k.bet) expect(t + k.bet.due, `${e.id} ${t}`).toBeLessThanOrEqual(60)
          if (e.def.card) x[e.id] = 'trust'
          if (e.id === 'E45') { x[e.id] = 'report'; if (t >= 58) late++; expect(t).toBeLessThan(60) }
        }
        if (t === 60 && s.flags.scamAt === 59) end++
        s = tick(s, answer(s, x))
      }
      // 신고한 일은 결과를 들은 채로 끝난다
      if (s.turn >= 60) expect(s.bets.filter(b => b.id === 'E45' && b.hit === undefined)).toHaveLength(0)
    }
    expect(late).toBeGreaterThan(2); expect(end).toBeGreaterThan(0)
  })
  it('한 판에서 같은 사람을 두 번 만나지 않고, 봇이 끝까지 둬도 장부가 맞는다', () => {
    let people = 0, scams = 0
    for (let i = 0; i < 40; i++) {
      const { end } = playBot(i % 2 ? 'expert' : 'random', i), ids = end.bets.filter(b => eventOf(b.id).card).map(b => b.id)
      expect(new Set(ids).size).toBe(ids.length)
      people += ids.length
      scams += metPeople(end).scams
      expect(ledgerProblems(end)).toEqual([])
    }
    expect(people).toBeGreaterThan(20)
    expect(scams).toBeGreaterThan(0)
  }, 120_000)
})
