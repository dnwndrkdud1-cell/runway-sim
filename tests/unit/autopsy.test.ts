import { describe, expect, it } from 'vitest'
import { aheadOf, analyze, branch, causalChain, decisionPoints, digest, resolveCandidate, finishFull, knownThen, replay, replayFull, runway, type Autopsy, type GameState, type Run } from '../../src/engine'
import { chainText, endingText, logText, whyText } from '../../src/ui/text'
import { playBot } from './helpers'

const run = (r: Run, end: GameState, o = { max: 30, luck: 6 }): Autopsy => { const it = analyze(r, end, o); for (;;) { const x = it.next(); if (x.done) return x.value } }

describe('부검과 되감기', () => {
  it('보고한 결과는 그 결정 하나만 바꿔 다시 계산한 값과 같다', () => {
    for (const [id, i] of [['random', 2], ['balanced', 5], ['balanced', 11]] as const) {
      const { run: r, end } = playBot(id, i), before = JSON.stringify(r)
      const a = run(r, end)
      expect(a.all.length).toBeGreaterThan(5)
      for (const x of [...a.worst, ...a.best]) {
        const f = replayFull(branch(r, x.point.change)), g = finishFull(f.run, f.state)
        expect(g.state.turn).toBe(x.month)
        expect(g.state.cash).toBe(x.finalCash)
        // 저장해 둔 되감기 판을 나중에 다시 열어도 같다
        expect(digest(replay(g.run))).toBe(digest(g.state))
      }
      expect(JSON.stringify(r)).toBe(before) // 원래 판은 그대로
      const people = (k: string) => ['hire', 'swap', 'staff'].includes(k)
      for (let k = 1; k < a.worst.length; k++) if (people(a.worst[k - 1].point.kind) === people(a.worst[k].point.kind)) expect(a.worst[k - 1].gain).toBeGreaterThanOrEqual(a.worst[k].gain)
      // 사람을 바꾸는 경우는 한 건까지, 맨 뒤에만 적는다
      for (const list of [a.worst, a.best]) { const at = list.map(x => people(x.point.kind)); expect(at.filter(Boolean).length).toBeLessThanOrEqual(1); if (at.includes(true)) expect(at[at.length - 1]).toBe(true) }
      expect(a.luck!.runs.length).toBe(6)
    }
  })

  it('갈림길 뒤에 처음 보는 제안을 받은 판도 저장용 계획만으로 똑같이 되살아난다', () => {
    let extra = 0
    for (let i = 0; i < 12; i++) {
      const { run: r } = playBot('balanced', i)
      const b = branch(r, { setup: { side: 'none', founderPay: 150 } })
      const f = replayFull(b)
      expect(digest(f.state)).toBe(digest(replay(b)))
      expect(digest(replay(f.run))).toBe(digest(f.state))
      extra += f.run.plans.reduce((n, p, k) => n + Object.keys(p.offers ?? {}).length - Object.keys(b.plans[k].offers ?? {}).length, 0)
    }
    expect(extra).toBeGreaterThan(0)
  })

  it('원인 사슬은 돈과 일정만 말하고 사람 이름을 적지 않는다', () => {
    for (const id of ['random', 'balanced', 'expert'] as const) for (let i = 0; i < 25; i++) {
      const { end } = playBot(id, i), chain = causalChain(end)
      expect(chain.length).toBeGreaterThanOrEqual(3)
      const names = [...end.staff.map(p => p.alias), ...end.alumni.map(a => a.alias)]
      for (let k = 0; k < chain.length; k++) {
        const t = chainText(chain[k].kind, chain[k].p)
        expect(t).not.toMatch(/[{}]|undefined|NaN|탓|무능/)
        for (const n of names) expect(t).not.toContain(`${n}님`)
        if (k) expect(chain[k].month).toBeGreaterThanOrEqual(chain[k - 1].month)
      }
    }
  })

  it('갈린 이유로 적은 금액은 같은 달까지의 장부 차이와 맞는다', () => {
    for (const [id, i] of [['random', 4], ['balanced', 8], ['expert', 3]] as const) {
      const { run: r, end } = playBot(id, i), a = run(r, end, { max: 24, luck: 0 })
      for (const x of a.all) {
        const f = replayFull(branch(r, x.point.change)), g = finishFull(f.run, f.state).state, n = x.why.until
        expect(n).toBe(Math.min(end.turn, g.turn))
        const diff = g.months[n - 1].closing - end.months[n - 1].closing, told = x.why.gaps.reduce((s, k) => s + k.amount, 0)
        expect(Math.abs(diff - told)).toBeLessThan(450) // 50만원이 안 되는 항목은 적지 않는다
        expect(whyText(x.why)).not.toMatch(/[{}]|undefined|NaN/)
      }
    }
  })

  it('조기회수로 넘긴 잔금을 나중에 들어온 돈으로 적지 않는다', () => {
    let sold = 0, paid = 0
    for (let i = 0; i < 60; i++) {
      const { end } = playBot('balanced', i), w = causalChain(end).find(c => c.kind === 'firstWin')
      if (!w) continue
      const ref = end.log.find(l => l.kind === 'accepted' && l.month === w.month && l.p.client === w.p.client)!.ref, row = end.ledger.find(l => l.id === `${ref}:bal`)
      if (w.p.how === 'paid') { paid++; expect(row!.month).toBe(w.p.pay) } else expect(row).toBeUndefined()
      if (w.p.how === 'sold') sold++
    }
    expect(paid).toBeGreaterThan(5)
    expect(sold).toBeGreaterThan(0)
  })

  it('같은 직무의 두 사람을 견주지 않는다', () => {
    for (let i = 0; i < 10; i++) {
      const { run: r, end } = playBot('random', i)
      for (const p of decisionPoints(r, end)) if (p.kind === 'swap') { const [, a, b] = p.id.split(':'); expect(resolveCandidate(a)!.archetypeId).not.toBe(resolveCandidate(b)!.archetypeId) }
    }
  })

  it('기록과 결말의 문장에 빈칸이 없고 숫자와 어긋나지 않는다', () => {
    for (const id of ['random', 'balanced', 'expert'] as const) for (let i = 0; i < 40; i++) {
      const { end } = playBot(id, i), e = endingText(end)
      for (const l of end.log) expect(logText(l), l.kind).not.toMatch(/[{}]|undefined|NaN| \.|  /)
      for (const t of [e.line, e.lesson]) expect(t, end.outcome!.ending).not.toMatch(/[{}]|undefined|NaN/)
      if (end.outcome!.ending === 'bootstrap' && end.outcome!.netCash < 0) expect(e.line).not.toContain('고객이 회사를 지탱')
      if (end.outcome!.ending === 'insolvent' && end.outcome!.netCash < -end.outcome!.totalRevenue) expect(e.lesson).not.toContain('능력이 아니라 순서')
    }
  })

  it('"그달에 보이던 것"은 직전 달까지의 정보만 쓴다', () => {
    const { run: r } = playBot('balanced', 7)
    for (const m of [2, 6, 10]) {
      const k = knownThen(r, m), s = replay(r, m - 1)
      expect(k.cash).toBe(s.cash - s.restricted)
      expect(k.runway).toBe(runway(s).months)
      expect(k.low).toBe(Math.min(...aheadOf(s, 6).map(p => p.base)))
    }
  })
})
