import { FLASH, difficultyOf, ropeEvent, sectorOf, twistEvent, type DifficultyDef, type Effect, type EventDef } from './data'
import { DUELS, RELICS, STORM, TWISTS, hookOf, relicOf, type Stance } from './relic'
import { clamp, roundTo, u, weightedIndex } from './rng'
import type { GameConfig, GameState } from './types'
import { isStormy, lastOf } from './version'

/**
 * 폭풍: 해마다 한 번, 악재와 기회가 몰려오는 석 달. 언제 오고, 규칙이 어떻게 뒤틀리고, 무엇이 닥치는지는 시드와 난이도로만 정해진다.
 * 내가 정하는 것은 맞는 자세뿐이다.
 */
export interface Storm { n: number; /** 알림이 오는 달 */ eve: number; start: number; end: number; /** 비법을 고르는 달 */ after: number; twist: string; duel: string; /** 그해에 모임이 열리는 달. 없으면 0 */ meet: number }
export interface StormCards { blows: string[]; chance: string | null; duel: string | null }

/** 예행 계산(PREVIEW)에서도 일정만은 진짜 시드로 읽는다 */
const seedOf = (c: GameConfig) => c.pathSeed ?? c.marketSeed ?? c.seed
const keyOf = (c: GameConfig) => `${seedOf(c)}|${c.difficulty}|${lastOf(c)}`
const remember = <T,>(m: Map<string, T>, k: string, v: T) => { if (m.size > 400) m.delete(m.keys().next().value as string); m.set(k, v); return v }
/** 폭풍이 없는 판: 옛 시나리오, 첫 세 달 연습, 시험용 고정 조건 */
export const calm = (c: GameConfig) => !isStormy(c) || !!c.tutorial || !!c.fixture

/** 이 판의 난이도 값. 폭풍이 있는 판은 시장이 조금 더 차갑고 입금이 더 늦다. */
export const levelOf = (c: GameConfig): DifficultyDef => { const d = difficultyOf(c.difficulty); return d.bold && !calm(c) ? { ...d, ...d.bold } : d }

const storms = new Map<string, Storm[]>()
export function stormsOf(c: GameConfig): Storm[] {
  if (calm(c)) return []
  const key = keyOf(c), hit = storms.get(key)
  if (hit) return hit
  const seed = seedOf(c), len = STORM.months[c.difficulty], short = lastOf(c) <= 12
  const order = <T extends { id: string }>(l: T[], k: string) => l.map(x => ({ id: x.id, r: u(seed, 'market', k, x.id) })).sort((a, b) => a.r - b.r).map(x => x.id)
  const twists = order(TWISTS, 'twist'), duels = order(DUELS, 'duel')
  const at = (n: number, start: number, size: number, meet: number): Storm => ({ n, eve: start - 1, start, end: start + size - 1, after: start + size, twist: twists[n], duel: duels[n % duels.length], meet })
  // 열두 달 판에는 폭풍이 두 번 온다
  if (short) return remember(storms, key, [at(0, 4, len, 2), at(1, 8, len, 0)])
  return remember(storms, key, Array.from({ length: 5 }, (_, y) => {
    const r = (k: string, n: number) => Math.floor(u(seed, 'market', 'storm', y, k) * n)
    if (!y) return at(0, 8, 2, 3 + r('meet', 3))
    const from = [3, 4, 8][r('start', 3)]
    return at(y, y * 12 + from, len, y * 12 + (from === 8 ? [3, 4, 5][r('meet', 3)] : 8 + r('meet', 2)))
  }))
}
/** 폭풍이 있는 판의 업종별 문의·체험 배수 */
export const flowOf = (s: GameState) => (calm(s.config) ? 1 : STORM.flow[s.sector])
export const stormAt = (c: GameConfig, t: number): { storm: Storm; i: number; of: number } | null => { const x = stormsOf(c).find(s => t >= s.start && t <= s.end); return x ? { storm: x, i: t - x.start, of: x.end - x.start + 1 } : null }
export const eveAt = (c: GameConfig, t: number) => stormsOf(c).find(s => s.eve === t) ?? null

const decks = new Map<string, Map<number, StormCards>>()
/** 폭풍 달마다 닥치는 것. 같은 일은 다 돌기 전에 다시 오지 않는다. */
export function stormCards(c: GameConfig): Map<number, StormCards> {
  const key = keyOf(c), hit = decks.get(key)
  if (hit) return hit
  const seed = seedOf(c), out = new Map<number, StormCards>()
  const deck = (k: 'blow' | 'chance') => FLASH.filter(f => f.flash === k).map(f => ({ id: f.id, from: f.minMonth ?? 1, cal: f.cal, last: -99, r: u(seed, 'market', 'flash', f.id) })).sort((a, b) => a.r - b.r)
  const left = { blow: deck('blow'), chance: deck('chance') }
  const take = (k: 'blow' | 'chance', t: number): string | null => {
    const ok = left[k].filter(x => x.from <= t && (!x.cal || x.cal.includes(((t - 1) % 12) + 1)) && t - x.last >= 14)
    const x = ok.sort((a, b) => a.last - b.last || a.r - b.r)[0]
    if (!x) return null
    x.last = t
    return x.id
  }
  for (const s of stormsOf(c)) for (let t = s.start; t <= s.end; t++) {
    const i = t - s.start, last = t === s.end, n = STORM.blows[c.difficulty][last ? 2 : i]
    out.set(t, { blows: Array.from({ length: n }, () => take('blow', t)).filter((x): x is string => !!x), chance: last ? null : take('chance', t), duel: last ? s.duel : null })
  }
  return remember(decks, key, out)
}

/** 폭풍이 있는 판의 바깥 소식. 폭풍과 그 앞뒤 달은 비우고, 나머지 달에도 덜 온다. */
export function calmSchedule(c: GameConfig, waves: (string | null)[], ext: EventDef[]): (string | null)[] {
  const seed = seedOf(c), rate = difficultyOf(c.difficulty).eventRate * STORM.eventRate, cards = stormCards(c), all = stormsOf(c), last = lastOf(c)
  const out: (string | null)[] = Array(62).fill(null), used: Record<string, number> = {}
  let gap = 0
  for (let t = 2; t <= last; t++) {
    gap++
    const x = cards.get(t)
    if (x) { out[t] = x.blows[0] ?? x.chance; gap = 0; continue }
    if (waves[t]) { out[t] = waves[t]; gap = 0; continue }
    const s = all.find(q => t >= q.eve && t <= q.after)
    if (s || all.some(q => q.meet && (t === q.meet + 1))) continue
    if (all.some(q => q.meet === t)) { out[t] = 'net'; gap = 0; continue }
    if (u(seed, 'market', t, 'occurs') >= clamp(rate + (gap - 3) * 0.06, 0.03, 0.6)) continue
    const i = weightedIndex(ext.map(e => (t >= (e.minMonth ?? 1) && t - (used[e.id] ?? -99) >= e.cooldown ? e.weight : 0)), u(seed, 'market', t, 'which'))
    if (i < 0) continue
    out[t] = ext[i].id
    used[ext[i].id] = t
    gap = 0
  }
  // 모임 초대장은 판마다 다른 순서로 온다
  const net = FLASH.filter(f => f.flash === 'net').map(f => ({ id: f.id, r: u(seed, 'market', 'flash', f.id) })).sort((a, b) => a.r - b.r)
  let n = 0
  return out.map(id => (id === 'net' ? net[n++ % net.length].id : id))
}

/* ───────────── 세기 ───────────── */

/** 올라가면 나쁜 것들 */
export const BAD_UP = ['defect', 'debt', 'fatigue', 'competition', 'modelCost', 'payDelay', 'churn', 'cloudCost', 'loanRate', 'cycle', 'direct', 'acceptQa', 'acceptSecure']
/** 우리에게 나쁜 효과인가 */
export const isBad = (e: Effect): boolean => e.k === 'cost' || (e.k === 'effort' && e.v > 0) || e.k === 'delayPipeline' || (e.k === 'stat' && e.v > 0 === BAD_UP.includes(e.s)) || (e.k === 'mod' && (e.mul !== undefined ? e.mul > 1 : (e.add ?? 0) > 0) === BAD_UP.includes(e.m))
const swell = (e: Effect, k: number): Effect => {
  if (k === 1) return e
  switch (e.k) {
    case 'cost': case 'gain': return { ...e, v: roundTo(e.v * k, 10) }
    case 'effort': return { ...e, v: Math.round(e.v * k * 10) / 10 }
    case 'stat': return { ...e, v: Math.round(e.v * k) || Math.sign(e.v) }
    case 'job': return { ...e, amount: roundTo(e.amount * k, 50) }
    case 'mod': return { ...e, ...(e.mul !== undefined ? { mul: Math.round(clamp(1 + (e.mul - 1) * k, 0.3, 3) * 100) / 100 } : {}), ...(e.add !== undefined ? { add: Math.abs(e.add) >= 1 ? Math.round(e.add * k) : Math.round(e.add * k * 1000) / 1000 } : {}) }
    default: return e
  }
}
export const stanceOf = (s: GameState): Stance => (s.flags.stance === 1 ? 'guard' : s.flags.stance === 3 ? 'bet' : 'hold')
/** 폭풍 달의 악재와 기회가 보통보다 몇 배인가: 달이 갈수록, 자세에 따라, 난이도와 비법에 따라 */
export function stormForce(s: GameState, t: number): { blow: number; cash: number; chance: number } {
  const x = stormAt(s.config, t)
  if (!x) return { blow: 1, cash: 1, chance: 1 }
  const step = STORM.steps[x.i] ?? 1, k = STORM.stance[stanceOf(s)], hard = difficultyOf(s.config.difficulty).storm, y = Math.min(4, Math.floor((t - 1) / 12))
  const blow = step * STORM.year.blow[y] * k.blow * hard * Math.max(0.4, 1 + hookOf(s, 'blow'))
  return { blow: Math.min(STORM.cap.force, blow), cash: blow * STORM.cash * STORM.purse[s.sector], chance: step * STORM.year.chance[y] * k.chance * (1 + hookOf(s, 'chance')) }
}
export function stormDef(def: EventDef, s: GameState, t: number): EventDef {
  if (!stormAt(s.config, t)) return def
  const f = stormForce(s, t), spend = s.months[s.months.length - 1]?.opOut ?? 0, most = clamp(STORM.cap.wealth * (s.cash - s.restricted), STORM.cap.spend * spend, STORM.cap.most * spend)
  if (def.flash === 'blow') {
    const costs = (l: Effect[]) => l.map(e => (e.k === 'cost' ? e.v : 0)), P = STORM.pay
    // 어떤 악재든 통장부터 때린다. 돈으로 막는 답은 그보다 싸게 매겨, 몸으로 때우는 답과 견줄 만하게 한다
    const hit: Effect[] = def.impact.some(e => e.k === 'cost') ? [] : [{ k: 'cost', v: STORM.hit, label: `${def.name}, 급히 나간 돈` }]
    // 한도에 걸려도 답끼리의 비율이 그대로이도록, 가장 비싼 값이 한도에 닿는 배수 하나를 모든 값에 똑같이 쓴다
    const top = Math.max(1, ...costs([...hit, ...def.impact]), ...def.choices.flatMap(c => costs([...c.effects, ...(c.bet?.lose ?? [])]).map(v => v * P))), k = Math.min(f.cash, most / top)
    const g = (l: Effect[], pay = 1) => l.map((e): Effect => (e.k === 'cost' ? { ...e, v: Math.max(e.v, roundTo(e.v * k * pay, 10)) } : isBad(e) ? swell(e, f.blow) : e))
    return { ...def, impact: g([...hit, ...def.impact]), choices: def.choices.map(c => ({ ...c, effects: g(c.effects, P), ...(c.bet ? { bet: { ...c.bet, lose: g(c.bet.lose, P) } } : {}) })) }
  }
  if (def.flash === 'chance') { const g = (l: Effect[]) => l.map(e => (isBad(e) ? e : swell(e, f.chance))); return { ...def, choices: def.choices.map(c => ({ ...c, effects: g(c.effects), ...(c.bet ? { bet: { ...c.bet, win: g(c.bet.win) } } : {}) })) } }
  return def
}

/* ───────────── 폭풍 전야 ───────────── */

/** 변수는 해가 갈수록, 어려울수록 어두운 면이 심해진다. 밝은 면은 그대로다. */
export function twistDef(id: string, s: GameState, storm: Storm): EventDef {
  const k = STORM.year.twist[Math.min(4, Math.floor((storm.start - 1) / 12))] * difficultyOf(s.config.difficulty).storm, def = twistEvent(TWISTS.find(q => q.id === id)!, sectorOf(s.sector).model === 'saas', storm.end - storm.start + 1)
  return { ...def, impact: def.impact.map(e => (isBad(e) ? swell(e, k) : e)) }
}

/* ───────────── 동아줄 ───────────── */

export const ropesLeft = (s: GameState) => STORM.life.max[s.config.difficulty] + hookOf(s, 'life') - (s.flags.ropes ?? 0)
/** 줄이 버티는 무게에는 한도가 있다. 고정비가 큰 회사는 넘는 몫을 일부만 건진다. */
const bear = (burn: number) => Math.min(burn, STORM.life.light) + Math.max(0, burn - STORM.life.light) * STORM.life.rest
/** 매듭에 묶인 돈. 화면에 적힌 금액이 그대로 들어온다. */
export const ropeDef = (s: GameState, burn: number, t: number): EventDef => ropeEvent(sectorOf(s.sector).model === 'saas', c => roundTo(bear(burn) * c.cash * (0.92 + 0.16 * u(seedOf(s.config), 'market', t, 'rope', c.id)), 10))

/* ───────────── 비법 고르기 ───────────── */

/** 이 달에 고를 비법들. 첫 비법은 둘째 달에, 그 뒤로는 폭풍이 지난 다음 달에 온다. */
export function draftOf(s: GameState, t: number): string[] | null {
  if (calm(s.config) || s.phase === 'ended') return null
  const storm = stormsOf(s.config).find(x => x.after === t)
  if (t !== 2 && !storm) return null
  const seed = seedOf(s.config), n = 3 + (storm && s.duels.some(d => d.month === storm.end && d.won) ? 1 : 0), own = new Set(s.relics.map(r => r.id)), out: string[] = []
  for (let i = 0; i < n; i++) {
    const r = u(seed, 'market', t, 'relic', i, 'rare'), rare = r < STORM.rarity[0] ? 0 : r < STORM.rarity[0] + STORM.rarity[1] ? 1 : 2
    const free = (k: number) => RELICS.filter(x => x.rare === k && !own.has(x.id) && !out.includes(x.id))
    const pool = free(rare).length ? free(rare) : RELICS.filter(x => !own.has(x.id) && !out.includes(x.id))
    if (pool.length) out.push(pool.map(x => ({ id: x.id, k: u(seed, 'market', t, 'relic', i, x.id) })).sort((a, b) => a.k - b.k)[0].id)
  }
  return out.length ? out : null
}
/** 우리 사업에 맞춘 비법의 설명과 바로 걸리는 효과 */
export function relicFor(id: string, sector: GameState['sector']): { text: string; effects: Effect[] } {
  const r = relicOf(id)!, x = sectorOf(sector).model === 'saas' && r.saas ? r.saas : r
  return { text: x.text, effects: (x.effects ?? []).map((e): Effect => (e.k === 'mod' ? { ...e, months: 99 } : e)) }
}
