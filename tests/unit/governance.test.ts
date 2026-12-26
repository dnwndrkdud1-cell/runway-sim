import { describe, expect, it } from 'vitest'
import {
  GOVERNANCE_SCENARIO, SCENARIO_VERSION, appointmentFor, boardAgenda, boardPending, cloneState, dailyOf, dealDeck, digest,
  directorOf, fieldMetrics, mandate, monthBrief, previewMonth, replay, replayFull, seedFromNumber, startGame, suggestAlloc, tick,
  type Appointment, type GameState, type MonthPlan, type Run,
} from '../../src/engine'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { decodeChallenge, encodeChallenge } from '../../src/state/challenge'
import { decodeSave, encodeSave, makeSave, validateRun } from '../../src/state/save'
import { hire, ledgerProblems, playBot, setupOf, wild } from './helpers'

function begin(i = 0, bp: Appointment['bp'] = 50) {
  const config = wild(seedFromNumber(i), { scenarioVersion: GOVERNANCE_SCENARIO, capital: 100000 })
  const ids = dealDeck(config, 1).ids.slice(0, 2)
  const setup = setupOf({ hires: hire(...ids), appointment: { id: ids[1], mission: 'quality', bp } })
  const { state: s } = startGame(config, setup)
  setup.alloc = suggestAlloc(s, [s.founder, ...s.staff])
  return { s: startGame(config, setup).state, config, setup }
}
function months(s: GameState, until: number) {
  while (s.turn < until && s.phase !== 'ended') s = tick(s, { month: s.turn + 1 })
  return s
}
function answer(s: GameState, choice: string, kind: 'field' | 'ally' = 'ally') {
  const card = boardAgenda(s)![kind]!
  return tick(s, { month: s.turn + 1, events: { [card.id]: choice } })
}
const meet = (i: number, choice: string) => answer(months(begin(i).s, 1), choice)

describe('시나리오의 경계', () => {
  it.each([
    ['normal', '2gjbluc3f2v18jpyy9lj5i', 410], ['hard', '2cvk82q6ue426urhje75dn', 300], ['nightmare', '7axuv8ar0c25zrk27g02u', 230],
  ] as const)('기존 2.0.1 %s 판의 상태와 점수 고정', (difficulty, id, score) => {
    const { run, end } = playBot('balanced', 0, { scenarioVersion: SCENARIO_VERSION, difficulty })
    expect(digest(end)).toBe(id)
    expect(end.outcome?.score).toBe(score)
    const raw = makeSave(run, end, 'test', '')
    const x = JSON.parse(encodeSave(raw))
    x.run.setup.appointment = begin().setup.appointment
    x.run.plans[0].governance = null
    x.run.plans[0].appointment = { id: 'founder', mission: 'field', bp: 999 }
    const loaded = decodeSave(JSON.stringify(x))
    expect(loaded.ok && !loaded.changed && !loaded.state.governance && digest(loaded.state)).toBe(id)
  })
  it('오늘의 한 판은 별도이고 12개월 신규 일반 판과 도전 코드가 다르다', () => {
    const daily = dailyOf('2026-12-26').config
    expect(boardAgenda(startGame(daily, setupOf()).state)).toBeNull()
    expect(encodeChallenge(daily)).toMatch(/^R4-/)
    const c = { ...begin().config, months: 12 as const }
    expect(decodeChallenge(encodeChallenge(c))).toEqual({ ok: true, value: c })
    expect(months(startGame(c, begin().setup).state, 12).phase).toBe('ended')
    expect(startGame({ ...c, daily: daily.daily }, setupOf()).state.governance).toBeUndefined()
  })
  it('새 저장의 null과 낯선 옵션을 그대로 실행하지 않는다', () => {
    const { config, setup } = begin()
    for (const appointment of [null, {}, { ...setup.appointment, bp: 900 }, { ...setup.appointment, mission: '__proto__' }]) {
      const r = validateRun({ config, setup: { ...setup, appointment }, plans: [{ month: 1, appointment }] })
      expect(r.setup.appointment).toBeUndefined()
      expect(r.plans[0].appointment).toBeUndefined()
      expect(replay(r).governance?.seat?.bp).toBe(0)
    }
  })
})

describe('핵심 멤버와 대표의 결정', () => {
  it('재직자 한 명만 맡고 혼자라면 채용 다음 달에 선임한다', () => {
    const { s, config } = begin()
    expect(directorOf(s)).toBe(s.staff[1])
    expect(appointmentFor(s.staff, { id: 'founder', mission: 'reuse', bp: 100 })?.bp).toBe(0)
    const solo = startGame(config, setupOf()).state
    expect(solo.governance?.seat).toBeNull()
    const next = tick(solo, { month: 1, hires: hire(solo.pool[0].id) })
    expect(boardAgenda(next)?.elect).toBe(true)
    expect(directorOf(tick(next, { month: 2 }))).toBeDefined()
  })
  it('옵션은 여섯 달 기여 뒤 한 번만 확정하고 대표 지분을 줄인다', () => {
    const { s } = begin(0, 100)
    const bp = (x: GameState) => x.cap.find(h => h.id === 'founder')!.bp
    expect(bp(months(s, 5))).toBe(bp(s))
    expect(bp(months(s, 6))).toBe(bp(s) - 100)
    const next = months(s, 15)
    expect(bp(next)).toBe(bp(s) - 100)
    expect(next.governance?.service).toBe(6)
    expect(ledgerProblems(next)).toEqual([])
    expect(s.governance?.granted).toEqual({})
  })
  it('시즌 중 임의 변경은 무시하고 13개월차에 선임과 미션을 다시 받는다', () => {
    const { s } = begin()
    const seat: Appointment = { id: s.staff[0].id, mission: 'reuse', bp: 0 }
    const next = tick(s, { month: 1, appointment: seat })
    expect(directorOf(next)?.id).toBe(s.staff[1].id)
    const y = months(next, 12)
    expect(boardPending(y, null)).toBe(true)
    expect(boardPending(y, { appointment: seat })).toBe(false)
    expect(tick(y, { month: 13, appointment: seat }).governance).toMatchObject({ seat, season: 2, service: 1 })
  })
  it('선임과 계약 종료를 동시에 고르면 남는 사람 중에서 다시 선택한다', () => {
    const { s } = begin()
    const y = months(s, 12), id = directorOf(y)!.id
    const plan = { appointment: y.governance!.seat!, letGo: [id] }
    expect(boardPending(y, plan)).toBe(true)
    expect(boardPending(y, { ...plan, letGo: y.staff.map(p => p.id) })).toBe(false)
    const field = boardAgenda(s)!.field!
    expect(boardPending(s, { letGo: [id], events: { [field.id]: 'advise' } })).toBe(true)
  })
  it('연간 조언은 한 번만 쓰며 옵션을 올려도 늘어난 차이만 희석된다', () => {
    const { s } = begin()
    const x = answer(s, 'advise', 'field')
    expect(boardAgenda(months(x, 3))!.field!.choices.some(c => c.id === 'advise')).toBe(false)
    const y = months(x, 12), id = directorOf(y)!.id
    const z = tick(y, { month: 13, appointment: { id, bp: 100, mission: 'reuse' } })
    expect(z.governance!.granted[id]).toBe(100)
    expect(y.cap[0].bp - z.cap[0].bp).toBe(50)
    expect(boardAgenda(z)!.field!.choices.some(c => c.id === 'advise')).toBe(true)
  })
  it('계약 종료로 미확정 옵션과 직책이 사라진다', () => {
    const { s } = begin()
    const x = tick(months(s, 5), { month: 6, letGo: [s.staff[1].id] })
    expect(x.governance).toMatchObject({ seat: null, granted: {} })
    expect(boardAgenda(x)?.elect).toBe(true)
  })
  it('실제 인사이동으로 직책이 비고 다음 달에 다시 고른다', () => {
    for (let i = 0; i < 50; i++) {
      const s = months(begin(i).s, 6)
      const item = monthBrief(s).move?.items.find(x => x.id === directorOf(s)?.id)
      if (!item) continue
      const x = tick(s, { month: 7, move: { [item.id]: item.wish ? 'wish' : 'need' } })
      expect(x.governance!.seat).toBeNull()
      expect(boardAgenda(x)?.elect).toBe(true)
      return
    }
    throw Error('이동 가능한 이사가 없습니다')
  })
  it('불신·소진·휴직은 버프를 멈추고 집중 근무는 부담을 높인다', () => {
    const { s } = begin()
    const g = s.governance!, p = directorOf(s)!
    expect(mandate(g, p)).toBeGreaterThan(0)
    for (const change of [{ fatigue: 80 }, { morale: 39 }, { away: 1 }]) expect(mandate(g, { ...p, ...change })).toBe(0)
    expect(mandate({ ...g, trust: 39 }, p)).toBe(0)
    const hard = tick(s, { month: 1, workMode: 'crunch' })
    expect(hard.governance!.trust).toBeLessThan(g.trust)
    expect(directorOf(hard)!.fatigue).toBeGreaterThan(p.fatigue)
  })
  it('같은 결단에 이사 성향별 대안과 실제 지출이 있다', () => {
    const { s } = begin()
    const a = cloneState(s), b = cloneState(s)
    directorOf(a)!.style = 'S1'
    directorOf(b)!.style = 'S4'
    expect(boardAgenda(a)?.field?.choices.at(-1)?.desc).not.toBe(boardAgenda(b)?.field?.choices.at(-1)?.desc)
    const x = answer(a, 'advise', 'field'), y = answer(b, 'advise', 'field')
    expect(x.product.reliability).toBeGreaterThan(y.product.reliability)
    expect(y.product.modules).toBeGreaterThan(x.product.modules)
    expect(x.ledger.find(r => r.id === 'field:1')?.out).toBe(35)
    expect(answer(a, 'pass', 'field').governance?.advice).toBe(0)
  })
})

describe('귀인 후보', () => {
  it('좋은 첫인상도 경고로 바뀐다. 미리보기로 정답을 알 수 없다', () => {
    const s = months(begin(1).s, 1), a = boardAgenda(s)!.ally!
    expect(a.title).toContain('귀인 후보')
    expect(a.story).toContain('정돈된')
    const before = digest(s)
    const preview = previewMonth(s, { events: { [a.id]: 'both' } })
    expect(preview.after.governance?.contact?.stage).toBe('waiting')
    expect(preview.after.ledger.find(r => r.id === 'ally:2')?.out).toBe(40)
    expect(answer(s, 'both').governance?.contact?.stage).toBe('risk')
    expect(digest(s)).toBe(before)
  })
  it('단일 경로만으로 귀인으로 확정하지 않고 다른 쪽을 대조한다', () => {
    const s = meet(0, 'records')
    expect(s.governance?.contact?.stage).toBe('partial')
    expect(answer(s, 'terms').governance?.contact?.stage).toBe('verified')
    expect(answer(s, 'accept').governance?.verified).toBe(0)
  })
  it('선량하지만 늦는 회신과 후속 협업이 있다', () => {
    const s = meet(8, 'both')
    expect(s.governance?.contact?.stage).toBe('waiting')
    const x = months(s, 3)
    expect(boardAgenda(x)?.ally?.title).toContain('검증된 귀인')
    const next = answer(x, 'accept')
    expect(next.mods).toContainEqual({ key: 'payDelay', mul: 0.8, from: 5, until: 7, source: 'ally' })
    expect(next.governance?.contact).toBeNull()
  })
  it('기만 위험을 확인하고 멈추면 손실이 없다', () => {
    const s = answer(meet(1, 'both'), 'pass')
    expect(s.governance).toMatchObject({ losses: 0, warnings: 1, contact: null })
    expect(s.ledger.filter(x => x.id.startsWith('ally:')).map(x => x.out)).toEqual([40])
  })
  it('맹신하면 다음 달에 피해가 드러나고 돈은 중복 차감하지 않는다', () => {
    const s = meet(1, 'trust')
    expect(s.governance?.losses).toBe(0)
    const x = months(s, 3)
    expect(x.governance?.losses).toBe(260)
    expect(x.ledger.filter(r => r.id.startsWith('ally:')).map(r => r.out)).toEqual([260])
    expect(x.log.some(l => String(l.p.text).includes('사기꾼'))).toBe(true)
  })
})

describe('현장 과업과 결말', () => {
  it('교육과 유상 검증은 직접비·검수·잔금을 각각 기록한다', () => {
    const { s } = begin()
    const x = months(answer(s, 'lesson', 'field'), 3)
    expect(fieldMetrics(x).trained).toBe(true)
    const y = months(answer(x, 'pilot', 'field'), 12)
    expect(y.closed.find(c => c.id === 'J4-pilot')?.accepted).toBeGreaterThan(0)
    expect(y.ledger.some(r => r.id.startsWith('J4-pilot:direct'))).toBe(true)
    expect(y.ledger.some(r => r.id === 'J4-pilot:bal')).toBe(true)
    expect(ledgerProblems(y)).toEqual([])
  })
  it('검수만 하고 수금하지 않으면 기관 간 재사용 조건을 충족하지 않는다', () => {
    const s = months(answer(begin().s, 'lesson', 'field'), 5)
    s.product.modules = 50; s.product.secure = 70; s.docs = 90
    expect(fieldMetrics(s).ready).toBe(true)
    s.closed = s.closed.map(c => ({ ...c, received: 0 }))
    expect(fieldMetrics(s).ready).toBe(false)
  })
  it.each(['normal', 'hard', 'nightmare'] as const)('%s 신규 시작부터 5년 결말·저장·되감기까지 일치한다', difficulty => {
    const config = { ...begin().config, difficulty }
    const setup = policySetup('expert', config, 'b2b')
    setup.appointment = { id: setup.hires[0].id, bp: 50, mission: 'reuse' }
    const run: Run = { config, setup, plans: [] }
    let s = startGame(config, setup).state
    const decisions = new Set<string>()
    while (s.phase !== 'ended') {
      const p: MonthPlan = policyMonth('expert', s)
      const a = boardAgenda(s)!
      if (a.elect) p.appointment = { id: s.staff[0].id, bp: 0, mission: 'field' }
      for (const c of a.cases) {
        const events = p.events ??= {}
        decisions.add(c.title)
        events[c.id] = c.choices.find(x => x.id === 'both')?.id ?? c.choices[0].id
      }
      expect(boardPending(s, p)).toBe(false)
      run.plans.push(p)
      s = tick(s, p)
    }
    expect(s.outcome?.month).toBe(60)
    expect(s.governance?.season).toBe(5)
    expect(decisions.size).toBeGreaterThan(10)
    expect(ledgerProblems(s)).toEqual([])
    const r = decodeSave(encodeSave(makeSave(run, s, 'new', '')))
    expect(r.ok && !r.changed && r.state.outcome?.score).toEqual(s.outcome?.score)
    expect(digest(replayFull(run).state)).toBe(digest(s))
  })
})
