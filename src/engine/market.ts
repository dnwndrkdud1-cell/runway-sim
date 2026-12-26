import { COEF, CONTACTS, DifficultyDef, EVENTS, FLASH, WAVES, WAVE_MONTHS, difficultyOf } from './data'
import { clamp, expq, sinq, u, weightedIndex } from './rng'
import { calm, calmSchedule, levelOf } from './storm'
import type { DifficultyId, GameConfig, GameState, MarketState, ModKey } from './types'
import { isOld, lastOf } from './version'

export const marketSeedOf = (c: GameConfig) => c.marketSeed ?? c.seed

const pathCache = new Map<string, MarketState[]>()
const scheduleCache = new Map<string, (string | null)[]>()
const remember = <T,>(m: Map<string, T>, k: string, v: T) => {
  if (m.size > 400) m.delete(m.keys().next().value as string)
  m.set(k, v)
  return v
}

/** 시드만으로 정해지는 60개월 시장 경로. 팀이나 선택은 여기에 개입하지 않는다. */
export function marketPath(seed: string, difficulty: DifficultyId): MarketState[] {
  const key = seed + '|' + difficulty
  const hit = pathCache.get(key)
  if (hit) return hit
  const d: DifficultyDef = difficultyOf(difficulty)
  const v = d.volatility
  const n = (t: number, k: string) => u(seed, 'market', t, k) * 2 - 1
  const ph1 = u(seed, 'market', 'phase', 'demand')
  const ph2 = u(seed, 'market', 'phase', 'funding')
  const out: MarketState[] = []
  let ar = 0, comp = 0, fund = 0, cost = 0
  for (let t = 0; t <= 61; t++) {
    ar = ar * 0.78 + n(t, 'demand') * 0.055 * v
    comp = comp * 0.85 + n(t, 'comp') * 2.6 * v
    fund = fund * 0.8 + n(t, 'fund') * 6 * v
    cost = cost * 0.85 + n(t, 'cost') * 0.02 * v
    out.push({
      month: t,
      demand: clamp(d.demand * (1 + 0.1 * v * sinq(2 * Math.PI * (t / 27 + ph1)) + ar), 0.5, 1.6),
      competition: clamp(COEF.compete.start + t * COEF.compete.slope + comp, 5, 88),
      modelCost: clamp(expq(-0.006 * t) + cost, 0.45, 1.3),
      cloudCost: clamp(1 + 0.002 * t + cost * 0.6, 0.8, 1.4),
      funding: clamp(50 + 27 * sinq(2 * Math.PI * (t / 33 + ph2)) + fund, 5, 95),
      loanRate: clamp(COEF.loan.rate + n(t, 'rate') * 0.003 * v, 0.02, 0.09),
      labor: clamp(50 + n(t, 'labor') * 14 * v, 10, 90),
    })
  }
  return remember(pathCache, key, out)
}

/** 이 회사의 외부 사건 일정. 폭풍이 있는 판에서는 폭풍을 뺀 나머지 달의 소식이다(폭풍 달의 자리에는 그달의 첫 일이 적힌다). */
export function scheduleOf(c: GameConfig): (string | null)[] {
  if (calm(c)) return externalSchedule(marketSeedOf(c), c.difficulty, isOld(c))
  const seed = c.pathSeed ?? marketSeedOf(c), key = `${seed}|${c.difficulty}|storm${lastOf(c)}`, hit = scheduleCache.get(key)
  if (hit) return hit
  const waves: (string | null)[] = Array(62).fill(null)
  wavesFor(seed).forEach((id, i) => { waves[WAVE_MONTHS[i]] = id })
  return remember(scheduleCache, key, calmSchedule(c, waves, EVENTS.filter(e => e.scope === 'external')))
}
/** 해마다 1월에 오는 그해의 파도. 순서는 시드가 섞는다. */
const wavesFor = (seed: string) => WAVES.map(w => ({ id: w.id, k: u(seed, 'market', 'wave', w.id) })).sort((a, b) => a.k - b.k).slice(0, WAVE_MONTHS.length).map(x => x.id)
/** 월별 외부 사건 일정. 시드와 난이도만으로 정해지며 월 최대 1건. */
export function externalSchedule(seed: string, difficulty: DifficultyId, old = false): (string | null)[] {
  const key = seed + '|' + difficulty + (old ? '|2' : '')
  const hit = scheduleCache.get(key)
  if (hit) return hit
  const rate = difficultyOf(difficulty).eventRate
  const ext = EVENTS.filter(e => e.scope === 'external' && (!old || !e.since))
  const last: Record<string, number> = {}
  const out: (string | null)[] = Array(62).fill(null)
  let gap = 0
  const waves = wavesFor(seed)
  for (let t = 2; t <= 60; t++) {
    gap++
    const y = WAVE_MONTHS.indexOf(t)
    if (y >= 0) { out[t] = waves[y]; gap = 0; continue }
    // 오래 조용했으면 조금씩 확률이 오르고, 연속 충격은 줄인다.
    const p = clamp(rate + (gap - 3) * 0.07, 0.04, 0.72)
    if (u(seed, 'market', t, 'occurs') >= p) continue
    const w = ext.map(e => (t >= (e.minMonth ?? 1) && t - (last[e.id] ?? -99) >= e.cooldown ? e.weight : 0))
    const i = weightedIndex(w, u(seed, 'market', t, 'which'))
    if (i < 0) continue
    out[t] = ext[i].id
    last[ext[i].id] = t
    gap = 0
  }
  if (old) addOldFlash(seed, difficulty, out)
  else addFlash(seed, difficulty, out)
  return remember(scheduleCache, key, out)
}

type Flash = 'chance' | 'blow' | 'net'
/** 시드가 섞어 놓은 순서대로 하나씩 꺼낸다. 아직 이른 것은 건너뛴다. */
function flashDeck(seed: string, old: boolean) {
  const deck = (k: Flash) => FLASH.filter(f => f.flash === k && (!old || !f.since)).map(f => ({ id: f.id, from: f.minMonth ?? 1, cal: f.cal, k: u(seed, 'market', 'flash', f.id) })).sort((a, b) => a.k - b.k)
  const left: Record<Flash, { id: string; from: number; cal?: number[] }[]> = { chance: deck('chance'), blow: deck('blow'), net: deck('net') }
  return (k: Flash, t: number, out: (string | null)[]) => { const i = left[k].findIndex(x => x.from <= t && (!x.cal || x.cal.includes(((t - 1) % 12) + 1))); if (i >= 0) out[t] = left[k].splice(i, 1)[0].id }
}
/** 해마다 오는 기회, 악재, 모임의 수. 첫 해는 하나씩, 그 뒤로는 모임 한 번에 기회와 악재가 셋이다. 어려울수록 악재가 많다. */
const PLAN: Record<DifficultyId, Flash[][]> = (() => {
  const good: Flash[] = ['chance', 'chance', 'blow'], hard: Flash[] = ['chance', 'blow', 'blow'], first: Flash[] = ['chance', 'blow']
  return { story: [first, good, good, good, good], normal: [first, good, hard, good, hard], hard: [first, hard, hard, hard, hard], nightmare: [first, hard, hard, hard, hard] }
})()
/** 1월(파도), 7월(인사이동), 11월(인사 시즌), 12월(회고)을 비우고, 두 달 이상 떨어뜨려 놓는다. 모임 다음 달에는 명함이 온다. */
function addFlash(seed: string, difficulty: DifficultyId, out: (string | null)[]): void {
  const put = flashDeck(seed, false), open = [2, 3, 4, 5, 6, 8, 9, 10], meet = [2, 3, 4, 5, 8, 9]
  const sets = (n: number, from = 0): number[][] => (n ? open.slice(from).flatMap((d, i) => sets(n - 1, from + i + 1).filter(r => !r.length || r[0] - d >= 2).map(r => [d, ...r])) : [[]])
  PLAN[difficulty].forEach((kinds, y) => {
    // 첫 해에는 3~5월에 첫 기회가, 6월 뒤에 첫 악재가 온다. 그다음부터는 순서도 시드가 섞는다.
    const ways = sets(kinds.length + 1).flatMap(days => days.filter(d => meet.includes(d)).map(net => ({ net, rest: days.filter(d => d !== net) }))).filter(w => y > 0 || (w.rest[0] >= 3 && w.rest[0] <= 5 && w.rest[1] >= 6 && w.net >= 4))
    const w = ways[Math.floor(u(seed, 'market', 'flash', y, 'days') * ways.length)]
    const order = y ? kinds.map((k, i) => ({ k, r: u(seed, 'market', 'flash', y, i) })).sort((a, b) => a.r - b.r).map(x => x.k) : kinds
    put('net', y * 12 + w.net, out)
    w.rest.forEach((d, i) => put(order[i], y * 12 + d, out))
  })
}
/** 그해 모임에서 만나는 사람. 한 판에 같은 사람을 두 번 만나지 않는다. */
export const contactAt = (seed: string, t: number) => CONTACTS.map(c => ({ c, k: u(seed, 'market', 'contact', c.id) })).sort((a, b) => a.k - b.k)[Math.floor((t - 1) / 12) % CONTACTS.length].c

/** 그해 만나는 사람에게서 볼 수상한 것의 수. 다섯 해 동안 0, 1, 2, 3이 한 번씩은 온다. 남은 한 번은 가장 헷갈리는 1이나 2다. */
export const doubtAt = (seed: string, t: number): number => [0, 1, 2, 3, u(seed, 'market', 'doubt', 'more') < 0.5 ? 1 : 2].map((d, i) => ({ d, k: u(seed, 'market', 'doubt', i) })).sort((a, b) => a.k - b.k)[Math.floor((t - 1) / 12) % 5].d

/* ── 옛 시나리오의 일정 ── */
const OLD_PLAN: Record<DifficultyId, ('chance' | 'blow')[][]> = {
  story: [['chance', 'blow'], ...Array.from({ length: 4 }, () => ['chance', 'chance', 'blow'] as ('chance' | 'blow')[])],
  normal: [['chance', 'blow'], ['chance', 'chance', 'blow'], ['chance', 'blow', 'blow'], ['chance', 'chance', 'blow'], ['chance', 'blow', 'blow']],
  hard: [['chance', 'blow'], ...Array.from({ length: 4 }, () => ['chance', 'blow', 'blow'] as ('chance' | 'blow')[])],
  nightmare: [],
}
/** 1월(파도), 11월(인사 시즌), 12월(회고)은 비우고 2~10월에 놓는다. 다른 소식이 없는 달을 먼저 쓴다. */
function addOldFlash(seed: string, difficulty: DifficultyId, out: (string | null)[]): void {
  const deal = flashDeck(seed, true), put = (k: 'chance' | 'blow', t: number) => deal(k, t, out)
  const quiet = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i).map(t => ({ t, k: u(seed, 'market', t, 'flash') + (out[t] ? 1 : 0) })).sort((a, b) => a.k - b.k).map(x => x.t)
  OLD_PLAN[difficulty].forEach((kinds, y) => {
    // 첫 해에는 3~5월에 기회가, 그 뒤 10월 전에 악재가 온다. 그다음부터는 순서도 시드가 섞는다.
    if (!y) { const a = quiet(3, 5)[0]; put('chance', a); put('blow', quiet(Math.max(6, a + 2), 10)[0]); return }
    const days: number[] = []
    for (const t of quiet(y * 12 + 2, Math.min(57, y * 12 + 10))) if (days.length < kinds.length && days.every(d => Math.abs(d - t) >= 2)) days.push(t)
    const order = kinds.map((k, i) => ({ k, r: u(seed, 'market', 'flash', y, i) })).sort((a, b) => a.r - b.r).map(x => x.k)
    days.sort((a, b) => a - b).forEach((t, i) => put(order[i], t))
  })
}

export const modMul = (s: GameState, key: ModKey, t: number) =>
  s.mods.reduce((a, m) => (m.key === key && m.mul !== undefined && t >= m.from && t <= m.until ? a * m.mul : a), 1)
export const modAdd = (s: GameState, key: ModKey, t: number) =>
  s.mods.reduce((a, m) => (m.key === key && m.add !== undefined && t >= m.from && t <= m.until ? a + m.add : a), 0)

/** 비슷한 서비스가 늘어 고객이 깎아 부르는 비율(0~0.35). 차별화가 쌓이면 줄어든다. 새로 들어오는 본 계약의 금액에만 걸린다. */
export function pricePressure(s: GameState): number {
  const k = COEF.press
  return clamp((s.market.competition - k.from - s.diff * k.diff) * k.k, 0, k.max)
}

/** 그 달의 시장 = 시드 경로 × 아직 유효한 사건 효과 */
export function marketAt(s: GameState, t: number): MarketState {
  const b = marketPath(s.config.pathSeed ?? marketSeedOf(s.config), s.config.difficulty)[clamp(t, 0, 61)]
  if (s.config.fixture?.noMarket) return { ...b, month: t, demand: 1, competition: 30, modelCost: 1, cloudCost: 1, funding: 50, loanRate: COEF.loan.rate }
  const cold = levelOf(s.config).demand / difficultyOf(s.config.difficulty).demand
  return {
    month: t,
    demand: clamp(b.demand * cold * modMul(s, 'demand', t), 0.3, 2),
    competition: clamp(b.competition + modAdd(s, 'competition', t), 0, 95),
    modelCost: clamp(b.modelCost * modMul(s, 'modelCost', t), 0.15, 3),
    cloudCost: clamp(b.cloudCost * modMul(s, 'cloudCost', t), 0.4, 2),
    funding: clamp(b.funding * modMul(s, 'vc', t), 3, 98),
    loanRate: clamp(b.loanRate + modAdd(s, 'loanRate', t), 0.01, 0.15),
    labor: b.labor,
  }
}
