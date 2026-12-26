import { describe, expect, it } from 'vitest'
import cases from '../../data/comparables.v1.json'
import { compareRun, readPath } from '../../src/comparables'
import { CALM_SCENARIO, GOVERNANCE_SCENARIO, OLD_SCENARIO, SCENARIO_VERSION, dailyOf, digest, replay, seedFromNumber, startGame, tick, type GameConfig, type MonthPlan, type SectorId } from '../../src/engine'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { decodeSave, encodeSave, makeSave } from '../../src/state/save'

function play(sector: SectorId, overrides: Partial<GameConfig> = {}, context?: number) {
  const config: GameConfig = { scenarioVersion: SCENARIO_VERSION, seed: seedFromNumber(3003), difficulty: 'normal', capital: 30000, ...overrides }
  const setup = policySetup('expert', config, sector)
  if (context !== undefined) setup.context = context
  let s = startGame(config, setup).state
  const plans: MonthPlan[] = []
  while (s.phase !== 'ended') {
    const plan = policyMonth('expert', s)
    plans.push(plan)
    s = tick(s, plan)
  }
  return { s, run: { config, setup, plans } }
}

describe('공시와 견주는 성장 경로', () => {
  it('원문을 기록한 사례만 사용하고 가상 별칭과 출처를 분리한다', () => {
    expect(cases.publicProduct.alias).toBe('코난은 살아있다 테크놀로지')
    expect(cases.deployment.alias).toBe('소금룩스')
    for (const { alias, route, source } of Object.values(cases)) {
      for (const x of Object.values(cases)) expect(alias + route).not.toContain(x.source.issuer)
      if ('crossCheck' in source) {
        const url = new URL(source.crossCheck.url)
        expect(['https://www.konantech.com', 'https://www.saltlux.com']).toContain(url.origin)
        expect(url.hash).toMatch(/^#page=\d+$/)
      }
      expect(source.url).toMatch(/^https:\/\/(kind\.krx\.co\.kr\/external|www\.sec\.gov\/Archives\/edgar)\//)
      for (const text of [source.period, source.sections, source.growth, source.model, source.development]) expect(text).toBeTruthy()
    }
  })

  it.each([
    ['gov', cases.publicProduct], ['mfg', cases.deployment], ['consumer', cases.subscription],
    ['research', cases.support], ['b2b', cases.platform],
  ] as const)('%s 실제 60개월 경로에서 두 쌍씩 근거를 제시하고 점수는 무시한다', (sector, example) => {
    const { s } = play(sector)
    const original = JSON.stringify(s)
    const result = compareRun(s)
    expect(JSON.stringify(s)).toBe(original)
    expect(result.path.months).toBe(60)
    expect(result.title).toBe(example.alias)
    expect(result.match?.example.source).toEqual(example.source)
    for (const list of [result.match!.similar, result.match!.different]) {
      expect(new Set(list.map(x => x.game)).size).toBe(2)
      expect(new Set(list.map(x => x.report)).size).toBe(2)
      for (const item of list) {
        expect(Object.values(example.source)).toContain(item.report)
        expect(JSON.stringify(item)).not.toContain(example.source.issuer)
      }
    }
    expect(compareRun({ ...s, outcome: { ...s.outcome!, score: 0 } })).toEqual(result)
  })

  it('같은 업종과 점수에서도 한 고객에 몰리면 분산 경로를 선택하지 않는다', () => {
    const { s } = play('b2b')
    const changed = compareRun({ ...s, closed: s.closed.map(c => ({ ...c, client: '한 곳' })) })
    expect(changed.path.largest).toBe(changed.path.projectAmount)
    expect(changed.title).toBe(cases.deployment.alias)
    expect(compareRun(s).title).toBe(cases.platform.alias)
  })

  it('문의와 서명, 부업, 미수금은 수금 실적이 아니다. 같은 고객은 합친다', () => {
    const { s } = play('gov')
    const c = s.closed.find(c => c.accepted && c.kind === 'main')!
    const closed = [
      { ...c, amount: 300, received: 0 }, { ...c, amount: 400, received: 30 },
      { ...c, accepted: 0 }, { ...c, kind: 'side' as const }, { ...c, kind: 'special' as const },
    ]
    expect(readPath({ ...s, closed })).toMatchObject({ projects: 2, collected: 1, clients: 1, largest: 700 })
    expect(compareRun({ ...s, closed: [closed[0]] }).match).toBeNull()
  })

  it('누적 정산 월은 현재 고객 수와 무관하며 유지관리와 구독을 섞지 않는다', () => {
    const { s } = play('consumer')
    const r = s.ledger.find(x => x.id.startsWith('SAAS-'))!
    const ledger = [r, { ...r, id: 'SAAS-2' }, { ...r, id: 'MNT-2' }, { ...r, id: 'MNT-3', month: r.month + 1 }]
    const path = readPath({ ...s, ledger, saas: { ...s.saas, paid: 0 } })
    expect(path).toMatchObject({ subscriptionMonths: 1, maintenanceMonths: 2, investment: 0, loan: 0, grant: 0 })
    expect(compareRun({ ...s, ledger }).match).toBeNull()
    expect(readPath({ ...s, closed: [] }).largest).toBeNull()
  })

  it('폐업·정리·사기·짧은 기록은 출처와 별칭이 모두 빠진 일반 유형만 돌려준다', () => {
    const { s } = play('gov')
    for (const state of [
      ...(['insolvent', 'windDown'] as const).map(ending => ({ ...s, outcome: { ...s.outcome!, ending } })),
      { ...s, log: [...s.log, { ...s.log[0], kind: 'scammed' }] },
      { ...s, turn: 11, months: s.months.slice(0, 11) },
      { ...s, phase: 'running' as const, outcome: undefined },
      { ...s, months: s.months.map(m => ({ ...m, month: 1 })) },
      { ...s, flags: { ...s.flags, scams: 1 } },
    ]) {
      const result = compareRun(state)
      expect(result.match).toBeNull()
      for (const x of Object.values(cases)) {
        expect(JSON.stringify(result)).not.toContain(x.source.issuer)
        expect(JSON.stringify(result)).not.toContain(x.alias)
      }
    }
  })

  it('새 시나리오의 미확인 협업 피해도 일반 유형으로 처리하고 경고만 받은 판은 구별한다', () => {
    const { run } = play('b2b', { scenarioVersion: GOVERNANCE_SCENARIO, seed: 'NOVC-2045', months: 12, capital: 100000 })
    const second = run.plans[1]
    second.events = { ...second.events, ally2: 'trust' }
    const s = replay(run)
    expect(s.governance!.losses).toBe(260)
    expect(s.flags.scams ?? 0).toBe(0)
    expect(compareRun(s).match).toBeNull()
    expect(compareRun({ ...s, governance: { ...s.governance!, losses: 0 } }).title).toBe(cases.deployment.alias)
  })

  it('원문 주소나 비교 근거가 비면 일반 유형으로 돌아간다', () => {
    const { s } = play('gov')
    const source = cases.publicProduct.source
    for (const key of ['url', 'scope', 'period'] as const) {
      const old = source[key]
      try {
        source[key] = ''
        expect(compareRun(s).match).toBeNull()
      } finally { source[key] = old }
    }
  })

  it('옛 규칙과 현행 규칙, 오늘의 한 판은 비교 전후 저장과 재생이 같다', () => {
    const day = dailyOf('2026-12-27')
    for (const { s, run } of [
      ...[OLD_SCENARIO, CALM_SCENARIO, SCENARIO_VERSION, GOVERNANCE_SCENARIO].map(scenarioVersion => play('mfg', { scenarioVersion })),
      play(day.sector, day.config, day.context),
    ]) {
      const saved = () => encodeSave(makeSave(run, s, 'test', ''))
      const before = saved(), result = compareRun(s)
      expect(saved()).toBe(before)
      const back = decodeSave(before)
      if (!back.ok) throw new Error(back.why)
      expect(back.changed).toBe(false)
      expect(digest(back.state)).toBe(digest(s))
      expect(compareRun(replay(run))).toEqual(result)
      expect(compareRun(back.state)).toEqual(result)
    }
  })
})
