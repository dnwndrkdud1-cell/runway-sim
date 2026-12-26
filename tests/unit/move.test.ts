import { describe, expect, it } from 'vitest'
import { COEF, MOVE_MONTHS, ROLES, monthBrief, moveEffect, moveTo, movedTeam, movesOf, postPace, previewMonth, roleSkill, suggestMoves, teamMetrics, tick, type GameState, type MonthPlan, type MovePick, type MoveSeason } from '../../src/engine'
import { policyMonth } from '../../src/engine/policies'
import { BADGES } from '../../src/ui/badges'
import { cutsOf } from '../../src/ui/cuts'
import { derive, pending, recommend } from '../../src/ui/derive'
import { stopFor } from '../../src/ui/store'
import { logText } from '../../src/ui/text'
import { ledgerProblems, playBot } from './helpers'

const seasons = Array.from({ length: 30 }, (_, i) => playBot(i % 3 ? 'expert' : 'balanced', i)).flatMap(r => r.states.filter(s => MOVE_MONTHS.includes(s.turn + 1) && s.phase === 'running').map(s => ({ s, v: movesOf(s) }))).filter((x): x is { s: GameState; v: MoveSeason } => !!x.v)
const plain = (s: GameState): MonthPlan => ({ month: s.turn + 1, events: policyMonth('expert', s).events, offers: {} })

describe('인사이동', () => {
  it('해마다 7월에만, 석 달 넘게 함께한 사람에게 묻는다. 희망이나 부탁이 있는 사람만 정한다', () => {
    expect(seasons.length).toBeGreaterThan(30)
    expect(MOVE_MONTHS.map(t => ((t - 1) % 12) + 1)).toEqual([7, 7, 7, 7, 7])
    let wish = 0, need = 0
    for (const { s, v } of seasons) {
      expect(movesOf(s, s.turn)).toBeNull()
      expect(movesOf({ ...s, config: { ...s.config, scenarioVersion: 'season1-v1.2' } })).toBeNull()
      for (const i of v.items) {
        const p = s.staff.find(x => x.id === i.id)!
        expect(p.tenure).toBeGreaterThanOrEqual(COEF.move.tenure)
        expect(i.wish || i.need).toBeTruthy()
        expect([i.wish, i.need]).not.toContain(i.from)
        if (i.need) expect(teamMetrics(s).coverage[i.from]).toBeGreaterThan(v.gap!.cov + 15)
        if (i.wish) { wish++; expect(roleSkill(p.skills, s.sector, i.wish)).toBeGreaterThanOrEqual(32) }
        if (i.need) { need++; expect(i.need).toBe(v.gap!.role) }
        expect(i.part).toBeGreaterThanOrEqual(0)
        expect(i.part).toBeLessThanOrEqual(100)
      }
      expect(v.items.length + v.rest.length).toBeLessThanOrEqual(s.staff.length)
    }
    expect(wish).toBeGreaterThan(20)
    expect(need).toBeGreaterThan(5)
  })
  it('희망대로 옮기면 배분이 바뀌고 역량과 의욕이 오르며, 두 달은 더디고 그 뒤로 힘을 낸다', () => {
    let n = 0
    for (const { s, v } of seasons) {
      const i = v.items.find(x => x.wish)
      if (!i || n >= 15) continue
      const was = s.staff.find(p => p.id === i.id)!, a = tick(s, { ...plain(s), move: { [i.id]: 'wish' } }), stay = tick(s, { ...plain(s), move: { [i.id]: 'stay' } }), p = a.staff.find(x => x.id === i.id), q = stay.staff.find(x => x.id === i.id)
      if (!p || !q || a.phase !== 'running') continue
      n++
      // 하던 일마다 같은 비율로 덜어 새 자리에 모은다. 쓰는 시간의 합은 그대로다.
      expect(p.alloc[i.wish!]).toBeGreaterThanOrEqual(Math.max(COEF.move.promise, was.alloc[i.wish!] + 10))
      expect(p.alloc[i.from]).toBeLessThan(was.alloc[i.from])
      expect(ROLES.reduce((x, r) => x + p.alloc[r], 0)).toBe(ROLES.reduce((x, r) => x + was.alloc[r], 0))
      expect(roleSkill(p.skills, s.sector, i.wish!)).toBeGreaterThan(roleSkill(was.skills, s.sector, i.wish!))
      expect(p.morale).toBeGreaterThan(q.morale)
      expect(p.post).toMatchObject({ role: i.wish, want: true, left: COEF.move.months + COEF.move.zeal.months - 1 })
      expect(postPace(p)).toBe(COEF.move.pace)
      const l = a.log.find(x => x.month === a.turn && x.kind === 'moved')!
      expect(logText(l)).toContain('본인이 가 보고 싶어 한 자리')
      expect(stay.log.some(x => x.month === stay.turn && x.kind === 'moveDenied')).toBe(true)
      // 석 달째부터는 바라던 자리에서 평소보다 힘을 낸다
      const b = tick(a, plain(a)), pb = b.staff.find(x => x.id === i.id)
      if (pb && b.phase === 'running') expect(postPace(pb)).toBe(1 + COEF.move.zeal.up)
      expect(ledgerProblems(b)).toEqual([])
    }
    expect(n).toBeGreaterThan(8)
  })
  it('화면에 미리 보이는 충족률은 결재한 달에 실제로 쓰인 값이다', () => {
    let n = 0
    for (const { s, v } of seasons.slice(0, 40)) {
      const move = Object.fromEntries(v.items.map(i => [i.id, (i.wish ? 'wish' : 'need') as MovePick])), plan: MonthPlan = { ...plain(s), month: s.turn + 1, move, flex: false }
      const seen = derive({ ...s, policies: { ...s.policies, flex: false } }, plan).m, a = tick({ ...s, policies: { ...s.policies, flex: false } }, plan)
      for (const i of v.items) { const x = seen.people.find(p => p.id === i.id)!, y = a.staff.find(p => p.id === i.id); if (y) { expect(x.alloc).toEqual(y.alloc); expect(x.post!.role).toBe(moveTo(i, move[i.id])); n++ } }
      // 옮긴 뒤의 힘은 두 달 동안 80%로 셈한다
      const was = teamMetrics(s), i = v.items[0]
      expect(seen.effort[i.id].ramp).toBeCloseTo(was.effort[i.id].ramp * COEF.move.pace, 5)
      expect(previewMonth(s, plan).end).toBeTypeOf('number')
    }
    expect(n).toBeGreaterThan(30)
  })
  it('옮겨 놓고 금세 거두면 의욕이 떨어지고, 추천 배분과 서로 돕기는 막 옮긴 자리를 지킨다', () => {
    let n = 0
    for (const { s, v } of seasons) {
      const i = v.items.find(x => x.wish)
      if (!i || n >= 10) continue
      const a = tick(s, { ...plain(s), move: { [i.id]: 'wish' } }), p = a.staff.find(x => x.id === i.id)
      if (!p || a.phase !== 'running') continue
      expect(recommend(a)[i.id]).toEqual(p.alloc)
      const back = { ...Object.fromEntries(a.staff.map(x => [x.id, x.alloc])), [i.id]: s.staff.find(x => x.id === i.id)!.alloc }
      if (back[i.id][i.wish!] >= COEF.move.promise) continue
      const b = tick(a, { ...plain(a), alloc: back }), c = tick(a, plain(a)), pb = b.staff.find(x => x.id === i.id), pc = c.staff.find(x => x.id === i.id)
      if (!pb || !pc) continue
      n++
      expect(b.log.some(l => l.month === b.turn && l.kind === 'moveBroken')).toBe(true)
      expect(pc.morale - pb.morale).toBeGreaterThan(4)
      expect(pb.post).toBeUndefined()
    }
    expect(n).toBeGreaterThan(5)
  })
  it('추천은 절반까지만 옮기고, 7월에는 어느 속도에서나 멈춘다. 압축은 추천을 채워 두어 답하지 않아도 넘어간다', () => {
    for (const { s, v } of seasons.slice(0, 40)) {
      const x = suggestMoves(s, v), moved = v.items.filter(i => moveTo(i, x[i.id]))
      expect(Object.keys(x).sort()).toEqual(v.items.map(i => i.id).sort())
      expect(moved.length).toBeLessThanOrEqual(Math.ceil(v.items.length / 2))
      const d = derive(s, null)
      expect(d.brief.move).toBeTruthy()
      expect(pending(d, null, false)).toContain('move')
      expect(pending(d, null, true)).not.toContain('move')
      expect(pending(derive(s, { month: s.turn + 1, move: x }), { month: s.turn + 1, move: x }, false)).not.toContain('move')
      const before = { ...s, turn: s.turn - 1 } as GameState, b = monthBrief(s)
      if (!b.crisis && !b.term && !b.release?.ready && !b.warnings.length && !b.events.length) for (const pace of ['fast', 'standard', 'hardcore'] as const) expect(stopFor(before, s, pace)).toBe('move')
      expect(cutsOf(s, 0).some(c => c.kind === 'move')).toBe(true)
    }
  })
  it('추천에 붙는 까닭은 실제로 옮겼을 때 차고 비는 역할이다', () => {
    let stay = 0
    for (const { s, v } of seasons.slice(0, 40)) {
      const best = suggestMoves(s, v)
      for (const i of v.items) {
        const pick = moveTo(i, best[i.id]) ? best[i.id] : i.need ? 'need' : 'wish', e = moveEffect(s, v, best, i.id, pick)
        const at = (x: MovePick) => { const q = movedTeam(s, v, { ...best, [i.id]: x }); return teamMetrics({ ...s, founder: q.founder, staff: q.staff }, s.turn + 1).coverage }
        const a = at('stay'), b = at(pick)
        for (const x of [...e.up, ...e.down]) { expect(x.a).toBeCloseTo(a[x.role], 6); expect(x.b).toBeCloseTo(b[x.role], 6) }
        // 3%p 넘게 달라지는 역할은 오르는 것도 내리는 것도 빠짐없이 센다
        expect(e.up.map(x => x.role).sort()).toEqual(ROLES.filter(r => b[r] - a[r] >= 3).sort())
        expect(e.down.map(x => x.role).sort()).toEqual(ROLES.filter(r => a[r] - b[r] >= 3).sort())
        if (best[i.id] === 'stay' && e.down.length) stay++
      }
    }
    expect(stay).toBeGreaterThan(5)
  })
  it('자리를 찾아 준 훈장은 희망대로 세 번 옮겨야 받는다', () => {
    const badge = BADGES.find(b => b.id === 'seat')!
    let got = 0
    for (let i = 0; i < 30; i++) { const { end } = playBot('expert', i), n = end.log.filter(l => l.kind === 'moved' && Number(l.p.want)).length; expect(badge.got(end)).toBe(n >= 3); if (n >= 3) got++; for (const p of end.staff) expect(ROLES.reduce((a, r) => a + p.alloc[r], 0)).toBeLessThanOrEqual(100) }
    expect(got).toBeGreaterThan(0)
  })
})
