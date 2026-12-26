import { difficultyOf, type Effect } from './data'
import { fixedCosts, payableOf } from './economy'
import { fitEffects, sizeOf } from './events'
import { marketSeedOf } from './market'
import { DUELS, RIVALS, RIVAL_YEAR, STANDS, STORM, hookOf, type DuelDef, type GameId, type HelpKey, type RivalDef, type StandDef } from './relic'
import { clamp, lerp, roundTo, u } from './rng'
import { calm, stormAt } from './storm'
import { teamMetrics, type TeamMetrics } from './team'
import type { GameConfig, GameState, RivalState } from './types'

/* ───────────── 맞수 ───────────── */

/** 이 판의 맞수. 시드가 다섯 회사 가운데 하나를 고른다. */
export function pickRival(c: GameConfig): RivalState | null {
  if (calm(c)) return null
  return { id: RIVALS[Math.floor(u(marketSeedOf(c), 'market', 'rival') * RIVALS.length)].id, m: [], sum: 0, adj: 0 }
}
export const rivalOf = (s: GameState): RivalDef | null => RIVALS.find(r => r.id === s.rival?.id) ?? null

/** 맞수가 그달에 버는 돈. 시드, 난이도, 업종으로만 정해지고 맞대결의 결과(adj)만큼 커지거나 작아진다. */
export function rivalEarn(s: GameState, t: number): number {
  const r = rivalOf(s)
  if (!r || !s.rival) return 0
  const year = RIVAL_YEAR[s.sector], y = (t - 1) / 12, x = clamp(y - 0.46, 0, 4), i = Math.floor(x)
  // 첫 해는 바닥에서 올라오고, 그 뒤로는 해마다의 평균을 이어 간다
  const base = y < 1 ? year[0] * (0.3 + (1.4 * (t - 1)) / 11) : lerp(year[i], year[Math.min(4, i + 1)], x - i)
  const noise = 0.7 + 0.6 * u(s.config.pathSeed ?? marketSeedOf(s.config), 'market', t, 'rival')
  return Math.max(0, roundTo(base * r.grow[Math.min(4, Math.floor(y))] * difficultyOf(s.config.difficulty).rival * noise * clamp(1 + s.rival.adj, 0.5, 1.6), 10))
}
/** 그해에 번 돈을 견준다: 우리, 맞수 */
export function raceOf(s: GameState, year: number): { mine: number; theirs: number } | null {
  if (!s.rival) return null
  const sum = (l: number[]) => l.slice((year - 1) * 12, year * 12).reduce((a, b) => a + b, 0)
  return { mine: sum(s.months.map(m => m.revenue)), theirs: sum(s.rival.m) }
}
export const earned = (s: GameState) => s.months.reduce((a, m) => a + m.revenue, 0)

/* ───────────── 한 판 승부 ───────────── */

/** 회사의 실력이 보태는 점수: 두 가지 힘의 평균을 최대 25점으로 */
export function helpOf(s: GameState, m: TeamMetrics, by: HelpKey[]): number {
  const v = (k: HelpKey) => (k === 'docs' ? s.docs : k === 'reputation' ? s.reputation : k === 'diff' ? s.diff : k === 'secure' ? s.product.secure : k === 'reliability' ? s.product.reliability : m.coverage[k])
  return Math.round((by.reduce((a, k) => a + clamp(v(k), 0, 100), 0) / by.length / 100) * STORM.duel.bonus) + hookOf(s, 'play')
}
export interface DuelBrief { id: string; def: DuelDef; /** 회사의 실력과 비법이 보태는 점수 */ bonus: number; /** 상대가 낼 점수의 범위 */ foe: [number, number]; win: Effect[]; lose: Effect[] }
export function duelOf(s: GameState, t: number): DuelBrief | null {
  const x = stormAt(s.config, t), r = rivalOf(s)
  if (!x || !r || t !== x.storm.end) return null
  const def = DUELS.find(d => d.id === x.storm.duel)!, up = r.bold + Math.floor((t - 1) / 12) * STORM.duel.year, [lo, hi] = STORM.duel.foe[s.config.difficulty], k = sizeOf(s)
  return { id: def.id, def, bonus: helpOf(s, teamMetrics(s, t), def.by) + hookOf(s, 'duel'), foe: [Math.round(lo + up), Math.round(hi + up)], win: fitEffects(def.win, s, k), lose: fitEffects(def.lose, s, k) }
}
export const foeScore = (seed: string, t: number, d: DuelBrief) => Math.round(lerp(d.foe[0], d.foe[1], u(seed, 'market', t, 'duel')))
const point = (v: unknown, auto: number) => (typeof v === 'number' && Number.isFinite(v) ? { v: clamp(Math.round(v), 0, 100), auto: false } : { v: auto, auto: true })
export const playScore = (v: unknown) => point(v, STORM.duel.auto)

/* ───────────── 마지막 승부 ───────────── */

export const standsLeft = (s: GameState) => (calm(s.config) ? 0 : STORM.stand.max[s.config.difficulty] + hookOf(s, 'stand') - (s.flags.stood ?? 0))
export interface StandBrief { /** 밀린 돈과 이번 달에 나갈 돈 */ need: number; owed: number; /** 살아나는 점수. 고정비가 큰 회사일수록 높다 */ line: number; ways: { def: StandDef; bonus: number }[] }
export const standLine = (fixed: number, d: GameConfig['difficulty']) => Math.min(STORM.stand.top, Math.round(STORM.stand.line[d] + Math.max(0, fixed - STORM.stand.light) * STORM.stand.heavy))
export function standOf(s: GameState, t: number): StandBrief | null {
  if (s.flags.stand !== t) return null
  const owed = payableOf(s), fixed = fixedCosts(s, t).total, m = teamMetrics(s, t)
  return { owed, need: owed + fixed, line: standLine(fixed, s.config.difficulty), ways: STANDS.map(def => ({ def, bonus: helpOf(s, m, def.by) })) }
}
/** 손으로 낸 점수와 회사의 실력을 더해 100점에서 자른다. 살아나는 점수를 넘으면 필요한 돈을 모두, 남은 점수만큼 조금 더 구한다. 모자라면 일부만 건진다. */
export function standMoney(b: StandBrief, how: GameId, score: number | undefined): { won: boolean; money: number; total: number; play: number; auto: boolean; bonus: number } {
  const p = point(score, STORM.stand.auto), bonus = (b.ways.find(w => w.def.id === how) ?? b.ways[0]).bonus, total = Math.min(100, p.v + bonus)
  const won = total >= b.line, k = won ? 1 + STORM.stand.over * (total - b.line) : (STORM.stand.short * total) / b.line
  return { won, money: (won ? Math.ceil : Math.floor)((b.need * k) / 10) * 10, total, play: p.v, auto: p.auto, bonus }
}

/* ───────────── 기세 ───────────── */

export const addHeat = (s: GameState, v: number) => { if (!calm(s.config)) s.heat = clamp(Math.round((s.heat + v * (1 + hookOf(s, 'heat'))) * 10) / 10, 0, 100) }
export const heatFull = (s: GameState) => !calm(s.config) && s.heat >= 100
