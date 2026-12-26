import { describe, expect, it } from 'vitest'
import { GOVERNANCE_SCENARIO, SCENARIO_VERSION, boardAgenda, digest, replay, startGame } from '../../src/engine'
import { derive, pending } from '../../src/ui/derive'
import { advance, configOf, deskOf, emptyPlan, newDraft, recontext, setupPlan, type Game } from '../../src/ui/store'
import { hire } from './helpers'

describe('대표 결정과 기존 화면 연결', () => {
  it('저장된 구형 초안과 오늘의 한 판은 이전 규칙을 유지한다', () => {
    for (const d of [newDraft({ scenarioVersion: undefined }), newDraft({ daily: '2026-12-26', months: 12 })]) {
      d.picks = hire(deskOf(d)[0])
      expect(configOf(d).scenarioVersion).toBe(SCENARIO_VERSION)
      expect(setupPlan(d).appointment).toBeUndefined()
    }
  })
  it('새 초안의 선택은 시장 이동을 따라가며 후보를 뺀 뒤 다른 사람에게 옵션이 넘어가지 않는다', () => {
    const d = newDraft({ seed: 'TEST-MOVE' })
    d.picks = hire(...deskOf(d).slice(0, 2))
    d.appointment = { id: d.picks[1].id, mission: 'quality', bp: 100 }
    const x = { ...d, ...recontext(d, 2) }
    expect(configOf(d).scenarioVersion).toBe(GOVERNANCE_SCENARIO)
    expect(setupPlan(x).appointment).toEqual({ ...d.appointment, id: x.picks[1].id })
    x.picks.pop()
    expect(setupPlan(x).appointment).toEqual({ id: x.picks[0].id, mission: 'field', bp: 0 })
  })
  it.each(['fast', 'standard', 'hardcore'] as const)('%s 진행에서도 대표의 확인을 건너뛰지 않는다', pace => {
    const d = newDraft({ seed: 'R2ZZ-BXAT', capital: 100000 })
    d.picks = hire(...deskOf(d).slice(0, 2))
    const config = configOf(d), setup = setupPlan(d)
    const g: Game = { id: 'test', run: { config, setup, plans: [] }, state: startGame(config, setup).state, pace }
    const p = emptyPlan(g.state)
    expect(pending(derive(g.state, p, pace === 'fast'), p, pace === 'fast')).toContain('board')
    p.events![boardAgenda(g.state)!.field!.id] = 'lesson'
    const first = advance(g, p, 3)
    expect(first.game.state.turn).toBe(1)
    const q = emptyPlan(first.game.state)
    q.events![boardAgenda(first.game.state)!.ally!.id] = 'both'
    const next = advance(first.game, q, 3)
    expect(next.game.state.turn).toBe(2)
    expect(next.game.state.governance?.contact?.stage).toBe('risk')
    expect(digest(replay(next.game.run))).toEqual(digest(next.game.state))
  })
})
