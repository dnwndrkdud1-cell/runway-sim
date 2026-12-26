import { describe, expect, it } from 'vitest'
import { COEF, HR_MONTHS, decisionPoints, digest, hrOf, leaveOf, monthBrief, previewMonth, suggestHr, teamMetrics, tick, type GameState, type HrPick, type MonthPlan } from '../../src/engine'
import { validateRun } from '../../src/state/save'
import { logText } from '../../src/ui/text'
import { cutsOf } from '../../src/ui/cuts'
import { derive, pending } from '../../src/ui/derive'
import { stopFor } from '../../src/ui/store'
import { ledgerProblems, playBot } from './helpers'

/** 인사 시즌 직전의 판들 */
const seasons: GameState[] = []
for (let i = 0; i < 90; i++) for (const s of playBot(i % 2 ? 'expert' : 'balanced', i).states) if (s.phase === 'running' && HR_MONTHS.includes(s.turn + 1) && s.staff.length) seasons.push(s)
const plan = (s: GameState, hr: Record<string, HrPick>): MonthPlan => ({ month: s.turn + 1, hr })
const all = (s: GameState, x: HrPick) => Object.fromEntries(s.staff.map(p => [p.id, x]))

describe('인사 시즌', () => {
  it('해마다 11월에만 열리고 마지막 해에는 없다', () => {
    expect(HR_MONTHS).toEqual([11, 23, 35, 47])
    expect(seasons.length).toBeGreaterThan(80)
    for (const s of playBot('expert', 2).states) if (s.phase === 'running') expect(!!monthBrief(s).hr).toBe(HR_MONTHS.includes(s.turn + 1) && s.staff.length > 0)
  })
  it('스카우트 전화는 함께한 지 석 달이 지난 사람에게, 한 시즌에 둘까지 온다', () => {
    let calls = 0
    for (const s of seasons) {
      const hr = hrOf(s)!, l = hr.items.filter(i => i.scout)
      expect(l.length).toBeLessThanOrEqual(COEF.hr.scout.most)
      calls += l.length
      for (const i of l) {
        const p = s.staff.find(x => x.id === i.id)!
        expect(p.tenure).toBeGreaterThanOrEqual(COEF.hr.scout.tenure)
        expect(i.scout).toBeGreaterThan(p.salary)
        // 더 해 줄수록 떠날 확률이 낮다
        const v = (['promote', 'bonus', 'train', 'keep'] as const).map(k => i.picks[k].leave)
        expect(v).toEqual(v.slice().sort((a, b) => a - b))
        expect(v[3]).toBeGreaterThan(v[0])
      }
      for (const i of hr.items) if (!i.scout) expect(Object.values(i.picks).every(o => o.leave === 0)).toBe(true)
    }
    expect(calls / seasons.length).toBeGreaterThan(0.4)
  })
  it('고른 것이 월급, 장부, 의욕, 역량에 그대로 남는다', () => {
    for (const s of seasons.slice(0, 40)) {
      const t = s.turn + 1, hr = hrOf(s)!, i = hr.items[0], was = s.staff.find(p => p.id === i.id)!
      const rest = Object.fromEntries(hr.items.slice(1).map(x => [x.id, 'keep' as const])), go = (x: HrPick) => tick({ ...s, config: { ...s.config } }, { ...plan(s, { ...rest, [i.id]: x }), raise: 3 })
      const paid = (a: GameState) => a.ledger.filter(r => r.month === t && r.id === `hr:${i.id}:${t}`).reduce((q, r) => q + r.out, 0)
      const bonus = go('bonus'), train = go('train'), keep = go('keep')
      expect(paid(keep)).toBe(0)
      if (!bonus.payables.length) expect(paid(bonus)).toBe(i.picks.bonus.cost)
      if (!train.payables.length) expect(paid(train)).toBe(COEF.hr.train.cost)
      const at = (a: GameState) => a.staff.find(p => p.id === i.id)
      if (at(train) && at(keep)) expect(Object.values(at(train)!.skills).reduce((a, b) => a + b, 0)).toBeGreaterThan(Object.values(at(keep)!.skills).reduce((a, b) => a + b, 0))
      if (at(bonus) && at(keep) && !bonus.payables.length) expect(at(bonus)!.morale).toBeGreaterThan(at(keep)!.morale) // 급여가 밀리면 성과급을 받고도 의욕이 떨어진다
      if (i.picks.promote.ok) {
        const a = go('promote'), p = at(a)
        if (p) { expect(p.lead).toBe(t); expect(p.salary).toBeGreaterThan(was.salary); expect(a.log.some(l => l.month === t && l.kind === 'hrPromote')).toBe(true) }
      }
      for (const x of [bonus, train, keep]) expect(ledgerProblems(x)).toEqual([])
    }
  })
  it('팀장은 한 시즌에 한 사람만 세우고, 팀장이 있으면 서로 맞추느라 쓰는 시간이 줄어든다', () => {
    let seen = 0
    for (const s of seasons) {
      const ok = hrOf(s)!.items.filter(i => i.picks.promote.ok)
      if (ok.length < 2) continue
      seen++
      const a = tick(s, plan(s, all(s, 'promote')))
      expect(a.log.filter(l => l.month === a.turn && l.kind === 'hrPromote')).toHaveLength(1)
      expect(a.fallbacks.some(f => f.month === a.turn && f.what === '인사 시즌 승진')).toBe(true)
      if (s.staff.length >= 4) { const w = { ...s, staff: s.staff.map((p, i) => (i ? p : { ...p, lead: 5 })) }; expect(teamMetrics(w).overhead).toBeLessThan(teamMetrics(s).overhead + (s.staff.some(p => p.lead) ? 1e-9 : -1e-9)) }
    }
    expect(seen).toBeGreaterThan(20)
  })
  it('떠난 비율은 화면에 적힌 확률과 맞고, 떠난 사람은 정산을 받고 기록에 남는다', () => {
    let want = 0, left = 0, n = 0
    for (const s of seasons) for (const x of ['keep', 'train', 'bonus'] as const) {
      const hr = hrOf(s)!, a = tick(s, plan(s, all(s, x))), t = a.turn
      for (const i of hr.items) if (i.scout) {
        const l = a.log.find(q => q.month === t && (q.kind === 'scouted' || q.kind === 'scoutStay') && q.p.id === i.id)
        if (!l) continue // 같은 달에 지쳐서 먼저 떠난 사람
        n++; want += i.picks[x].leave
        expect(l.p.p).toBe(Math.round(i.picks[x].leave * 100))
        expect(logText(l)).not.toMatch(/[{}]|undefined|NaN/)
        if (l.kind === 'scouted') { left++; expect(a.staff.some(p => p.id === i.id)).toBe(false); expect(a.alumni.some(p => p.id === i.id && p.reason === 'scout')).toBe(true) } else expect(a.staff.some(p => p.id === i.id)).toBe(true)
      }
    }
    expect(n).toBeGreaterThan(150)
    expect(Math.abs(left / n - want / n)).toBeLessThan(0.08)
  })
  it('예상 화면은 누가 떠날지 미리 알려 주지 않는다', () => {
    for (const s of seasons.slice(0, 60)) {
      const p = plan(s, all(s, 'keep')), before = digest(s), pre = tick(s, p, true)
      expect(pre.staff.length).toBe(s.staff.length)
      expect(pre.log.some(l => l.month === pre.turn && (l.kind === 'scouted' || l.kind === 'scoutStay'))).toBe(false)
      previewMonth(s, p)
      expect(digest(s)).toBe(before)
    }
  })
  it('시즌이 열리는 달에는 공고 없이도 이력서가 들어온다', () => {
    let seen = 0
    for (const s of seasons) {
      const l = s.pool.filter(x => x.source === 'season' && x.until >= s.turn + 1)
      if (l.length) seen++
      for (const x of l) expect([...s.staff, ...s.alumni].some(p => p.id === x.id)).toBe(false)
      if (s.staff.length < 9) expect(monthBrief(s).hireOpen).toBe(true)
    }
    expect(seen / seasons.length).toBeGreaterThan(0.95)
  })
  it('추천은 통장이 버티는 만큼만 쓰고, 팀장은 한 사람만 고른다', () => {
    for (const s of seasons) {
      const hr = hrOf(s)!, x = suggestHr(s, hr)
      expect(Object.keys(x).sort()).toEqual(hr.items.map(i => i.id).sort())
      expect(Object.values(x).filter(v => v === 'promote').length).toBeLessThanOrEqual(1)
      const cost = hr.items.reduce((a, i) => a + i.picks[x[i.id]].cost, 0)
      if (cost) expect(cost).toBeLessThan(s.cash)
    }
    // 돈이 없으면 돈 드는 것은 권하지 않는다. 다만 전화를 받은 사람은 떠나는 쪽이 더 비싸므로 승진으로 붙잡는다.
    for (const s of seasons) {
      const poor = { ...s, cash: 10, restricted: 0 }, hr = hrOf(poor)!, x = suggestHr(poor, hr), can = hr.items.some(i => i.scout && i.picks.promote.ok)
      expect(Object.values(x).filter(v => v === 'bonus' || v === 'train')).toEqual([])
      expect(Object.values(x).filter(v => v === 'promote').length).toBe(can ? 1 : 0)
      for (const i of hr.items) if (x[i.id] === 'promote') expect(i.scout).toBeGreaterThan(0)
    }
  })
  it('모두의 급여를 올리면 떠날 확률이 내려가고 동결하면 오른다. 화면과 엔진이 같은 값을 쓴다', () => {
    let seen = 0
    for (const s of seasons) for (const i of hrOf(s)!.items) if (i.scout && i.months >= 6) {
      seen++
      expect(leaveOf(i, 'keep', 6)).toBeLessThan(leaveOf(i, 'keep', 3))
      expect(leaveOf(i, 'keep', 0)).toBeGreaterThan(leaveOf(i, 'keep', 3))
      const a = tick(s, { ...plan(s, all(s, 'keep')), raise: 0 }), l = a.log.find(q => q.month === a.turn && (q.kind === 'scouted' || q.kind === 'scoutStay') && q.p.id === i.id)
      if (l) expect(l.p.p).toBe(Math.round(leaveOf(i, 'keep', 0) * 100))
      if (l?.kind === 'scouted') expect(l.p.cost).toBe(i.settle)
    }
    expect(seen).toBeGreaterThan(20)
  })
  it('급여 조정은 인사 시즌에만 묻고, 모두 정해야 결재할 수 있다. 압축에서도 대신 정하지 않는다', () => {
    const s = seasons.find(x => x.staff.some(p => p.tenure >= 6) && !monthBrief(x).crisis)!, d = derive(s, null)
    expect(d.brief.raiseDue).toBe(true)
    for (const fast of [true, false]) {
      expect(pending(d, null, fast)).toContain('hr')
      expect(pending(d, plan(s, all(s, 'keep')), fast)).not.toContain('hr')
      if (s.staff.length > 1) expect(pending(d, plan(s, { [s.staff[0].id]: 'keep' }), fast)).toContain('hr')
    }
    expect(cutsOf(s, 0).some(c => c.kind === 'hr')).toBe(true)
    const before = { ...s, turn: s.turn - 1 } as GameState
    expect(['hr', 'low', 'gone', 'release', 'term', 'sale', 'flash']).toContain(stopFor(before, s, 'fast'))
    for (const q of playBot('expert', 4).states) if (q.phase === 'running' && !HR_MONTHS.includes(q.turn + 1)) expect(monthBrief(q).raiseDue).toBe(false)
  })
  it('저장 파일의 인사 기록은 정해진 네 가지만 받는다', () => {
    const { run } = playBot('expert', 1), bad = JSON.parse(JSON.stringify(run))
    expect(validateRun(JSON.parse(JSON.stringify(run))).plans.find(p => p.hr)?.hr).toEqual(run.plans.find(p => p.hr)?.hr)
    const i = run.plans.findIndex(p => p.hr)
    expect(i).toBeGreaterThan(0)
    bad.plans[i].hr = { [Object.keys(run.plans[i].hr!)[0]]: 'fire' }
    expect(() => validateRun(bad)).toThrow()
    bad.plans[i].hr = 'promote'
    expect(() => validateRun(bad)).toThrow()
  })
  it('부검은 스카우트 제의가 왔던 자리를 사람 이름이 아니라 맡은 일로 적는다', () => {
    let seen = 0
    for (let i = 0; i < 40 && seen < 8; i++) {
      const { run, end } = playBot('expert', i)
      for (const p of decisionPoints(run, end)) if (p.id.startsWith('hr:')) {
        seen++
        expect(p.title).toContain('스카우트 제의를 받은')
        for (const a of [...end.staff, ...end.alumni]) expect(p.title + p.chosen + p.alt).not.toContain(a.alias)
      }
    }
    expect(seen).toBeGreaterThan(3)
  })
})
