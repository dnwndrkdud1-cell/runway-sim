import { describe, expect, it } from 'vitest'
import {
  HR_PICKS, ROLES, STORM, UNANSWERED, advanceChance, available, betOdds, eventOf, fixedCosts, haggleOdds, hrOf, lastOf, leaveOf, monthBrief, oddsNow, payableOf, previewMonth, seedFromNumber, startGame, stormDef, suggestAlloc, floorOf, currentNeed, teamMetrics, tick, walkChance,
  type GameState, type MonthPlan,
} from '../../src/engine'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { Book, cloneState, forecast, scoutAnswers, settleOf } from '../../src/engine'
import { riskOf, sealNote } from '../../src/ui/components/MonthSum'
import { derive, leaving, recommend, stayOf } from '../../src/ui/derive'
import { warnText, won } from '../../src/ui/text'
import { alloc, playBot, until, wild } from './helpers'

/** 화면에 적은 말이 실제로 일어나는 일과 같은가. 2.0 검수에서 어긋났던 것들을 지킨다. */
const runs = Array.from({ length: 16 }, (_, i) => playBot((['random', 'balanced', 'expert'] as const)[i % 3], i, wild(seedFromNumber(i), { difficulty: i % 4 === 3 ? 'hard' : 'normal' })))
const each = (f: (s: GameState, plan: MonthPlan, next: GameState) => void) => runs.forEach(r => r.run.plans.forEach((p, i) => f(r.states[i], p, r.states[i + 1])))

describe('적힌 확률', () => {
  it('걸어 본 답은 화면에 적힌 확률 그대로 굴린다. 함께 고른 다른 답이 바꾸지 않는다', () => {
    let n = 0
    each((s, plan, next) => {
      const o = oddsNow(s, plan), events = monthBrief(s).events
      for (const b of next.bets) if (b.month === next.turn) {
        const inst = events.find(e => e.id === b.id)!, bet = inst.def.choices.find(c => c.id === b.choice)!.bet!
        expect(b.p).toBe(betOdds(bet, o.s, o.m, !!inst.def.card))
        n++
      }
    })
    expect(n).toBeGreaterThan(40)
  })
  it('선금 요구와 더 부르기도 고르기 전의 회사로 굴린다', () => {
    let ask = 0, call = 0
    each((s, plan, next) => {
      const o = oddsNow(s, plan)
      for (const l of next.log) if (l.month === next.turn) {
        // 이미 받은 계약의 선금을 다시 이야기하는 사건도 같은 글을 쓰므로, 이번 달 제안에 답한 것만 본다
        if ((l.kind === 'advanceWon' || l.kind === 'advanceNo') && plan.offers?.[String(l.ref)] === 'advance') { expect(l.p.p).toBe(Math.round(advanceChance(o.s, o.m, o.b) * 100)); ask++ }
        if (l.kind === 'haggled' || l.kind === 'haggleLost') { expect(l.p.p).toBe(Math.round(haggleOdds(s, plan.haggle![String(l.ref)]) * 100)); call++ }
      }
    })
    expect(ask).toBeGreaterThan(40)
    expect(call).toBeGreaterThan(20)
  })
  it('선금을 요구했을 때 고객이 떠난 비율은 적힌 확률과 비슷하다', () => {
    let want = 0, gone = 0, n = 0
    for (let i = 20; i < 60; i++) { const r = playBot('expert', i, wild(seedFromNumber(i))); r.run.plans.forEach((p, k) => { const s = r.states[k], o = oddsNow(s, p); for (const id in p.offers) if (p.offers[id] === 'advance' && s.contracts.some(c => c.id === id && c.stage === 'offer')) { n++; want += walkChance(o.s, o.m, o.b); if (r.states[k + 1].log.some(l => l.kind === 'advanceLost' && l.ref === id)) gone++ } }) }
    expect(n).toBeGreaterThan(300)
    expect(Math.abs(gone - want) / n).toBeLessThan(0.03)
  })
})

describe('떠나는 사람', () => {
  // 사람이 떠나는 달은 드물어 판을 더 둔다
  const many = Array.from({ length: 48 }, (_, i) => playBot(i % 2 ? 'random' : 'balanced', i, wild(seedFromNumber(200 + i))))
  it('떠날 수 있는 사람의 퇴직 정산은 나쁜 달의 바닥에 들어가고, 위기 서류와 단추가 까닭을 말한다', () => {
    let left = 0, crisis = 0
    for (const r of many) r.run.plans.forEach((plan, k) => {
      const s = r.states[k], next = r.states[k + 1]
      const gone = next.log.filter(l => l.month === next.turn && (l.kind === 'quit' || l.kind === 'scouted') && Number(l.p.cost) > 0)
      if (!gone.length || next.phase === 'ended') return
      const p = previewMonth(s, plan)
      for (const l of gone) expect(p.worst?.quit?.who).toContain(l.p.who)
      expect(p.worst!.quit!.cost).toBeGreaterThanOrEqual(gone.reduce((a, l) => a + Number(l.p.cost), 0) - 20) // 같은 달의 급여 조정만큼만 다르다
      expect(riskOf(p)).toContain(`퇴직 정산 ${won(p.worst!.quit!.cost)}을 주면`)
      if (p.end < 0) expect(sealNote(p).text).toMatch(/모자람\n(떠나면|어긋나면) /)
      left++
      if (s.phase === 'crisis') crisis++
    })
    expect(left).toBeGreaterThan(20)
    expect(crisis).toBeGreaterThan(3)
  })
  it('장애와 협상 말고 어긋난 일만 있던 달은 적힌 바닥보다 더 나빠지지 않는다', () => {
    const known = ['payDelay', 'canceled', 'late', 'quit', 'scouted'], other = ['incident', 'claimNo', 'advanceLost', 'advanceNo', 'haggleLost', 'offerNo', 'duelLost', 'duelWon', 'maintainEnd', 'loanNo', 'betLost']
    let n = 0, below = 0
    each((s, plan, next) => {
      const now = next.log.filter(l => l.month === next.turn).map(l => l.kind)
      if (!now.some(k => known.includes(k)) || now.some(k => other.includes(k)) || next.saas.paid) return
      const p = previewMonth(s, plan)
      n++
      if (available(next) - payableOf(next) < (p.worst?.end ?? p.end) - 60) below++
    })
    expect(n).toBeGreaterThan(80)
    expect(below / n).toBeLessThan(0.05)
  })
  it('사람 서류에 적힌 확률만큼 떠나고, 적힌 정산만큼 나간다', () => {
    let want = 0, gone = 0, n = 0, zero = 0
    for (const r of many) {
      r.run.plans.forEach((p, k) => {
        const s = r.states[k], next = r.states[k + 1]
        if (!s.turn || !s.staff.some(x => x.warned === s.turn)) return
        const d = derive(s, p)
        for (const x of s.staff) {
          const v = leaving(d, x), l = next.log.find(q => q.month === next.turn && q.kind === 'quit' && q.p.who === x.alias)
          if (!v) { expect(l).toBeUndefined(); continue }
          n++
          want += v.pct / 100
          if (!v.pct) zero++
          if (l) { gone++; expect(Math.abs(Number(l.p.cost) - v.cost)).toBeLessThanOrEqual(20) }
        }
      })
    }
    expect(n).toBeGreaterThan(200)
    expect(zero).toBeGreaterThan(0)
    expect(Math.abs(gone - want) / n).toBeLessThan(0.05)
  })
  it('경고에는 떠날 때 나갈 돈이 적힌다', () => {
    let n = 0
    each(s => { for (const w of monthBrief(s).warnings) if (w.id === 'quit') { const p = s.staff.find(x => x.alias === w.p.who)!; if (settleOf(p, 1)) { expect(warnText(w)).toContain(won(settleOf(p, 1))); n++ } } })
    expect(n).toBeGreaterThan(20)
  })
})

describe('다음 달의 예상', () => {
  it('납기를 넘긴 계약의 직접비를 한 달에 몰아 넣지 않는다. 그달이 되면 예상과 비슷하다', () => {
    const was: number[] = [], now: number[] = []
    each((s, plan, next) => {
      if (next.phase === 'ended' || !next.contracts.some(c => c.stage === 'signed' && c.due <= next.turn)) return
      const p = previewMonth(s, plan), then = derive(next, null).next, shift = available(next) - payableOf(next) - p.end
      if (then.month !== p.points[1]?.month) return
      was.push(Math.abs(forecast(p.after, 5).points[0].base + shift - then.end))
      now.push(Math.abs(p.points[1].base + shift - then.end))
    })
    const mid = (a: number[], q = 0.5) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * q)]
    expect(now.length).toBeGreaterThan(150)
    expect(mid(now)).toBeLessThan(mid(was) * 0.7)
    expect(mid(now)).toBeLessThan(400)
  })
})

describe('비법의 약속', () => {
  it('인사 시즌에 고른 세단기도 그달부터 듣는다', () => {
    const s = until('balanced', x => !!hrOf(x)?.items.some(i => i.scout && leaveOf(i, 'keep', 0) > 0.2)), hr = hrOf(s)!
    let left = 0
    for (let i = 0; i < 30; i++) for (const relics of [[], [{ id: 'K11', month: s.turn + 1 }]]) {
      const c = cloneState({ ...s, config: { ...s.config, seed: seedFromNumber(i) }, relics }), n = c.staff.length
      scoutAnswers(c, s.turn + 1, hr, {}, new Book(c, s.turn + 1), 0)
      if (relics.length) expect(c.staff).toHaveLength(n); else left += n - c.staff.length
    }
    expect(left).toBeGreaterThan(2)
  })
  it('사직서 세단기를 가지면 스카우트 제의가 와도, 급여를 묶어도 떠날 확률이 0이다', () => {
    const s = until('balanced', x => !!hrOf(x)?.items.some(i => i.scout)), kept: GameState = { ...s, relics: [...s.relics, { id: 'K11', month: 1 }] }
    expect(hrOf(s)!.items.some(i => i.scout && leaveOf(i, 'keep', 0) > 0)).toBe(true)
    for (const i of hrOf(kept)!.items) for (const x of HR_PICKS) for (const raise of [0, 3, 6]) expect(leaveOf(i, x, raise)).toBe(0)
  })
})

describe('역할', () => {
  it('추천은 아무도 잘하지 못하는 역할도 비워 두지 않는다', () => {
    let n = 0, was = 0, now = 0
    each(s => {
      if (s.staff.length < 2 || s.turn % 3) return
      const m = teamMetrics(s), people = [s.founder, ...s.staff].map(p => ({ id: p.id, founder: p.founder, skills: p.skills })), need = currentNeed(s, m)
      const at = (al: Record<string, ReturnType<typeof alloc>>) => { const c = teamMetrics({ ...s, founder: { ...s.founder, alloc: al.founder }, staff: s.staff.map(p => ({ ...p, alloc: al[p.id] })) }).coverage; return Math.min(...ROLES.filter(r => need[r] > 0.5).map(r => c[r])) }
      n++
      if (at(suggestAlloc(s, people, need)) < 12) was++
      if (at(suggestAlloc(s, people, need, floorOf(s.config))) < 12) now++
    })
    expect(n).toBeGreaterThan(100)
    expect(was / n).toBeGreaterThan(0.1) // 바닥이 없던 추천은 자주 비웠다
    expect(now / n).toBeLessThan(0.05) // 사람이 너무 모자라 어디서도 덜어 올 수 없는 회사만 남는다
  })
  it('손으로 바꾼 사람은 석 달 동안 서로 돕기가 되돌리지 않는다', () => {
    const s = until('balanced', x => x.staff.length >= 2 && x.turn > 12 && x.phase === 'running' && x.policies.flex && !x.staff.some(p => p.post) && ROLES.some(r => teamMetrics(x).coverage[r] < 50))
    const who = s.staff[0].id, mine = alloc(10, 10, 10, 40, 20, 10), see = (x: GameState) => x.staff.find(p => p.id === who)?.alloc
    let a = tick(s, { month: s.turn + 1, alloc: { [who]: mine } })
    for (let i = 0; i < 2 && see(a); i++) { expect(see(a)).toEqual(mine); a = tick(a, { month: a.turn + 1 }) }
    if (see(a)) expect(see(a)).toEqual(mine)
  })
})

describe('돈에 대한 말', () => {
  it('동아줄은 받을 돈을 다 받아도 밀린 돈과 고정비를 못 치를 때만 내려온다', () => {
    let n = 0
    each(s => {
      const b = monthBrief(s)
      if (!b.events.some(e => e.def.rope)) return
      n++
      const due = s.schedule.reduce((a, x) => a + (x.month <= b.month && x.kind !== 'grant' ? x.amount : 0), 0)
      expect(available(s) + due).toBeLessThan(fixedCosts(s, b.month).total + payableOf(s))
    })
    expect(n).toBeGreaterThan(8)
  })
  it('값이 한도에 걸려도 답끼리의 비율은 그대로다. 비싼 답은 언제나 비싸다', () => {
    const cost = (id: string, s: GameState, t: number) => Object.fromEntries(stormDef(eventOf(id), s, t).choices.map(c => [c.id, { now: c.effects.reduce((a, e) => a + (e.k === 'cost' ? e.v : 0), 0), lose: (c.bet?.lose ?? []).reduce((a, e) => a + (e.k === 'cost' ? e.v : 0), 0) }]))
    let n = 0
    each(s => {
      const t = s.turn + 1
      if (!monthBrief(s).storm) return
      n++
      const home = cost('B07', s, t), tax = cost('B09', s, t), sue = cost('B10', s, t)
      expect(home.stay.now).toBeGreaterThan(home.move.now)
      expect(home.move.now).toBeGreaterThan(home.small.now)
      expect(tax.argue.now + tax.argue.lose).toBeGreaterThan(tax.pay.now)
      expect(sue.ignore.lose).toBeGreaterThan(sue.pro.now)
    })
    expect(n).toBeGreaterThan(40)
  })
  it('아직 고르지 않은 답의 값은 월말 예상에 몰래 넣지 않는다', () => {
    let n = 0
    each(s => {
      const e = monthBrief(s).events.find(x => !x.noop && x.def.flash === 'blow')
      if (!e) return
      const end = (v: string) => previewMonth(s, { events: { [e.id]: v } }).end, wait = previewMonth(s, { events: { [e.id]: UNANSWERED } })
      expect(wait.asks).toBe(1)
      for (const c of e.def.choices) { const now = c.effects.reduce((a, x) => a + (x.k === 'cost' ? x.v : 0), 0); if (now && c.effects.every(x => x.k === 'cost')) { expect(wait.end - end(c.id)).toBe(now); n++ } }
    })
    expect(n).toBeGreaterThan(10)
  })
  it('버틸 달은 통장을 고정비로 나눈 값이라, 답을 고르기 전과 뒤에 말이 뒤집히지 않는다', () => {
    each(s => {
      const d = derive(s, null)
      if (s.payables.length) { expect(d.stay.months).toBe(0); return }
      if (d.stay.short.endsWith('모자람')) { expect(d.next.points[d.stay.months].base).toBeLessThan(0); return }
      const n = available(s) / fixedCosts(s).total
      expect(d.stay.short).toBe(n >= lastOf(s.config) - s.turn ? '끝까지 버팀' : n > 24 ? '24개월 넘게' : `${n.toFixed(1)}개월 버팀`)
    })
  })
  it('열두 달 판의 마지막 달에는 그 뒤를 걱정하지 않는다', () => {
    const c = wild('LAST-0012', { months: 12 }), setup = policySetup('expert', c, 'b2b')
    let s = startGame(c, setup).state
    while (s.phase !== 'ended' && s.turn < 11) s = tick(s, policyMonth('expert', s))
    if (s.phase !== 'ended') {
      expect(previewMonth(s, {}).points.map(p => p.month)).toEqual([12])
      expect(stayOf(s, previewMonth(s, {}), fixedCosts(s).total).line).not.toContain('1' + '6개월차')
    }
  })
})

it('추천 단추는 옛 판에서는 그때 하던 대로 둔다', () => {
  const s = playBot('expert', 3).states[14]
  expect(floorOf(s.config)).toBe(0)
  expect(Object.keys(recommend(s))).toContain('founder')
  expect(STORM.pay).toBeLessThan(1)
})
