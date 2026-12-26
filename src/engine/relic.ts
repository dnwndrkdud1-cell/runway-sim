import stormsRaw from '../../data/storms.v1.json' with { type: 'json' }
import type { Effect } from './data'
import type { DifficultyId, GameState, SectorId } from './types'

/** 비법과 폭풍의 숫자. 다른 계산을 부르지 않아 어디서나 쓸 수 있다. */
export type HookKey = 'fixed' | 'life' | 'morale' | 'effort' | 'build' | 'play' | 'bet' | 'heat' | 'advance' | 'blow' | 'chance' | 'stand' | 'fatigue' | 'learn' | 'stormRest' | 'stay' | 'haggle' | 'duel'
type Hook = Partial<Record<HookKey, number>>
export type SuitId = 'coin' | 'heart' | 'gear' | 'star'
export type GameId = 'beat' | 'fire' | 'find'
export type HelpKey = 'docs' | 'finance' | 'sell' | 'reputation' | 'secure' | 'reliability' | 'care' | 'diff'
export interface RelicDef { id: string; suit: SuitId; rare: 0 | 1 | 2; name: string; text: string; hook?: Hook; effects?: Effect[]; /** 구독 회사에는 다르게 듣는 비법 */ saas?: { text: string; effects?: Effect[] } }
export interface SuitDef { id: SuitId; name: string; set: string; text: string; hook: Hook }
export interface TwistDef { id: string; name: string; headline: string; body: string; effects: Effect[]; saas?: Effect[] }
export interface DuelDef { id: string; name: string; game: GameId; by: HelpKey[]; headline: string; body: string; win: Effect[]; lose: Effect[]; won: string; lost: string }
export interface StandDef { id: GameId; name: string; desc: string; by: HelpKey[] }
export type LineKey = 'hi' | 'ahead' | 'behind' | 'eve' | 'duel' | 'won' | 'lost' | 'low' | 'end'
export interface RivalDef { id: string; name: string; boss: string; way: string; grow: number[]; bold: number; lines: Record<LineKey, string> }
type By<T> = Record<DifficultyId, T>
export interface StormK {
  steps: number[]; /** 해가 갈수록 커지는 배수 */ year: { blow: number[]; chance: number[]; twist: number[] }; /** 폭풍 때 악재가 가져가는 돈에 더 곱하는 배수 */ cash: number; /** 돈이 드는 악재가 아니어도 폭풍 달의 악재마다 먼저 나가는 돈(만원, 배수를 곱하기 전) */ hit: number; /** 돈으로 막는 답의 값은 그 배수의 이만큼만 */ pay: number; /** 업종마다 악재가 가져가는 돈에 곱하는 배수. 돈이 늦게 도는 업종은 덜 맞는다. */ purse: Record<SectorId, number>; /** 한 번에 가져갈 수 있는 끝: 배수, 한 달 쓴 돈의 몇 배, 가진 돈의 몫 */ cap: { force: number; spend: number; wealth: number; most: number }; /** 폭풍이 있는 판에서 업종마다 문의·체험에 곱하는 배수 */ flow: Record<SectorId, number>; /** 투자사가 부르는 몸값의 배수 */ vc: number; /** 구독 회사의 모델 비용 배수와 더해지는 이탈 */ unit: number; churn: number; stance: Record<Stance, { blow: number; chance: number }>; eventRate: number; internalRate: number; /** 넷을 넘는 사람(대표 포함)마다 더 드는 사무실 값(만원) */ seat: number; blows: By<number[]>; months: By<number>
  /** light: 줄이 그대로 버티는 고정비(만원), rest: 그보다 무거운 몫을 얼마나 건져 주는가 */ life: { max: By<number>; gap: number; light: number; rest: number }
  /** line: 살아나는 점수, light: 이 고정비(만원)를 넘으면 heavy씩 높아져 top까지, over: 남은 점수 1점마다 더 구하는 몫, short: 모자랄 때 건지는 몫 */ stand: { max: By<number>; line: By<number>; light: number; heavy: number; top: number; over: number; short: number; auto: number }
  duel: { foe: By<[number, number]>; year: number; auto: number; bonus: number; /** 맞대결 한 번에 맞수가 버는 돈이 달라지는 몫 */ gap: number }; haggle: { up: number[]; leave: number[]; rep: number }
  heat: Record<'betWon' | 'accepted' | 'acceptedMax' | 'duelWon' | 'duelLost' | 'raceWon' | 'release' | 'synergy' | 'crisisOver' | 'storm' | 'month', number>
  ult: { effort: number; fatigue: number }; rarity: [number, number]; race: { stat: number; morale: number }
}
export type Stance = 'guard' | 'hold' | 'bet'

export const STORM = stormsRaw.k as unknown as StormK
export const TWISTS = stormsRaw.vars as unknown as TwistDef[]
export const DUELS = stormsRaw.duels as unknown as DuelDef[]
export const STANDS = stormsRaw.stand as unknown as StandDef[]
export const SUITS = stormsRaw.suits as unknown as SuitDef[]
export const RELICS = stormsRaw.relics as unknown as RelicDef[]
export const RIVALS = stormsRaw.rivals as unknown as RivalDef[]
export interface RopeChoice { id: string; label: string; trade: string; /** 한 달 나가는 돈의 몇 배인가 */ cash: number; title: string; effects: Effect[]; saas?: Effect[] }
export const ROPE = stormsRaw.life as unknown as { id: string; name: string; headline: string; body: string; choices: RopeChoice[] }
export const RIVAL_YEAR = stormsRaw.revenue as unknown as Record<SectorId, number[]>

export const relicOf = (id: string) => RELICS.find(r => r.id === id)
export const suitCount = (s: Pick<GameState, 'relics'>, suit: SuitId) => s.relics.reduce((a, x) => a + (relicOf(x.id)?.suit === suit ? 1 : 0), 0)
/** 한 벌을 모은 무늬 */
export const setsOf = (s: Pick<GameState, 'relics'>) => SUITS.filter(x => suitCount(s, x.id) >= 3)
/** 가진 비법과 한 벌 효과를 모두 더한 값. 비법이 없으면 0이다. */
export function hookOf(s: Pick<GameState, 'relics'>, key: HookKey): number {
  if (!s.relics.length) return 0
  let v = 0
  for (const x of s.relics) v += relicOf(x.id)?.hook?.[key] ?? 0
  for (const x of setsOf(s)) v += x.hook[key] ?? 0
  return v
}
/** 고르지 않았을 때 대신 고르는 규칙: 한 벌이 가까운 무늬, 그다음 귀한 것, 그다음 앞에 놓인 것 */
export const pickRelic = (s: Pick<GameState, 'relics'>, draft: string[]): string => {
  const v = (id: string) => { const r = relicOf(id)!, n = suitCount(s, r.suit); return r.rare * 2 + (n === 2 ? 3 : n === 1 ? 1 : 0) }
  return draft.slice().sort((a, b) => v(b) - v(a) || draft.indexOf(a) - draft.indexOf(b))[0]
}
