import { describe, expect, it } from 'vitest'
import { PREVIEW, available, causalChain, digest, payableOf, previewMonth, startGame, tick, u, windDownEstimate, type DifficultyId, type GameState, type MonthPlan } from '../../src/engine'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../../src/engine/policies'
import { sealNote } from '../../src/ui/components/MonthSum'
import { wonShort } from '../../src/ui/text'
import { cfg, ledgerProblems } from './helpers'

/** 예상이 약속한 가정(제때 입금, 심사 0원, 장애·퇴사 없음, 걸어 둔 기회는 빗나감)이 깨진 달 */
const SURPRISE = ['betWon', 'scouted', 'payDelay', 'loanOk', 'grantOk', 'incident', 'quit', 'claimNo', 'claimOk', 'offerNo', 'canceled', 'late']
interface Row { s: GameState; plan: MonthPlan; next: GameState; guess: number; real: number; surprise: boolean; saas: boolean }
function sample(policy: PolicyId, n: number, difficulty: DifficultyId = 'normal'): Row[] {
  const out: Row[] = []
  for (let i = 0; i < n; i++) {
    const c = { ...cfg(`PREV-${1000 + i}`), difficulty }, sector = sectorForSeed(i)
    let s = startGame(c, policySetup(policy, c, sector)).state
    while (s.phase !== 'ended') {
      const plan = policyMonth(policy, s), p = previewMonth(s, plan), next = tick(s, plan)
      out.push({ s, plan, next, guess: p.end, real: available(next) - payableOf(next), surprise: next.log.slice(s.log.length).some(l => SURPRISE.includes(l.kind)), saas: s.saas.paid > 0 || next.saas.paid > 0 })
      s = next
    }
  }
  return out
}
const pct = (a: number[], q: number) => a.slice().sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))]

describe('이번 달 예상', () => {
  const rows = [...sample('balanced', 15), ...sample('expert', 10), ...sample('random', 15)]
  it('숨은 주사위를 굴리지 않는다', () => {
    expect(u(PREVIEW, 'delay', 'x', 1)).toBe(0.5)
    const s = rows[40].s, before = digest(s)
    previewMonth(s, rows[40].plan)
    expect(digest(s)).toBe(before)
  })
  it('들어올 돈과 나갈 돈을 더하면 월말 예상이 된다', () => {
    for (const r of rows) {
      const p = previewMonth(r.s, r.plan), sum = (l: { amount: number }[]) => l.reduce((a, x) => a + x.amount, 0)
      expect(p.open + sum(p.ins) - sum(p.outs)).toBe(p.end)
    }
  })
  it('뜻밖의 일이 없던 달은 결재한 결과와 거의 같다', () => {
    const calm = rows.filter(r => !r.surprise && !r.saas)
    expect(calm.length).toBeGreaterThan(300)
    const e = calm.map(r => Math.abs(r.guess - r.real))
    expect(pct(e, 0.5)).toBe(0)
    expect(pct(e, 0.9)).toBeLessThan(40)
    // 남는 차이는 선금 협상 결과와 유지관리 고객의 이탈뿐이다
    expect(e.filter(x => x > 100).length / e.length).toBeLessThan(0.04)
  })
  it('구독 회사는 체험 비용만큼만 어긋난다', () => {
    const e = rows.filter(r => !r.surprise && r.saas).map(r => Math.abs(r.guess - r.real))
    expect(pct(e, 0.9)).toBeLessThan(120)
  })
  it('뜻밖의 일은 예상보다 나쁜 쪽으로만 숨어 있지 않다: 심사 중인 돈은 따로 알려 준다', () => {
    const waits = rows.map(r => previewMonth(r.s, r.plan)).filter(p => p.waiting.length)
    expect(waits.length).toBeGreaterThan(10)
    for (const w of waits) expect(w.ins.some(x => x.key === 'loan' && x.amount >= 5000)).toBe(false)
  })
  it('모두 늦게 주는 달의 예상이 바닥이다: 늦은 입금만 있던 달은 두 예상 사이에 떨어진다', () => {
    let n = 0, late = 0, out = 0
    for (const r of rows) {
      const p = previewMonth(r.s, r.plan), kinds = r.next.log.slice(r.s.log.length).map(l => l.kind).filter(k => SURPRISE.includes(k))
      if (!p.worst) continue
      expect(p.worst.end).toBeLessThan(p.end)
      expect(p.points[0].safe).toBe(p.worst.end)
      if (r.saas || !kinds.length || kinds.some(k => k !== 'payDelay')) continue
      n++
      if (r.real < p.end - 40) late++
      if (r.real > p.end + 100 || r.real < p.worst.end - 100) out++ // 선금 협상과 유지관리 고객의 이탈은 따로 움직인다
    }
    expect(n).toBeGreaterThan(20)
    expect(late).toBeGreaterThan(15)
    expect(out / n).toBeLessThan(0.06)
  })
  it('위기에서 고른 구제책이 예상에 들어간다', () => {
    const c = rows.find(r => r.s.phase === 'crisis' && !r.s.flags.bridge)!
    const a = previewMonth(c.s, { month: c.s.turn + 1 }), b = previewMonth(c.s, { month: c.s.turn + 1, crisis: ['bridge'] })
    expect(b.end - a.end).toBe(2500)
  })
})

describe('회사 정리', () => {
  it('화면이 약속한 돈이 통장에 그대로 찍히고 빚과 밀린 돈이 남지 않는다', () => {
    let n = 0, debt = 0
    for (let i = 0; i < 110; i++) {
      const c = cfg(`WIND-${100 + i}`), sector = sectorForSeed(i)
      let s = startGame(c, policySetup('balanced', c, sector)).state
      for (let t = 0; t < 4 + (i % 14) && s.phase !== 'ended'; t++) s = tick(s, policyMonth('balanced', s))
      if (s.phase === 'ended') continue
      const w = windDownEstimate(previewMonth(s).after)
      const end = tick(s, { month: s.turn + 1, windDown: true })
      if (end.outcome?.ending !== 'windDown') continue
      n++
      if (s.loans.some(l => l.balance > 0)) debt++
      expect(ledgerProblems(end)).toEqual([])
      expect(end.loans.reduce((a, l) => a + l.balance, 0)).toBe(0)
      expect(end.payables).toHaveLength(0)
      expect(end.restricted).toBe(0)
      expect(end.cash).toBe(end.log.find(l => l.kind === 'windDown')!.p.net)
      const last = causalChain(end).at(-1)! // 부검도 같은 금액을 말한다
      expect([last.kind, last.p.cash]).toEqual(['wind', end.cash])
      expect(last.p.paid).toBe(end.ledger.filter(r => r.id.startsWith('wind:')).reduce((a, r) => a + r.out, 0))
      if (s.staff.length) expect(end.ledger.filter(r => r.month === end.turn && r.category === 'settlement').length).toBeGreaterThanOrEqual(end.staff.length)
      if (!end.log.slice(s.log.length).some(l => SURPRISE.includes(l.kind))) expect(Math.abs(end.cash - w.net)).toBeLessThan(150)
    }
    expect(n).toBeGreaterThan(10)
    expect(debt).toBeGreaterThan(3)
  })
  it('늦을 수 있는 돈이 크면 결재 단추가 늦을 때의 금액까지 두 줄로 말하고, 작으면 한 줄이다', () => {
    let two = 0, one = 0
    for (const r of [...sample('expert', 8), ...sample('balanced', 6)]) {
      const p = previewMonth(r.s, r.plan), n = sealNote(p)
      if (p.fate !== 'ok' || p.end < 0 || (p.worst && p.worst.end < 0)) continue
      const big = !!p.worst && p.end - p.worst.end >= Math.max(500, p.end * 0.12)
      expect(!!n.two).toBe(big)
      expect(n.text.split('\n')).toHaveLength(big ? 2 : 1)
      if (big) { two++; expect(n.text).toContain(wonShort(p.worst!.end)); expect(n.text).toMatch(/\n(늦으면|깨지면|떠나면|어긋나면) /) } else one++
    }
    expect(two).toBeGreaterThan(20)
    expect(one).toBeGreaterThan(20)
  }, 60_000)
})
