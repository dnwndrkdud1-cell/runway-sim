import type { Effect } from './data'
import type { GameId } from './relic'

/** RUNWAY 엔진 타입 계약. 돈은 전부 정수 만원, 시간은 월(1~60), 비율은 0~1 또는 0~100(명시). */

export const SKILLS = ['ENG', 'AI', 'OPS', 'SEC', 'UX', 'DOMAIN', 'SALES', 'PM', 'FIN', 'QA', 'LEARN', 'DOC'] as const
export type Skill = (typeof SKILLS)[number]
export type SkillVec = Record<Skill, number>

export const ROLES = ['build', 'sell', 'deliver', 'secure', 'care', 'finance'] as const
export type Role = (typeof ROLES)[number]
export type RoleAlloc = Record<Role, number>

export type SectorId = 'consumer' | 'b2b' | 'gov' | 'mfg' | 'research'
export type DifficultyId = 'story' | 'normal' | 'hard' | 'nightmare'
export type PaceId = 'fast' | 'standard' | 'hardcore'
export type Priority = 'product' | 'balanced' | 'delivery'
export type WorkMode = 'normal' | 'crunch' | 'rest'
export type SideKind = 'none' | 'education' | 'diagnosis' | 'consulting'
export type Focus = 'none' | 'interview' | 'quality' | 'sales' | 'docs' | 'ship'
export type OfferKind = 'standard' | 'lean' | 'equity'
export type OfferDecision = 'sign' | 'advance' | 'descope' | 'decline'
export type PivotId = 'onboarding' | 'module' | 'audit' | 'poc' | 'license'
export type EvidenceLevel = 0 | 1 | 2 | 3 // 0 서류, 1 면접, 2 샘플, 3 함께 일함

export interface GameConfig {
  scenarioVersion: string
  /** 후보 덱과 시장을 함께 고정하는 시드 */
  seed: string
  /** 평행시장 분석용. 없으면 seed를 그대로 쓴다. */
  marketSeed?: string
  /** 월말 예상 전용. 주사위는 굴리지 않되 이번 달 시장값은 진짜 경로에서 읽는다. */
  pathSeed?: string
  /** 예행 계산 전용. 고객이 모두 늦게 주고, 깨질 수 있는 계약이 깨지고, 떠날 수 있는 사람이 떠나고, 확률이 걸린 답이 모두 빗나간다고 본다 */
  late?: boolean
  difficulty: DifficultyId
  capital: number
  tutorial?: boolean
  /** 몇 달짜리 판인가. 없으면 60개월, 짧은 판은 12개월 */
  months?: 12
  /** 오늘의 한 판이면 그날의 날짜(YYYY-MM-DD). 계산에는 쓰지 않는다. */
  daily?: string
  /** 테스트 전용 고정 조건 (문서 11장 A·J 등) */
  fixture?: FixtureOverrides
}

export interface FixtureOverrides {
  fixedMonthlyCost?: number
  noEvents?: boolean
  noMarket?: boolean
  scripted?: { id: string; client: string; amount: number; acceptMonth: number; receipts: { month: number; amount: number; kind: 'advance' | 'balance' }[] }[]
  grants?: { month: number; amount: number }[]
  noCosts?: boolean
}

export interface HirePlan { id: string; offer: OfferKind }

export interface SetupPlan {
  appointment?: import('./governance').Appointment
  companyName: string
  sector: SectorId
  context: number
  founderPoints: Partial<Record<Skill, number>>
  founderPay: number
  interviews: string[]
  samples: string[]
  rerolls: number
  hires: HirePlan[]
  alloc: Record<string, RoleAlloc>
  priority: Priority
  side: SideKind
  ad: number
  applyLoan: boolean
  flex?: boolean
}

export interface MonthPlan {
  appointment?: import('./governance').Appointment
  month: number
  alloc?: Record<string, RoleAlloc>
  priority?: Priority
  side?: SideKind
  workMode?: WorkMode
  focus?: Focus
  ad?: number
  price?: number
  founderPay?: number
  /** 자동 서명 정책: 미결 계약 제안을 어떻게 처리할지 */
  autoSign?: AutoSign
  flex?: boolean
  events?: Record<string, string>
  offers?: Record<string, OfferDecision>
  /** 결재할 때 화면에 있던 제안 ID. 되감기에서 '처음 보는 제안'을 가려내는 데 쓴다. */
  seen?: string[]
  hires?: HirePlan[]
  letGo?: string[]
  postJob?: boolean
  release?: 'launch' | 'beta' | 'hold'
  applyLoan?: boolean
  pitch?: boolean
  term?: 'accept' | 'decline'
  pivot?: PivotId
  raise?: 0 | 3 | 6
  /** 인사 시즌에 팀원마다 고른 것 */
  hr?: Record<string, HrPick>
  /** 7월 인사이동에서 팀원마다 고른 것 */
  move?: Record<string, MovePick>
  crisis?: CrisisAction[]
  windDown?: boolean
  /** 비법을 고르는 달에 고른 것 */
  relic?: string
  /** 손으로 겨룬 점수(0~100). 없으면 맡긴 것으로 친다. */
  play?: Record<string, number>
  /** 계약 제안마다 값을 몇 번 더 불렀는가(1~5) */
  haggle?: Record<string, number>
  /** 가득 찬 기세를 쓰는 법 */
  ult?: UltId
  /** 마지막 승부에서 고른 길과 점수 */
  stand?: { how: GameId; score?: number }
  /** 여러 달을 넘기며 기본값으로 채운 달. 계산에는 쓰지 않고, 내가 고른 것과 가려 보여 줄 때만 쓴다. */
  auto?: boolean
}

export type HrPick = 'promote' | 'bonus' | 'train' | 'keep'
export type MovePick = 'wish' | 'need' | 'stay'
export type AutoSign = 'ask' | 'capacity' | 'all' | 'none'
export type CrisisAction = 'factoring' | 'bridge' | 'cut'
/** 총력전, 몽땅 수금, 판 뒤집기 */
export type UltId = 'push' | 'collect' | 'dodge'

export interface Person {
  id: string
  founder: boolean
  alias: string
  archetype: string
  skills: SkillVec
  baseSkills: SkillVec
  salary: number
  equityBp: number
  hiredMonth: number
  tenure: number
  alloc: RoleAlloc
  fatigue: number
  morale: number
  rampType: 'std' | 'adaptive'
  setup: number // 남은 적응 노력
  style: string
  evidence: EvidenceLevel
  warned: number // 이탈 경고 월, 없으면 0
  grown: number
  away: number // 휴직 등으로 빠지는 남은 개월
  /** 팀장이 된 달 */
  lead?: number
  /** 인사이동으로 옮긴 자리와 그달, 새 일에 적응하느라 더딘 남은 달 */
  post?: { role: Role; at: number; /** 남은 달. 처음 두 달은 손이 더디고, 바라던 자리라면 그 뒤로 힘을 낸다 */ left: number; want: boolean }
  /** 역할을 손으로 바꾼 달 */
  hand?: number
}

export type Stage = 'lead' | 'proposal' | 'offer' | 'signed' | 'review' | 'accepted' | 'closed' | 'lost' | 'canceled'

export interface Contract {
  id: string
  kind: 'main' | 'side' | 'repeat' | 'special'
  sideKind?: SideKind
  client: string
  title: string
  stage: Stage
  created: number
  cycle: number
  amount: number
  listAmount: number
  needEvidence: number
  needQa: number
  needSecure: number
  advancePct: number
  payLag: number
  delayTrait: number
  buildNeed: number
  buildDone: number
  deliverNeed: number
  deliverDone: number
  directRate: number
  directPaid: number
  signed: number
  due: number
  delivered: number
  accepted: number
  rework: number
  received: number
  winRoll: number
  winP: number
  tries: number
  maintain: number
  negotiated: boolean
  source?: string
  late?: boolean
}

export interface CashItem {
  id: string
  contractId: string
  kind: 'advance' | 'balance' | 'loan' | 'invest' | 'grant'
  label: string
  amount: number
  month: number
  timing: 'start' | 'end'
  delays: number
}

export interface Payable { id: string; category: LedgerCategory; label: string; amount: number; since: number; ref?: string }
export interface Loan { id: string; label: string; principal: number; balance: number; rate: number; start: number; grace: number; months: number }

export type LedgerCategory =
  | 'capital' | 'customer' | 'advance' | 'subscription' | 'side' | 'loan' | 'invest' | 'grant' | 'factoring'
  | 'wage' | 'founder' | 'burden' | 'onboarding' | 'rent' | 'cloud' | 'misc' | 'direct' | 'model' | 'ad'
  | 'tax' | 'interest' | 'principal' | 'event' | 'recruit' | 'settlement' | 'refund' | 'fixture' | 'rescue'

export interface LedgerRow {
  id: string
  month: number
  day: number
  category: LedgerCategory
  label: string
  in: number
  out: number
  balance: number
  ref?: string
  restrictedUse?: number
}

export interface MonthSummary {
  month: number
  opening: number
  inflow: number
  outflow: number
  closing: number
  restricted: number
  available: number
  opIn: number
  opOut: number
  opNet: number
  finNet: number
  revenue: number
  directCost: number
  grossMargin: number | null
  receivable: number
  deferred: number
  payable: number
  debt: number
  mrr: number
  paid: number
  headcount: number
  backlog: number
  evidence: number
  fit: number
  reputation: number
  reliability: number
  secure: number
  evLow: number | null
  evHigh: number | null
  coverage: RoleAlloc
  demand: number
  competition: number
}

export interface LogEntry {
  id: number
  month: number
  kind: string
  tone: 'good' | 'bad' | 'warn' | 'info'
  /** copy.ko.json의 log.<kind> 문장에 끼워 넣을 값 */
  p: Record<string, string | number>
  cash?: number
  ref?: string
  cause?: string
}

export interface Driver { label: string; value: number; unit?: string }

export interface Modifier {
  key: ModKey
  mul?: number
  add?: number
  until: number // 이 달까지 적용
  from: number
  source: string
}
export type ModKey =
  | 'demand' | 'competition' | 'modelCost' | 'lead' | 'win' | 'payDelay' | 'churn' | 'trial' | 'cloudCost'
  | 'loanRate' | 'cycle' | 'direct' | 'price' | 'acceptQa' | 'acceptSecure' | 'reuse' | 'support' | 'vc' | 'build'

export interface Product {
  progress: number
  required: number
  released: boolean
  releaseMonth: number
  version: number
  reliability: number
  defect: number
  debt: number
  secure: number
  modules: number
}

export interface Saas {
  paid: number
  price: number
  trialsTotal: number
  signedTotal: number
  churnedTotal: number
  lastTrials: number
  lastNew: number
  lastChurn: number
  firstPaidMonth: number
}

export interface MarketState {
  month: number
  demand: number
  competition: number
  modelCost: number
  cloudCost: number
  funding: number
  loanRate: number
  labor: number
}

export interface Holder { id: string; name: string; bp: number }

export interface FundingState {
  loanReview: number // 심사 결과 월, 0 없음
  loanCount: number
  pitchUntil: number // 결과 월
  pitchCount: number
  term?: { id: string; amount: number; pre: number; investorBp: number; expires: number; name: string }
  raised: number
  grantReview?: { month: number; amount: number; p: number; name: string }
  grantTotal: number
  grantLost: number
}

export interface PoolEntry { id: string; until: number; source: 'deck' | 'posting' | 'season' | 'intro' | 'walkin' }

/** 걸어 둔 기회. 타지 않은 것도 결과를 나중에 알려 준다. */
export interface Wager { id: string; name: string; month: number; due: number; choice: string; p: number; taken: boolean; win: Effect[]; lose: Effect[]; won: string; lost: string; /** 결과가 나온 뒤에만 있다 */ hit?: boolean }

export interface MilestoneReview { month: number; answers: { q: string; ok: boolean; key: string; p: Record<string, string | number> }[] }

export type EndingId =
  | 'insolvent' | 'windDown' | 'acquired' | 'cashflow' | 'bootstrap' | 'moat' | 'recurring' | 'publicAx' | 'funded' | 'steady' | 'research' | 'oneYear'

/** 맞수 회사. 번 돈의 길은 시드와 난이도로 정해지고, 내 결정이 바꾸는 것은 adj뿐이다. */
export interface RivalState { id: string; /** 달마다 번 돈 */ m: number[]; sum: number; /** 맞대결과 거래로 커지거나 작아진 몫 */ adj: number }
export interface DuelResult { month: number; id: string; /** 손으로 낸 점수. 맡겼으면 auto */ play: number; auto: boolean; bonus: number; foe: number; won: boolean }

export interface ScorePart { id: string; label: string; value: number; max: number }

export interface Outcome {
  ending: EndingId
  month: number
  finalCash: number
  minCash: number
  minCashMonth: number
  totalRevenue: number
  lastYearRevenue: number
  netCash: number
  raised: number
  debt: number
  payable: number
  valuation: Valuation
  exitPrice: number
  founderBp: number
  score: number
  parts: ScorePart[]
}

export interface Valuation {
  na: boolean
  reason?: string
  method: string
  evLow: number
  evHigh: number
  equityLow: number
  equityHigh: number
}

export interface Policies {
  priority: Priority
  side: SideKind
  workMode: WorkMode
  focus: Focus
  ad: number
  founderPay: number
  autoSign: AutoSign
  /** 배분 자동 보정: 급한 역할로 한 달에 사람당 최대 20%p씩 옮긴다 */
  flex: boolean
}

export interface GameState {
  governance?: import('./governance').Governance
  schemaVersion: number
  engineVersion: string
  scenarioVersion: string
  rngVersion: string
  config: GameConfig
  companyName: string
  sector: SectorId
  context: number
  turn: number
  phase: 'running' | 'crisis' | 'ended'
  crisisSince: number
  founder: Person
  staff: Person[]
  alumni: { id: string; alias: string; left: number; reason: string }[]
  pool: PoolEntry[]
  postings: number
  lastHireMonth: number
  cash: number
  restricted: number
  taxAccrued: number
  schedule: CashItem[]
  payables: Payable[]
  loans: Loan[]
  contracts: Contract[]
  closed: Contract[]
  maintenance: { id: string; client: string; fee: number; since: number }[]
  saas: Saas
  product: Product
  evidence: number
  interviews: number
  fit: number
  reputation: number
  clarity: number
  docs: number
  diff: number
  paidWins: number
  repeatWins: number
  sideDone: number
  lateCount: number
  incidents: number
  market: MarketState
  mods: Modifier[]
  flags: Record<string, number>
  policies: Policies
  funding: FundingState
  cap: Holder[]
  ledger: LedgerRow[]
  months: MonthSummary[]
  log: LogEntry[]
  eventHistory: { month: number; id: string; choice: string; noop?: string }[]
  drivers: Record<string, Driver[]>
  activeSynergies: string[]
  activeBottlenecks: string[]
  seenSynergies: string[]
  seenBottlenecks: string[]
  milestones: MilestoneReview[]
  bets: Wager[]
  relics: { id: string; month: number }[]
  duels: DuelResult[]
  /** 옛 시나리오에는 맞수가 없다 */
  rival: RivalState | null
  /** 기세 0~100 */
  heat: number
  minCash: number
  minCashMonth: number
  fallbacks: { month: number; what: string; why: string }[]
  outcome?: Outcome
}
