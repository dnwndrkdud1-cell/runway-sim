import { resolveCandidate } from '../engine/candidates'
import { SCENARIO, SECTORS } from '../engine/data'
import { digest, replay, type Run } from '../engine/replay'
import { normalizeSeed } from '../engine/rng'
import { validAlloc } from '../engine/team'
import { SKILLS, type GameState, type MonthPlan, type PaceId, type RoleAlloc, type SetupPlan } from '../engine/types'
import { DUELS, RELICS, STANDS } from '../engine/relic'
import { HAGGLE_MAX } from '../engine/pipeline'
import { readAppointment } from '../engine/governance'
import { GOVERNANCE_SCENARIO, CALM_SCENARIO, ENGINE_VERSION, OLD_SCENARIO, SCENARIO_VERSION, SCHEMA_VERSION } from '../engine/version'

export const MAX_BYTES = 2 * 1024 * 1024
export interface SaveFile {
  app: 'runway'
  schema: number
  engine: string
  scenario: string
  id: string
  savedAt: string
  run: Run
  digest: string
  turn: number
  ending?: string
  parent?: { id: string; month: number; title: string }
  /** 진행 속도. 계산에는 쓰지 않고, 이어 할 때 같은 속도로 열기 위해 적어 둔다. */
  pace?: PaceId
}
/** changed: 계산식이 바뀐 예전 판이라 다시 계산했다. back: 그대로면 곧 위기가 오게 된 진행 중인 판을 그 전으로 되돌렸다. */
export type Decoded = { ok: true; save: SaveFile; state: GameState; changed: boolean; back?: { crisis: number; to: number } } | { ok: false; why: string }

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)
const str = (x: unknown, max: number, re?: RegExp): x is string => typeof x === 'string' && x.length <= max && (!re || re.test(x))
const int = (x: unknown, lo: number, hi: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= lo && x <= hi
const oneOf = <T,>(x: unknown, list: readonly T[]): x is T => list.includes(x as T)
const KEY = /^[A-Za-z0-9@:+_-]{1,48}$/
export const cleanName = (s: string) => s.replace(/[<>&"'`\\\u0000-\u001f\u2028\u2029]/g, '').trim().slice(0, 30)

class Bad extends Error {}
const need = (ok: boolean, why: string) => { if (!ok) throw new Bad(why) }

function allocMap(x: unknown): Record<string, RoleAlloc> {
  need(isObj(x), '역할 배분 형식이 올바르지 않습니다')
  const out: Record<string, RoleAlloc> = {}
  for (const k of Object.keys(x as object)) {
    need(KEY.test(k), '알 수 없는 팀원이 있습니다')
    const a = (x as Record<string, unknown>)[k]
    need(validAlloc(a), '역할 배분 합계는 0~100%의 정수여야 합니다')
    const v = a as RoleAlloc
    out[k] = { build: v.build, sell: v.sell, deliver: v.deliver, secure: v.secure, care: v.care, finance: v.finance }
  }
  return out
}
function hireList(x: unknown): { id: string; offer: 'standard' | 'lean' | 'equity' }[] {
  need(Array.isArray(x) && x.length <= 10, '채용 목록이 올바르지 않습니다')
  return (x as unknown[]).map(h => {
    need(isObj(h) && str(h.id, 16) && !!resolveCandidate(h.id as string) && oneOf(h.offer, ['standard', 'lean', 'equity']), '알 수 없는 지원자가 들어 있습니다')
    const v = h as { id: string; offer: 'standard' | 'lean' | 'equity' }
    return { id: v.id, offer: v.offer }
  })
}
const ids = (x: unknown, max: number) => { need(Array.isArray(x) && x.length <= max && x.every(v => str(v, 48, KEY)), '목록 형식이 올바르지 않습니다'); return (x as string[]).slice() }
function choiceMap(x: unknown, allowed?: string[]): Record<string, string> {
  need(isObj(x), '선택 기록 형식이 올바르지 않습니다')
  const out: Record<string, string> = {}
  for (const k of Object.keys(x as object)) {
    const v = (x as Record<string, unknown>)[k]
    need(KEY.test(k) && str(v, 24, /^[A-Za-z]+$/) && (!allowed || allowed.includes(v as string)), '선택 기록이 올바르지 않습니다')
    out[k] = v as string
  }
  return out
}

/** 이름마다 점수 하나. 이름이 정해져 있으면 그 이름만 받는다. */
function scoreMap(x: unknown, allowed: string[] | null, max: number): Record<string, number> {
  need(isObj(x) && Object.keys(x as object).length <= 12, '점수 기록 형식이 올바르지 않습니다')
  const out: Record<string, number> = {}
  for (const k of Object.keys(x as object)) {
    const v = (x as Record<string, unknown>)[k]
    need((allowed ? allowed.includes(k) : KEY.test(k)) && int(v, 0, max), '점수 기록이 올바르지 않습니다')
    out[k] = v as number
  }
  return out
}

function setupOf(x: unknown): SetupPlan {
  need(isObj(x), '시작 구성이 없습니다')
  const s = x as Record<string, unknown>
  const sector = SECTORS.find(d => d.id === s.sector)
  need(!!sector, '알 수 없는 사업 분야입니다')
  need(int(s.context, 0, 9) && sector!.contexts.includes(s.context as number), '알 수 없는 세부 시장입니다')
  need(isObj(s.founderPoints), '대표 역량이 없습니다')
  const pts: Record<string, number> = {}
  let sum = 0
  for (const k of Object.keys(s.founderPoints as object)) {
    const v = (s.founderPoints as Record<string, unknown>)[k]
    need((SKILLS as readonly string[]).includes(k) && int(v, 0, SCENARIO.founderPoints.maxPerAxis), '대표 역량 점수가 올바르지 않습니다')
    pts[k] = v as number
    sum += v as number
  }
  need(sum <= SCENARIO.founderPoints.total && Object.values(pts).filter(v => v > 0).length <= SCENARIO.founderPoints.axes, '대표 역량 합계가 올바르지 않습니다')
  need(oneOf(s.founderPay, [0, 150, 250, 350]) && int(s.rerolls, 0, 2) && oneOf(s.ad, [0, 100, 300, 600]), '시작 구성 값이 범위를 벗어났습니다')
  need(oneOf(s.priority, ['product', 'balanced', 'delivery']) && oneOf(s.side, ['none', 'education', 'diagnosis', 'consulting']) && typeof s.applyLoan === 'boolean', '시작 정책이 올바르지 않습니다')
  return {
    companyName: cleanName(typeof s.companyName === 'string' ? s.companyName : '') || '이름 없는 회사', sector: sector!.id, context: s.context as number, founderPoints: pts, founderPay: s.founderPay as number,
    interviews: ids(s.interviews, 3), samples: ids(s.samples, 2), rerolls: s.rerolls as number, hires: hireList(s.hires), alloc: allocMap(s.alloc), priority: s.priority as SetupPlan['priority'], side: s.side as SetupPlan['side'],
    ad: s.ad as number, applyLoan: s.applyLoan as boolean, flex: s.flex === undefined ? true : s.flex === true,
  }
}

function planOf(x: unknown, month: number): MonthPlan {
  need(isObj(x) && (x as { month?: unknown }).month === month, `${month}개월차 기록이 비었거나 순서가 다릅니다`)
  const p = x as Record<string, unknown>
  const out: MonthPlan = { month }
  if (p.alloc !== undefined) out.alloc = allocMap(p.alloc)
  if (p.priority !== undefined) { need(oneOf(p.priority, ['product', 'balanced', 'delivery']), '우선순위 값 오류'); out.priority = p.priority as MonthPlan['priority'] }
  if (p.side !== undefined) { need(oneOf(p.side, ['none', 'education', 'diagnosis', 'consulting']), '보조 상품 값 오류'); out.side = p.side as MonthPlan['side'] }
  if (p.workMode !== undefined) { need(oneOf(p.workMode, ['normal', 'crunch', 'rest']), '근무 방식 값 오류'); out.workMode = p.workMode as MonthPlan['workMode'] }
  if (p.focus !== undefined) { need(oneOf(p.focus, ['none', 'interview', 'quality', 'sales', 'docs', 'ship']), '집중 값 오류'); out.focus = p.focus as MonthPlan['focus'] }
  if (p.ad !== undefined) { need(oneOf(p.ad, [0, 100, 300, 600]), '홍보비 값 오류'); out.ad = p.ad as number }
  if (p.price !== undefined) { need(int(p.price, 1, 9), '가격 값 오류'); out.price = p.price as number }
  if (p.founderPay !== undefined) { need(oneOf(p.founderPay, [0, 150, 250, 350]), '대표 급여 값 오류'); out.founderPay = p.founderPay as number }
  if (p.autoSign !== undefined) { need(oneOf(p.autoSign, ['ask', 'capacity', 'all', 'none']), '자동 서명 값 오류'); out.autoSign = p.autoSign as MonthPlan['autoSign'] }
  if (p.flex !== undefined) out.flex = p.flex === true
  if (p.events !== undefined) out.events = choiceMap(p.events)
  if (p.offers !== undefined) out.offers = choiceMap(p.offers, ['sign', 'advance', 'descope', 'decline']) as MonthPlan['offers']
  if (p.seen !== undefined) out.seen = ids(p.seen, 40)
  if (p.hires !== undefined) out.hires = hireList(p.hires)
  if (p.letGo !== undefined) out.letGo = ids(p.letGo, 9)
  if (p.postJob !== undefined) out.postJob = p.postJob === true
  if (p.release !== undefined) { need(oneOf(p.release, ['launch', 'beta', 'hold']), '출시 값 오류'); out.release = p.release as MonthPlan['release'] }
  if (p.applyLoan !== undefined) out.applyLoan = p.applyLoan === true
  if (p.pitch !== undefined) out.pitch = p.pitch === true
  if (p.term !== undefined) { need(oneOf(p.term, ['accept', 'decline']), '투자 결정 값 오류'); out.term = p.term as MonthPlan['term'] }
  if (p.pivot !== undefined) { need(oneOf(p.pivot, ['onboarding', 'module', 'audit', 'poc', 'license']), '전환 값 오류'); out.pivot = p.pivot as MonthPlan['pivot'] }
  if (p.hr !== undefined) { need(isObj(p.hr) && Object.keys(p.hr as object).length <= 9, '인사 기록이 올바르지 않습니다'); out.hr = choiceMap(p.hr, ['promote', 'bonus', 'train', 'keep']) as MonthPlan['hr'] }
  if (p.move !== undefined) { need(isObj(p.move) && Object.keys(p.move as object).length <= 9, '인사이동 기록이 올바르지 않습니다'); out.move = choiceMap(p.move, ['wish', 'need', 'stay']) as MonthPlan['move'] }
  if (p.raise !== undefined) { need(oneOf(p.raise, [0, 3, 6]), '인상률 값 오류'); out.raise = p.raise as MonthPlan['raise'] }
  if (p.crisis !== undefined) { need(Array.isArray(p.crisis) && p.crisis.length <= 3 && p.crisis.every(c => oneOf(c, ['factoring', 'bridge', 'cut'])), '위기 대응 값 오류'); out.crisis = (p.crisis as NonNullable<MonthPlan['crisis']>).slice() }
  if (p.windDown !== undefined) out.windDown = p.windDown === true
  if (p.relic !== undefined) { need(RELICS.some(r => r.id === p.relic), '알 수 없는 비법이 있습니다'); out.relic = p.relic as string }
  if (p.play !== undefined) out.play = scoreMap(p.play, DUELS.map(d => d.id), 100)
  if (p.haggle !== undefined) out.haggle = scoreMap(p.haggle, null, HAGGLE_MAX)
  if (p.ult !== undefined) { need(oneOf(p.ult, ['push', 'collect', 'dodge']), '기세 값 오류'); out.ult = p.ult as MonthPlan['ult'] }
  if (p.stand !== undefined) {
    const s = p.stand
    need(isObj(s) && STANDS.some(d => d.id === s.how) && (s.score === undefined || int(s.score, 0, 100)), '마지막 승부 값 오류')
    const v = s as unknown as NonNullable<MonthPlan['stand']>
    out.stand = { how: v.how, ...(v.score === undefined ? {} : { score: v.score }) }
  }
  if (p.auto === true) out.auto = true
  return out
}

export function validateRun(x: unknown): Run {
  need(isObj(x) && isObj((x as Record<string, unknown>).config), '게임 설정이 없습니다')
  const r = x as { config: Record<string, unknown>; setup: unknown; plans: unknown }
  const seed = typeof r.config.seed === 'string' ? normalizeSeed(r.config.seed) : null
  need(!!seed, '시드가 올바르지 않습니다')
  need(oneOf(r.config.difficulty, ['story', 'normal', 'hard', 'nightmare']) && SCENARIO.capitals.some(c => c.id === r.config.capital), '난이도나 자본금이 올바르지 않습니다')
  // 옛 시나리오로 시작한 판은 그 시나리오로 이어 간다
  const scenarioVersion = oneOf(r.config.scenarioVersion, [GOVERNANCE_SCENARIO, SCENARIO_VERSION, CALM_SCENARIO] as const) ? r.config.scenarioVersion : OLD_SCENARIO
  const governed = scenarioVersion === GOVERNANCE_SCENARIO
  const fresh = governed || scenarioVersion === SCENARIO_VERSION, short = fresh && r.config.months === 12
  need(!governed || !r.config.daily, '오늘의 한 판과 일반 판의 기록이 섞여 있습니다')
  need(fresh || r.config.difficulty !== 'nightmare', '난이도가 올바르지 않습니다')
  need(Array.isArray(r.plans) && r.plans.length <= (short ? 12 : 60), '월별 기록이 올바르지 않습니다')
  const setup = setupOf(r.setup)
  const plans = (r.plans as unknown[]).map((p, i) => planOf(p, i + 1))
  if (governed) {
    const seat = readAppointment((r.setup as Record<string, unknown>).appointment)
    if (seat) setup.appointment = seat
    for (const [i, p] of plans.entries()) {
      const next = readAppointment((r.plans as Record<string, unknown>[])[i].appointment)
      if (next) p.appointment = next
    }
  }
  return {
    config: { scenarioVersion, seed: seed!, difficulty: r.config.difficulty as Run['config']['difficulty'], capital: r.config.capital as number, ...(r.config.tutorial === true ? { tutorial: true } : {}), ...(short ? { months: 12 as const, ...(str(r.config.daily, 10, /^20\d\d-\d\d-\d\d$/) ? { daily: r.config.daily } : {}) } : {}) },
    setup, plans,
  }
}

/** 1판 저장(자본금이 cash, 배분 자동 보정과 seen이 없던 형식)을 2판으로 옮긴다. */
export function migrate(x: Record<string, unknown>): Record<string, unknown> {
  if (x.schema === SCHEMA_VERSION) return x
  if (x.schema === 1) {
    const old = x as { config: Record<string, unknown>; setup: Record<string, unknown>; months?: unknown[]; id?: string; savedAt?: string }
    need(isObj(old.config) && isObj(old.setup) && Array.isArray(old.months), '1판 저장 형식이 손상되었습니다')
    return {
      app: 'runway', schema: SCHEMA_VERSION, engine: 'old', scenario: OLD_SCENARIO, id: old.id ?? 'imported', savedAt: old.savedAt ?? '', digest: '', turn: old.months!.length,
      run: { config: { ...old.config, capital: old.config.capital ?? old.config.cash }, setup: { ...old.setup, flex: false }, plans: old.months!.map((m, i) => ({ ...(m as object), month: i + 1 })) },
    }
  }
  throw new Bad(`저장 형식 ${String(x.schema)}판은 읽을 수 없습니다`)
}

export function makeSave(run: Run, state: GameState, id: string, savedAt: string, parent?: SaveFile['parent'], pace?: PaceId): SaveFile {
  return { app: 'runway', schema: SCHEMA_VERSION, engine: ENGINE_VERSION, scenario: run.config.scenarioVersion, id, savedAt, run, digest: digest(state), turn: state.turn, ...(state.outcome ? { ending: state.outcome.ending } : {}), ...(parent ? { parent } : {}), ...(pace ? { pace } : {}) }
}
export const encodeSave = (s: SaveFile) => JSON.stringify(s)

/** 파일·저장소에서 온 글을 검사해 되살린다. 조금이라도 이상하면 실패로 끝내고 기존 저장은 건드리지 않는다. */
export function decodeSave(text: string): Decoded {
  try {
    if (new TextEncoder().encode(text).length > MAX_BYTES) return { ok: false, why: '파일이 2MB보다 큽니다' }
    let raw: unknown
    try { raw = JSON.parse(text) } catch { return { ok: false, why: 'JSON 파일이 아닙니다' } }
    if (!isObj(raw) || raw.app !== 'runway') return { ok: false, why: 'RUNWAY 저장 파일이 아닙니다' }
    const x = migrate(raw)
    let run = validateRun(x.run)
    const phases: GameState['phase'][] = []
    let state = replay(run, Infinity, s => phases.push(s.phase)), back: { crisis: number; to: number } | undefined
    // 예전 판이라도 다시 계산한 결과가 그때와 똑같으면 그대로 이어 한다
    const kept = x.digest !== '' && x.digest === digest(state)
    // 규칙이 바뀌었다고 멀쩡히 두던 판이 닫히지 않게, 위기가 오기 석 달 전으로 되돌려 이어 하게 한다.
    if (!kept && x.engine !== ENGINE_VERSION && x.engine !== 'old' && x.ending === undefined && state.phase !== 'running') {
      const crisis = phases.findIndex(p => p !== 'running') + 1, to = Math.max(0, crisis - 3)
      back = { crisis, to }
      run = { ...run, plans: run.plans.slice(0, to) }
      state = replay(run)
    }
    if (state.turn !== run.plans.length) {
      // 계산식이 바뀐 예전 판은 더 일찍 끝날 수 있다. 그때까지의 결정만 남기고 다시 계산한 결과를 쓴다. 같은 판이면 손상으로 본다.
      if (x.engine === ENGINE_VERSION || state.phase !== 'ended') return { ok: false, why: '기록한 달 수와 계산 결과가 맞지 않습니다' }
      run = { ...run, plans: run.plans.slice(0, state.turn) }
    }
    const dg = digest(state)
    const parent = isObj(x.parent) && str(x.parent.id, 40, KEY) && int(x.parent.month, 0, 60) && str(x.parent.title, 80) ? { id: x.parent.id, month: x.parent.month, title: cleanName(x.parent.title) } : undefined
    const save = makeSave(run, state, str(x.id, 40, KEY) ? x.id : 'imported', str(x.savedAt, 40) ? x.savedAt : '', parent, oneOf(x.pace, ['fast', 'standard', 'hardcore'] as const) ? x.pace : undefined)
    return { ok: true, save, state, changed: !kept && (x.engine !== ENGINE_VERSION || (x.digest !== '' && x.digest !== dg)), ...(back ? { back } : {}) }
  } catch (e) {
    return { ok: false, why: e instanceof Bad ? e.message : '저장 파일을 읽는 중 문제가 생겼습니다' }
  }
}
