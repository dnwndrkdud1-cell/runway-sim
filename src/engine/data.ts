import sectorsRaw from '../../data/sectors.v1.json' with { type: 'json' }
import difficultyRaw from '../../data/difficulty.v1.json' with { type: 'json' }
import scenariosRaw from '../../data/scenarios.v1.json' with { type: 'json' }
import coefRaw from '../../data/coefficients.v1.json' with { type: 'json' }
import eventsRaw from '../../data/events.v1.json' with { type: 'json' }
import { ROPE, TWISTS, type RopeChoice, type TwistDef } from './relic'
import type { DifficultyId, LedgerCategory, ModKey, Role, SectorId, SkillVec, Skill } from './types'

export interface SectorDef {
  id: SectorId; name: string; short: string; pitch: string; why: string; risk: string
  model: 'saas' | 'contract'
  buildRequired: number; releaseReliability: number; releaseEvidence: number; releaseSecure: number
  cycle: [number, number]; amount: [number, number]; direct: [number, number]
  leadBase: number; workBuild: number; workDeliver: number
  acceptQa: number; acceptSecure: number; payLag: [number, number]; delayRisk: number; advance: number[]
  maintProb: number; maintRate: [number, number]; repeatProb: number
  roleNeed: Record<Role, number>
  weights: Partial<Record<Role, Partial<SkillVec>>>
  saas?: { trialBase: number; priceTiers: number[]; unitCost: number; trialCost: number; hosting: number; marketCap: number }
  contexts: number[]; keySkills: Skill[]
}
export interface ContextDef {
  id: number; name: string; origin: string; sector: SectorId; blurb: string
  price: number; demand: number; cycleAdd: number; qaAdd: number; secureAdd: number; work: number; lagAdd: number; churnAdd: number
}
export interface DifficultyDef {
  id: DifficultyId; name: string; desc: string; demand: number; win: number; eventRate: number; internalRate: number
  volatility: number; costMult: number; delayMult: number; loanProb: number; /** 해마다 오는 파도의 세기 */ wave: number; /** 폭풍 때 악재의 세기 */ storm: number; /** 맞수가 버는 돈의 배수 */ rival: number; /** 폭풍이 있는 판에서만 덮어쓰는 값 */ bold?: Partial<Pick<DifficultyDef, 'demand' | 'win' | 'delayMult'>>
}

export type StatKey =
  | 'evidence' | 'fit' | 'reputation' | 'clarity' | 'docs' | 'reliability' | 'defect' | 'debt' | 'secure' | 'modules' | 'diff' | 'morale' | 'fatigue'

export type Effect =
  | { k: 'cost'; v: number; label: string; cat?: LedgerCategory }
  | { k: 'gain'; v: number; label: string; cat?: LedgerCategory }
  | { k: 'effort'; v: number; role?: Role }
  | { k: 'stat'; s: StatKey; v: number }
  | { k: 'mod'; m: ModKey; mul?: number; add?: number; months: number; from?: number; /** 아직 내놓은 제품이 없으면 출시한 달부터 센다 */ hold?: boolean }
  | { k: 'lead'; n: number; boost?: number }
  | { k: 'job'; title: string; client?: string; amount: number; build: number; deliver: number; direct: number; lag: number; advance: number; evidence?: number }
  | { k: 'delayPipeline'; v: number }
  | { k: 'grant'; amount: number; self: number; review: number; p: number }
  | { k: 'flag'; f: string; v: number }
  | { k: 'do'; id: string }

/** 나중에 결과가 나오는 답. 주사위는 시드로만 굴리므로, 타지 않은 사람도 같은 결과를 나중에 듣는다. */
export interface Bet { p: number; due: number; /** 이 값이 높을수록 확률이 오른다(100일 때 k만큼) */ by?: { stat: BetStat; k: number }; win: Effect[]; lose: Effect[]; won: string; lost: string }
export type BetStat = 'docs' | 'reputation' | 'clarity' | 'diff' | 'care' | 'finance'
export interface EventChoice { id: string; label: string; trade: string; effects: Effect[]; bet?: Bet }
export interface EventDef {
  id: string; scope: 'external' | 'internal'; name: string; weight: number; cooldown: number; minMonth?: number; chance?: number
  sectors?: SectorId[]; noop?: string; /** 해마다 1월에 하나씩 오는 큰 파도 */ wave?: boolean; /** 예고 없이 치고 들어오는 기회와 악재, 그리고 사람을 만나는 모임 */ flash?: 'chance' | 'blow' | 'net'; /** 이 번호의 시나리오부터 나온다 */ since?: number; /** 남들은 어떻게 하는가 */ crowd?: string
  headline: string; /** 두 번째부터 쓰는 다른 말 */ heads?: string[]; body: string; signal?: string; /** 신문이 아니라 다른 곳에서 들은 소식 */ desk?: string; /** 올 수 있는 달(1~12) */ cal?: number[]
  impact: Effect[]; choices: EventChoice[]; def: string; preventable: boolean; ref: string; lesson: string
  /** 구독 회사에는 다르게 닥치는 일 */ saas?: Partial<Pick<EventDef, 'name' | 'headline' | 'body' | 'impact' | 'choices' | 'lesson'>>
  /** 내놓은 제품이 있는 구독 회사에만 닥친다 */ live?: boolean
  /** 모임에서 만난 사람의 명함 */ card?: string
  /** 폭풍 전야의 신문: 석 달 동안 규칙이 어떻게 뒤틀리는가 */ twist?: boolean
  /** 돈이 마르기 직전에 내려오는 동아줄 */ rope?: boolean
}
/** 모임에서 만난 사람 하나. 진짜인지는 단서로 짐작한다. */
export interface ContactDef { id: string; name: string; card: string; headline: string; body: string; fee: number; label: string; win: Effect[]; real: string; fake: string; tell: string; good: string[]; /** 진짜여도 볼 수 있는 수상한 점 */ bad: string[]; /** 사기꾼에게서만 보이는 점 */ sure: string[]; lesson: string }

export const SECTORS = sectorsRaw.sectors as unknown as SectorDef[]
export const CONTEXTS = sectorsRaw.contexts as unknown as ContextDef[]
export const DIFFICULTIES = difficultyRaw.levels as unknown as DifficultyDef[]
export const SCENARIO = scenariosRaw
export const COEF = coefRaw
export const EVENTS = eventsRaw.events as unknown as EventDef[]
/** 둘째 해부터 해마다 하나씩 오는 파도. 시드로 순서가 정해지고 한 판에 겹치지 않는다. */
export const WAVES = eventsRaw.waves as unknown as EventDef[]
export const WAVE_MONTHS = [13, 25, 37, 49]
/** 이번 달만 열리는 기회와 갑자기 터지는 악재. 한 판에 같은 일이 두 번 오지 않는다. */
export const FLASH = eventsRaw.flash as unknown as EventDef[]
export const CONTACTS = eventsRaw.contacts as unknown as ContactDef[]
/** 확인하는 사이에 가장 좋은 자리는 지나간다 */
const less = (e: Effect, k: number): Effect => {
  const n = (x: number) => Math.round(x * k)
  return e.k === 'stat' ? { ...e, v: n(e.v) } : e.k === 'job' ? { ...e, amount: Math.round((e.amount * k) / 50) * 50 } : e.k === 'mod' ? { ...e, ...(e.mul !== undefined ? { mul: Math.round((1 + (e.mul - 1) * k) * 100) / 100 } : {}), ...(e.add !== undefined ? { add: Math.round(e.add * k * 1000) / 1000 } : {}) } : e
}
/** 명함 한 장을 사건으로 바꾼다. 확률은 그달의 단서를 보고 정한다. */
const contactEvent = (c: ContactDef): EventDef => ({
  id: c.id, scope: 'external', flash: 'net', since: 3, name: c.name, card: c.card, weight: 1, cooldown: 60, headline: c.headline, body: c.body, impact: [], def: 'pass', preventable: false, ref: '', lesson: c.lesson,
  choices: [
    { id: 'trust', label: '믿고 바로 진행한다', trade: '진짜라면 가장 좋은 자리를 얻습니다. 아니라면 돈이 사라집니다.', effects: [{ k: 'cost', v: c.fee, label: c.label }], bet: { p: 0.5, due: 1, win: c.win, lose: [{ k: 'stat', s: 'morale', v: -4 }], won: c.real, lost: c.fake } },
    { id: 'check', label: '확인부터 하고 답한다', trade: '진짜면 한발 늦게 들어가고, 가짜면 돈은 지킵니다.', effects: [{ k: 'effort', v: COEF.net.check }], bet: { p: 0.5, due: 1, win: [{ k: 'cost', v: c.fee, label: c.label }, ...c.win.map(e => less(e, COEF.net.late))], lose: [{ k: 'stat', s: 'docs', v: 2 }], won: c.real, lost: `${c.tell} 확인하길 잘했습니다.` } },
    { id: 'pass', label: '정중히 거절한다', trade: '진짜였는지는 다음 달에 들립니다.', effects: [] },
  ],
})
const CONTACT_EVENTS = CONTACTS.map(contactEvent)
const plain = { weight: 1, cooldown: 0, preventable: false, ref: '', lesson: '' }
/** 폭풍을 맞는 자세 셋. 적힌 비율은 storms.v1.json의 stance와 같다(시험이 견준다). */
const STANCES: EventChoice[] = [
  { id: 'guard', label: '문단속부터 한다', trade: '악재는 35% 약해지고, 기회에서 얻는 것도 30% 줄어듭니다.', effects: [{ k: 'do', id: 'guard' }] },
  { id: 'hold', label: '하던 대로 버틴다', trade: '오는 만큼 맞고, 오는 만큼 얻습니다.', effects: [{ k: 'do', id: 'hold' }] },
  { id: 'bet', label: '판돈을 올린다', trade: '악재가 30% 세지고, 기회에서 얻는 것이 60% 커집니다.', effects: [{ k: 'do', id: 'bet' }] },
]
/** 폭풍 전야의 신문. 뒤틀림은 다음 달부터 폭풍이 끝날 때까지 걸린다. */
export const twistEvent = (x: TwistDef, saas = false, months = 3): EventDef => ({ ...plain, id: x.id, scope: 'external', twist: true, name: x.name, headline: x.headline, body: x.body, impact: (saas && x.saas ? x.saas : x.effects).map((e): Effect => (e.k === 'mod' ? { ...e, months, from: 1 } : e)), choices: STANCES, def: 'hold' })
/** 동아줄. 금액은 매듭마다 회사 크기에 맞춘다. */
export const ropeEvent = (saas = false, cash: (c: RopeChoice) => number = () => 0): EventDef => ({ ...plain, id: ROPE.id, scope: 'internal', rope: true, name: ROPE.name, headline: ROPE.headline, body: ROPE.body, impact: [], def: 'no', choices: ROPE.choices.map(c => ({ id: c.id, label: c.label, trade: c.trade, effects: [...(c.cash ? [{ k: 'gain' as const, v: cash(c), label: c.title, cat: 'rescue' as const }] : []), ...(saas && c.saas ? c.saas : c.effects)] })) })
const TWIST_EVENTS = TWISTS.map(x => twistEvent(x)), ROPE_EVENT = ropeEvent()
/** 해마다 11월은 인사 시즌이다. 마지막 해에는 두지 않는다. */
export const HR_MONTHS = [11, 23, 35, 47]
/** 해마다 7월은 인사이동이다. */
export const MOVE_MONTHS = [7, 19, 31, 43, 55]

export const sectorOf = (id: SectorId) => SECTORS.find(s => s.id === id)!
export const contextOf = (id: number) => CONTEXTS[id] ?? CONTEXTS[1]
export const difficultyOf = (id: DifficultyId) => DIFFICULTIES.find(d => d.id === id)!
/** 우리 회사에 맞춘 사건. 구독 회사에는 다르게 닥치는 일이 있다. */
export const eventFor = (id: string, sector: SectorId): EventDef => { const e = eventOf(id); return e?.saas && sectorOf(sector).model === 'saas' ? { ...e, ...e.saas } : e }
export const eventOf = (id: string) => (EVENTS.find(e => e.id === id) ?? WAVES.find(e => e.id === id) ?? FLASH.find(e => e.id === id) ?? CONTACT_EVENTS.find(e => e.id === id) ?? TWIST_EVENTS.find(e => e.id === id) ?? (id === ROPE.id ? ROPE_EVENT : undefined))!

const BASE_WEIGHTS: Record<Role, Partial<SkillVec>> = {
  build: { ENG: 0.55, AI: 0.25, QA: 0.2 },
  sell: { SALES: 0.6, DOMAIN: 0.25, PM: 0.15 },
  deliver: { PM: 0.4, QA: 0.25, DOC: 0.2, DOMAIN: 0.15 },
  secure: { SEC: 0.55, OPS: 0.25, QA: 0.2 },
  care: { UX: 0.45, DOMAIN: 0.25, SALES: 0.15, DOC: 0.15 },
  finance: { FIN: 0.65, PM: 0.2, DOC: 0.15 },
}
export const roleWeights = (sector: SectorId, role: Role): Partial<SkillVec> => sectorOf(sector).weights[role] ?? BASE_WEIGHTS[role]
export { BASE_WEIGHTS }

export const SKILL_NAMES: Record<Skill, string> = {
  ENG: '제품 구현', AI: '모델·평가', OPS: '인프라·운영', SEC: '보안·권한', UX: '사용성', DOMAIN: '현업 지식',
  SALES: '발굴·전환', PM: '범위·납기', FIN: '현금·정산', QA: '품질·시험', LEARN: '학습·적응', DOC: '문서·협업',
}
export const ROLE_NAMES: Record<Role, string> = {
  build: '개발', sell: '영업', deliver: '납품·검수', secure: '보안·시험', care: '고객·사용성', finance: '재무·정산',
}
export const ROLE_HINTS: Record<Role, string> = {
  build: '제품과 계약 기능을 만듭니다. 제품 구현·모델 역량이 쓰입니다.',
  sell: '고객을 만나고 제안합니다. 문의와 계약 확률이 달라집니다.',
  deliver: '범위·일정·검수를 챙깁니다. 계약이 매출이 되는 곳입니다.',
  secure: '보안과 시험을 맡습니다. 결함, 검수 통과, 공공 진입에 쓰입니다.',
  care: '사용성과 고객 응대를 맡습니다. 고객 근거가 쌓이고 이탈이 줄어듭니다.',
  finance: '청구·수금·현금 계획을 맡습니다. 입금이 늦어지는 일을 막습니다.',
}

/** 게임 달력: 1개월차 = 2027년 1월 (가상) */
export const calendar = (month: number) => {
  const m = Math.max(1, month) - 1
  return { year: 2027 + Math.floor(m / 12), month: (m % 12) + 1 }
}
