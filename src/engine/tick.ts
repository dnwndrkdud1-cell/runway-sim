import { COEF, HR_MONTHS, contextOf, eventOf, sectorOf, type Effect } from './data'
import { Book, FINANCING, available, backlogOf, debtOf, deferredOf, fixedCosts, forecast, payableOf, receivableOf } from './economy'
import { EffectCtx, EventInstance, STAR_DEAL, applyEffects, betOdds, effectTags, eventsFor, pitchBlock, releaseHeld, rollOf, signalFor, starOf, startPitch } from './events'
import { applyHr, hrOf, removePerson, scoutAnswers, settleOf, type HrSeason } from './hr'
import { applyMoves, keepPromise, movesOf, type MoveSeason } from './move'
import { type Candidate, dealDeck, offerAccepted, postingIds, resolveCandidate } from './candidates'
import { openBoard, runBoard, closeBoardMonth, copyBoard } from './governance'
import { drivers, log } from './log'
import { marketAt, marketSeedOf, modMul } from './market'
import { reviewYear, settle, severanceOf, windDownEstimate } from './outcome'
import { BREAK, HAGGLE_MAX, addLeads, addSideLeads, advanceDeals, billMaintenance, capacityLoad, decideOffer, haggleGone, haggleOdds, haggleUp, reviewContracts, runSaas, shaky, signNeed, signRoom, workContracts } from './pipeline'
import { ReleaseCheck, buildPoints, releaseCheck, updateMarketFit, updateProduct } from './product'
import { STORM, hookOf, pickRelic, relicOf, setsOf } from './relic'
import { loanOdds, oddsNow, pitchOdds } from './odds'
import { type DuelBrief, type StandBrief, addHeat, duelOf, foeScore, heatFull, pickRival, playScore, raceOf, rivalEarn, rivalOf, standMoney, standOf, standsLeft } from './rival'
import { PREVIEW, clamp, roundTo, u } from './rng'
import { type Storm, calm, draftOf, eveAt, levelOf, relicFor, stormAt } from './storm'
import { TeamBonus, bonusOf, bottlenecks, ruleViews } from './synergy'
import { effortOf, flexAlloc, inWork, isMain, roleSkill, suggestAlloc, teamMetrics, validAlloc } from './team'
import {
  ROLES, SKILLS, type Contract, type GameConfig, type GameState, type HirePlan, type LedgerCategory, type MonthPlan, type MonthSummary, type OfferDecision,
  type HrPick, type OfferKind, type Person, type PivotId, type Role, type SetupPlan, type Skill, type SkillVec, type UltId,
} from './types'
import { dilute, mrrOf, termOffer, valuation } from './valuation'
import { ENGINE_VERSION, RNG_VERSION, SCHEMA_VERSION, hasGovernance, isOld, isStormy, lastOf } from './version'

/* ───────────── 시작 ───────────── */

export function founderSkills(base: SkillVec, pts: Partial<Record<Skill, number>>, cap: number): SkillVec {
  const out = { ...base }
  for (const k of SKILLS) out[k] = Math.min(cap, base[k] + clamp(Math.round(pts[k] ?? 0), 0, 15))
  return out
}

export const offerSalary = (base: number, kind: OfferKind) => Math.round((base * (kind === 'lean' ? 0.92 : kind === 'equity' ? 0.86 : 1)) / 5) * 5

function toPerson(c: Candidate, offer: OfferKind, month: number): Person {
  return {
    id: c.id, founder: false, alias: c.alias, archetype: c.archetypeName, skills: { ...c.skills }, baseSkills: { ...c.skills },
    salary: offerSalary(c.salary, offer), equityBp: offer === 'equity' ? 150 : 0, hiredMonth: month, tenure: 0,
    alloc: { build: 0, sell: 0, deliver: 0, secure: 0, care: 0, finance: 0 }, fatigue: 8, morale: 72 + (offer === 'equity' ? 3 : 0),
    rampType: c.style === 'S3' ? 'adaptive' : 'std', setup: c.setup, style: c.style, evidence: 0, warned: 0, grown: 0, away: 0,
  }
}

export interface CreateIssue { what: string; why: string }

const FIXTURE_CONTRACT: Contract = {
  id: '', kind: 'main', client: '', title: '', stage: 'signed', created: 0, cycle: 0, amount: 0, listAmount: 0, needEvidence: 0, needQa: 0, needSecure: 0, advancePct: 0, payLag: 0, delayTrait: 0,
  buildNeed: 1, buildDone: 0, deliverNeed: 1, deliverDone: 0, directRate: 0, directPaid: 0, signed: 0, due: 99, delivered: 0, accepted: 0, rework: 0, received: 0, winRoll: 0, winP: 1, tries: 0, maintain: 0, negotiated: false,
}

export function createGame(config: GameConfig, setup: SetupPlan, scenario: { founderBase: SkillVec; cap: number; investorBp?: number }): { state: GameState; issues: CreateIssue[] } {
  const issues: CreateIssue[] = []
  const sec = sectorOf(setup.sector), ctx = contextOf(setup.context)
  const founder: Person = {
    id: 'founder', founder: true, alias: '대표', archetype: '창업자', skills: founderSkills(scenario.founderBase, setup.founderPoints, scenario.cap), baseSkills: scenario.founderBase,
    salary: 0, equityBp: 0, hiredMonth: 0, tenure: 9, alloc: { build: 10, sell: 40, deliver: 20, secure: 0, care: 20, finance: 10 }, fatigue: 5, morale: 78,
    rampType: 'std', setup: 0, style: 'S0', evidence: 3, warned: 0, grown: 0, away: 0,
  }
  const s: GameState = {
    schemaVersion: SCHEMA_VERSION, engineVersion: ENGINE_VERSION, scenarioVersion: config.scenarioVersion, rngVersion: RNG_VERSION,
    config, companyName: setup.companyName.slice(0, 30), sector: setup.sector, context: setup.context, turn: 0, phase: 'running', crisisSince: 0,
    founder, staff: [], alumni: [], pool: [], postings: 0, lastHireMonth: 0,
    cash: 0, restricted: 0, taxAccrued: 0, schedule: [], payables: [], loans: [], contracts: [], closed: [], maintenance: [],
    saas: { paid: 0, price: 3, trialsTotal: 0, signedTotal: 0, churnedTotal: 0, lastTrials: 0, lastNew: 0, lastChurn: 0, firstPaidMonth: 0 },
    product: { progress: 0, required: Math.round(sec.buildRequired * ctx.work), released: false, releaseMonth: 0, version: 1, reliability: 30, defect: 0, debt: 4, secure: 12, modules: 0 },
    evidence: 0, interviews: 0, fit: 4, reputation: 3, clarity: 45, docs: 18, diff: 8, paidWins: 0, repeatWins: 0, sideDone: 0, lateCount: 0, incidents: 0,
    market: { month: 0, demand: 1, competition: 25, modelCost: 1, cloudCost: 1, funding: 50, loanRate: COEF.loan.rate, labor: 50 },
    mods: [], flags: {}, policies: { priority: setup.priority, side: setup.side, workMode: 'normal', focus: 'none', ad: setup.ad, founderPay: setup.founderPay, autoSign: 'ask', flex: setup.flex ?? true },
    funding: { loanReview: 0, loanCount: 0, pitchUntil: 0, pitchCount: 0, raised: 0, grantTotal: 0, grantLost: 0 },
    cap: scenario.investorBp ? [{ id: 'founder', name: '대표', bp: 10000 - scenario.investorBp }, { id: 'inv0', name: '초기 투자자(가상)', bp: scenario.investorBp }] : [{ id: 'founder', name: '대표', bp: 10000 }],
    ledger: [], months: [], log: [], eventHistory: [], drivers: {}, activeSynergies: [], activeBottlenecks: [], seenSynergies: [], seenBottlenecks: [], milestones: [], bets: [], relics: [], duels: [], rival: pickRival(config), heat: 0,
    minCash: config.capital, minCashMonth: 0, fallbacks: [],
  }
  const book = new Book(s, 0)
  book.receive('capital', 'capital', scenario.investorBp ? '자본금(투자 포함)' : '자본금', config.capital, 1)
  const post = COEF.cost.post + COEF.cost.founderPay + COEF.cost.rent + COEF.cost.cloud + COEF.cost.misc
  for (let i = 1; i <= clamp(setup.rerolls, 0, 2); i++) book.pay({ id: `reroll:${i}`, category: 'recruit', label: `추가 모집 ${i}차 (모집비+한 달 고정비)`, amount: post }, 1)
  for (const h of setup.hires) {
    const c = resolveCandidate(h.id)
    if (!c) { issues.push({ what: h.id, why: '알 수 없는 지원자' }); continue }
    if (!offerAccepted(config, h.id, h.offer)) { issues.push({ what: c.alias, why: '낮춘 조건을 수락하지 않음' }); continue }
    hireInto(s, c, h.offer, 0)
  }
  if (hasGovernance(config)) openBoard(s, setup.appointment)
  // 뽑지 않은 지원자는 몇 달 동안 연락이 닿는다
  if (!config.fixture) {
    const deck = dealDeck(config, setup.context).ids
    const extra = Array.from({ length: clamp(setup.rerolls, 0, 2) }, (_, i) => postingIds(config, setup.context, `re${i + 1}`, deck)).flat()
    s.pool = [...deck, ...extra].filter(id => !s.staff.some(p => p.id === id)).map(id => ({ id, until: 3 + Math.floor(u(config.seed, 'pool', id.split('@')[0]) * 6), source: 'deck' as const }))
  }
  const fitStaff = s.staff.filter(p => resolveCandidate(p.id)?.grade === 'fit').length
  // 채용 조사는 대표의 시간을 쓴다: 면접·샘플 한 번에 첫 달의 5%, 다섯 번이면 1주(25%)
  founder.setup = Math.min(1, 0.2 * (new Set(setup.interviews).size + new Set(setup.samples).size))
  s.evidence = clamp(5 + Math.max(0, founder.skills.DOMAIN - 44) * 0.18 + fitStaff * 1.6, 0, 20)
  s.reputation = clamp(3 + Math.max(0, founder.skills.SALES - 48) * 0.12, 0, 8)
  setAllocs(s, setup.alloc, issues)
  if (setup.applyLoan) s.funding.loanReview = COEF.loan.review
  // 창업 전부터 이야기하던 고객. 대표의 영업·현업 역량이 좋으면 한 곳 더.
  if (!config.fixture && sec.model === 'contract') { s.flags.bonusLeads = 2 + (founder.skills.SALES + founder.skills.DOMAIN >= 118 ? 1 : 0); s.flags.bonusBoost = 14; s.flags.warm = 1 }
  s.market = marketAt(s, 0)
  s.minCash = s.cash
  if (config.fixture?.scripted) {
    for (const f of config.fixture.scripted) {
      const c: Contract = { ...FIXTURE_CONTRACT, id: f.id, client: f.client, title: f.client, amount: f.amount, listAmount: f.amount }
      s.contracts.push(c)
      for (const r of f.receipts) if (r.kind === 'advance') s.schedule.push({ id: `${f.id}:adv`, contractId: f.id, kind: 'advance', label: `${f.client} 선금`, amount: r.amount, month: r.month, timing: 'start', delays: 9 })
    }
  }
  s.activeSynergies = ruleViews(s, teamMetrics(s, 1)).filter(r => r.state === 'on').map(r => r.id)
  return { state: s, issues }
}

function hireInto(s: GameState, c: Candidate, offer: OfferKind, t: number) {
  const p = toPerson(c, offer, t)
  s.staff.push(p)
  s.pool = s.pool.filter(x => x.id !== c.id)
  if (p.equityBp > 0) {
    const f = s.cap.find(h => h.id === 'founder')!
    let team = s.cap.find(h => h.id === 'team')
    if (!team) { team = { id: 'team', name: '팀 지분', bp: 0 }; s.cap.splice(1, 0, team) }
    const move = Math.min(p.equityBp, f.bp)
    f.bp -= move
    team.bp += move
  }
}

function setAllocs(s: GameState, alloc: Record<string, unknown> | undefined, issues: CreateIssue[], t = 0) {
  if (!alloc) return
  for (const p of [s.founder, ...s.staff]) {
    const a = alloc[p.id]
    if (a === undefined) continue
    if (validAlloc(a)) {
      if (t && isStormy(s.config) && ROLES.some(r => p.alloc[r] !== a[r])) p.hand = t
      p.alloc = { ...a }
    }
    else issues.push({ what: p.alias, why: '역할 배분 합계가 100%를 넘거나 올바르지 않아 이전 배분을 유지' })
  }
}

/* ───────────── 복제 ───────────── */

const clonePerson = (p: Person): Person => ({ ...p, skills: { ...p.skills }, alloc: { ...p.alloc } })
export function cloneState(s: GameState): GameState {
  return {
    ...s, ...(s.governance ? { governance: copyBoard(s.governance) } : {}), founder: clonePerson(s.founder), staff: s.staff.map(clonePerson), alumni: s.alumni.slice(), pool: s.pool.slice(),
    schedule: s.schedule.map(x => ({ ...x })), payables: s.payables.map(x => ({ ...x })), loans: s.loans.map(x => ({ ...x })),
    contracts: s.contracts.map(x => ({ ...x })), closed: s.closed.slice(), maintenance: s.maintenance.slice(), saas: { ...s.saas }, product: { ...s.product },
    market: { ...s.market }, mods: s.mods.slice(), flags: { ...s.flags }, policies: { ...s.policies }, funding: { ...s.funding }, cap: s.cap.map(h => ({ ...h })),
    ledger: s.ledger.slice(), months: s.months.slice(), log: s.log.slice(), eventHistory: s.eventHistory.slice(), drivers: { ...s.drivers },
    seenSynergies: s.seenSynergies.slice(), seenBottlenecks: s.seenBottlenecks.slice(), milestones: s.milestones.slice(), bets: s.bets.slice(), relics: s.relics.slice(), duels: s.duels.slice(), rival: s.rival ? { ...s.rival, m: s.rival.m.slice() } : null, fallbacks: s.fallbacks.slice(),
  }
}

/* ───────────── 이번 달 안건 ───────────── */

export interface MonthBrief {
  month: number
  events: EventInstance[]
  offers: Contract[]
  release: ReleaseCheck | null
  term: GameState['funding']['term'] | null
  crisis: { owed: number; since: number } | null
  raiseDue: boolean
  /** 11월, 인사 시즌의 안건 */
  hr: HrSeason | null
  /** 7월, 인사이동의 안건 */
  move: MoveSeason | null
  hireOpen: boolean
  hireWhy: string
  signal: string | null
  pitch: string | null
  loan: string | null
  pivots: PivotId[]
  /** 폭풍 한가운데면 몇째 달인지, 전야면 다가오는 폭풍 */
  storm: { storm: Storm; i: number; of: number } | null
  eve: Storm | null
  /** 이번 달에 고를 비법들 */
  draft: string[] | null
  duel: DuelBrief | null
  stand: StandBrief | null
  /** 기세가 가득 찼는가 */
  ult: boolean
  /** 2.0의 규칙(폭풍, 비법, 더 부르기, 맞수)이 있는 판인가 */
  bold: boolean
  warnings: { id: string; p: Record<string, string | number> }[]
}

export function loanBlock(s: GameState): string | null {
  if (s.funding.loanReview) return '심사 중입니다'
  if (s.loans.filter(l => l.id.startsWith('loan')).length >= COEF.loan.max) return '더 빌릴 수 있는 한도가 없습니다'
  if ((s.flags.loanAgain ?? 0) > s.turn + 1) return `${s.flags.loanAgain - s.turn - 1}개월 뒤 다시 신청할 수 있습니다`
  if (s.payables.length) return '밀린 지급이 있으면 신청할 수 없습니다'
  const last = Math.max(0, ...s.loans.filter(l => l.id.startsWith('loan')).map(l => l.start))
  if (last && s.turn + 1 - last < 10) return `지난 대출 뒤 10개월이 지나야 합니다 (${10 - (s.turn + 1 - last)}개월 남음)`
  if (s.loans.some(l => l.id.startsWith('loan')) && debtOf(s) > 0 && s.months.slice(-12).reduce((a, m) => a + m.revenue, 0) < debtOf(s) * 1.6) return '최근 12개월 매출이 남은 빚의 1.6배는 되어야 합니다'
  return null
}

export function availablePivots(s: GameState): PivotId[] {
  if (s.turn < 8 || s.flags.pivoted) return []
  const out: PivotId[] = []
  if (s.sector === 'consumer' && s.saas.paid >= 60) out.push('onboarding')
  if (s.sector !== 'consumer' && s.product.modules >= 22 && s.paidWins >= 2) out.push('module')
  if ((s.sector === 'gov' || s.sector === 'b2b' || s.sector === 'mfg') && s.product.secure >= 50 && s.docs >= 40) out.push('audit')
  if (s.sideDone >= 3 && s.sector !== 'consumer') out.push('poc')
  if (s.sector === 'research' && s.paidWins >= 2) out.push('license')
  return out
}

export function monthBrief(s: GameState): MonthBrief {
  const t = s.turn + 1
  const offers = s.contracts.filter(c => c.stage === 'offer')
  const last = lastOf(s.config), rc = !s.product.released && t <= last ? releaseCheck(s) : null
  const release = rc && (rc.ready || rc.beta) ? rc : null
  const overdue = s.payables.length ? { owed: payableOf(s), since: s.crisisSince } : null
  const hr = hrOf(s, t), raiseDue = !!hr && s.staff.some(p => p.tenure >= 6)
  const hireGap = t - s.lastHireMonth
  const hireOpen = t >= 2 && (!!hr || (s.lastHireMonth === 0 ? t >= 3 : hireGap >= 3)) && s.staff.length < 9 && t <= last - 4
  const events = eventsFor(s, t)
  const warnings: MonthBrief['warnings'] = []
  const f = fixedCosts(s, t)
  if (available(s) < f.total * 2 && !overdue) warnings.push({ id: 'low', p: { cash: available(s), need: f.total } })
  const late = s.schedule.filter(x => x.kind === 'balance' && x.delays > 0 && x.delays < 9)
  if (late.length) warnings.push({ id: 'ar', p: { n: late.length, amount: late.reduce((a, x) => a + x.amount, 0) } })
  for (const x of shaky(s, t)) warnings.push({ id: x.why, p: { client: x.c.client, refund: x.refund, due: x.c.due, holds: x.c.rework, p: Math.round(BREAK.p * 100) } })
  for (const p of s.staff) if (p.warned === s.turn && s.turn > 0) warnings.push({ id: 'quit', p: { who: p.alias, fatigue: Math.round(p.fatigue), morale: Math.round(p.morale), cost: settleOf(p, 1) } })
  return {
    month: t, events, offers, release, term: s.funding.term ?? null, crisis: overdue, raiseDue, hr, move: movesOf(s, t), hireOpen,
    hireWhy: s.staff.length >= 9 ? '팀은 대표 포함 10명까지입니다' : hireOpen ? '' : `새 채용 공고는 ${t + Math.max(1, (s.lastHireMonth === 0 ? 3 : s.lastHireMonth + 3) - t)}개월차부터 낼 수 있습니다`,
    signal: signalFor(s, t + 1), pitch: pitchBlock(s), loan: loanBlock(s), pivots: availablePivots(s), warnings,
    storm: stormAt(s.config, t), eve: eveAt(s.config, t), draft: draftOf(s, t), duel: duelOf(s, t), stand: standOf(s, t), ult: heatFull(s), bold: !calm(s.config),
  }
}

/** 선택하지 않은 안건은 이 기본값으로 처리한다. 화면·봇·반사실 재계산이 모두 같은 함수를 쓴다. */
export function defaultOffer(s: GameState, c: Contract, load: number, room = Infinity): OfferDecision | null {
  const mode = s.policies.autoSign
  if (mode === 'none') return 'decline'
  if (mode === 'all') return 'sign'
  if (load > 5) return 'decline'
  // 급여 줄 돈까지 끌어다 서명하지 않는다. 거절하지도 않고 남겨 두어 직접 고르게 한다.
  return signNeed(s, c) <= room ? 'sign' : null
}

/* ───────────── 한 달 ───────────── */
const beforeReceipt = (e: Effect) => e.k === 'do' && ['arSplit', 'arDelay', 'arClaim', 'subAdvance', 'subDelay'].includes(e.id)

/** 예행 계산에서만 쓰는 답: 아직 고르지 않았으니 이미 벌어진 일만 셈하고 답에 드는 값은 넣지 않는다. */
export const UNANSWERED = '-'

/** preview: 숨은 주사위를 굴리지 않는 예행 계산. 입금은 제때, 심사 중인 대출·지원금은 0원, 장애·이탈은 없는 것으로 본다. 'late'면 고객이 모두 늦고, 깨질 수 있는 계약은 깨지고, 떠날 수 있는 사람은 떠나는 달로 본다. */
export function tick(prev: GameState, plan: MonthPlan, preview: boolean | 'late' = false): GameState {
  const last = lastOf(prev.config)
  if (prev.phase === 'ended' || prev.turn >= last) return prev
  const t = prev.turn + 1
  const s = cloneState(prev)
  if (preview) s.config = { ...s.config, marketSeed: PREVIEW, pathSeed: marketSeedOf(prev.config), late: preview === 'late' }
  s.turn = t
  s.drivers = {}
  const book = new Book(s, t)
  const opening = s.cash
  const seed = marketSeedOf(s.config)
  const brief = monthBrief(prev)
  const fx = s.config.fixture
  const fall = (what: string, why: string) => s.fallbacks.push({ month: t, what, why })
  s.mods = s.mods.filter(m => m.until >= t)

  // 정책 (지속 설정)
  const pol = s.policies
  if (plan.priority) pol.priority = plan.priority
  if (plan.side) pol.side = plan.side
  if (plan.focus) pol.focus = plan.focus
  if (plan.autoSign) pol.autoSign = plan.autoSign
  if (plan.ad !== undefined && [0, 100, 300, 600].includes(plan.ad)) pol.ad = plan.ad
  if (plan.founderPay !== undefined && [0, 150, 250, 350].includes(plan.founderPay)) pol.founderPay = plan.founderPay
  if (plan.flex !== undefined) pol.flex = plan.flex
  pol.workMode = plan.workMode ?? 'normal'
  if (plan.price !== undefined && sectorOf(s.sector).saas?.priceTiers.includes(plan.price)) s.saas.price = plan.price
  const issues: CreateIssue[] = []
  setAllocs(s, plan.alloc, issues, t)
  for (const i of issues) fall(i.what, i.why)
  keepPromise(s, plan, t)
  if (pol.flex && !plan.alloc && !fx) flexAlloc(s, t)
  // 가득 찬 기세는 한 번에 쓴다
  const ult = plan.ult && brief.ult ? plan.ult : undefined
  if (plan.ult && !ult) fall('기세', '아직 가득 차지 않음')
  if (ult) useUlt(s, ult, t)

  // ①② 시장 신호 갱신, 사건의 자동 효과
  s.market = marketAt(s, t)
  const pre = teamMetrics(s, t)
  const preBonus = bonusOf(s.activeSynergies)
  const holds: EffectCtx['holds'] = {}
  const late: (() => void)[] = []
  // 확률은 화면에 적힌 그대로 굴린다. 함께 고른 다른 답이 회사를 바꾸기 전의 값이다. 옛 판은 그때 셈하던 대로 둔다.
  const at = calm(s.config) ? undefined : oddsNow(prev, plan)
  const chosen: { inst: EventInstance; choice: string }[] = []
  for (const got of brief.events) {
    const inst = ult === 'dodge' && got.def.flash === 'blow' && !got.noop ? { ...got, noop: '기세로 판을 뒤집어 없던 일로 했습니다.' } : got
    const ctx: EffectCtx = { t, inst, m: pre, b: preBonus, book, holds, late, at }
    s.flags['last_' + inst.id] = t
    if (inst.noop) {
      s.eventHistory.push({ month: t, id: inst.id, choice: '', noop: inst.noop })
      log(s, t, 'eventNoop', 'info', { id: inst.id, name: inst.def.name, why: inst.noop })
      // 시장 전체에 걸리는 효과(경쟁·수요)만 그대로 적용한다
      if (inst === got) applyEffects(s, inst.def.impact.filter(e => e.k === 'mod' && (e.m === 'competition' || e.m === 'modelCost' || e.m === 'cloudCost')), ctx)
      continue
    }
    applyEffects(s, inst.def.impact, ctx)
    let choice = plan.events?.[inst.id] ?? ''
    if (preview && choice === UNANSWERED) continue
    if (!inst.def.choices.some(c => c.id === choice)) {
      if (choice) fall(`${inst.def.name} 선택`, '이 분기에서는 없는 선택지라 기본값 적용')
      choice = inst.def.def
    }
    chosen.push({ inst, choice })
    // 지급일 협의는 입금일 전에 끝난다. 월초 입금보다 먼저 반영해야 '미뤘는데 들어온 돈'이 생기지 않는다.
    applyEffects(s, inst.def.choices.find(c => c.id === choice)!.effects.filter(beforeReceipt), ctx)
  }
  // 걸어 둔 기회의 결과. 타지 않은 기회도 어떻게 됐는지 알려 준다. 예행 계산에서는 빗나간 것으로 본다.
  s.bets = s.bets.map(b => {
    if (b.due !== t || b.hit !== undefined) return b
    const hit = seed !== PREVIEW && rollOf(seed, b.month, b.id, b.p)
    if (b.taken && hit) addHeat(s, STORM.heat.betWon)
    if (b.taken) applyEffects(s, hit ? b.win : b.lose, { t, inst: { id: `${b.id}:end`, def: eventOf(b.id) }, m: pre, b: preBonus, book, holds, late })
    // 들인 돈과 얻은 것을 나누어 적는다
    const all = hit ? b.win : b.lose, spent = all.reduce((a, e) => a + (e.k === 'cost' ? e.v : 0), 0), got = effectTags(all.filter(e => e.k !== 'cost')).map(x => x.text).join(', ')
    if (seed !== PREVIEW) {
      const p = { id: b.id, name: b.name, how: b.choice, text: hit ? b.won : b.lost, got: `${spent && b.taken ? `들인 돈: ${spent.toLocaleString('ko-KR')}만원. ` : ''}${got ? `${hit ? '얻은 것' : '잃은 것'}: ${got}.` : ''}`.trim(), p: Math.round(b.p * 100), month: b.month }
      if (eventOf(b.id).card) {
        // 모임에서 만난 사람: 믿었다가 당했는지, 확인하고 피했는지, 보낸 사람이 진짜였는지
        const loss = s.ledger.reduce((a, r) => a + (r.id.startsWith(`ev:${b.id}:${b.month}:`) ? r.out : 0), 0), scam = b.taken && !hit && b.choice === 'trust'
        if (scam) { s.flags.scamAt = t; s.flags.scamLoss = loss; s.flags.scams = (s.flags.scams ?? 0) + 1; s.flags.scamSum = (s.flags.scamSum ?? 0) + loss }
        log(s, t, hit ? (b.taken ? 'netWon' : 'netMissed') : scam ? 'scammed' : b.taken ? 'scamSeen' : 'scamGone', hit ? (b.taken ? 'good' : 'warn') : scam ? 'bad' : b.taken ? 'good' : 'info', { ...p, loss }, scam ? { cash: -loss } : undefined)
      } else log(s, t, b.taken ? (hit ? 'betWon' : 'betLost') : hit ? 'betMissed' : 'betDodged', b.taken ? (hit ? 'good' : 'bad') : hit ? 'warn' : 'info', p)
    }
    return { ...b, hit }
  })
  s.market = marketAt(s, t)

  // ③ 월초 입금과 금융 실행
  receiveDue(s, t, 'start', book, pre.coverage.finance, preBonus)
  runFunding(s, t, book, pre.coverage.finance)
  if (fx?.grants) for (const g of fx.grants) if (g.month === t) book.receive(`grant:fx:${t}`, 'grant', '용도 제한 지원금', g.amount, 1)

  // 지급 위기 대응
  if (prev.phase === 'crisis') for (const a of plan.crisis ?? []) crisisAction(s, t, a, book, fall)
  // 동아줄과 마지막 승부로 들어온 돈은 밀린 돈부터 갚는다
  for (const { inst, choice } of chosen) if (inst.def.rope && choice !== 'no') {
    const c = inst.def.choices.find(x => x.id === choice)!
    applyEffects(s, c.effects, { t, inst, m: pre, b: preBonus, book, holds, late })
    s.flags.ropes = (s.flags.ropes ?? 0) + 1
    const cash = c.effects.reduce((a, e) => a + (e.k === 'gain' ? e.v : 0), 0)
    log(s, t, 'rope', 'good', { id: choice, name: c.label, cash }, { cash })
  }
  if (brief.stand && !(preview && (plan.stand?.how as string) === UNANSWERED)) {
    const how = brief.stand.ways.find(w => w.def.id === plan.stand?.how) ?? brief.stand.ways[0], r = standMoney(brief.stand, how.def.id, plan.stand?.score)
    book.receive(`stand:${t}`, 'rescue', `마지막 승부: ${how.def.name}`, r.money, 4)
    if (r.won) s.flags.saved = t
    log(s, t, 'stand', 'warn', { name: how.def.name, play: r.play, bonus: r.bonus, total: r.total, money: r.money, need: brief.stand.need, auto: r.auto ? 1 : 0 }, { cash: r.money })
  }
  book.settlePayables(5)

  // ④ 선택 반영
  for (const { inst, choice } of chosen) {
    const c = inst.def.choices.find(x => x.id === choice)!
    const ctx: EffectCtx = { t, inst, m: pre, b: preBonus, book, holds, late, at }
    if (!inst.def.rope || choice === 'no') applyEffects(s, c.effects.filter(e => !beforeReceipt(e)), ctx)
    s.eventHistory.push({ month: t, id: inst.id, choice })
    log(s, t, 'event', 'info', { id: inst.id, name: inst.def.name, choice: c.label, who: inst.whoName ?? '', price: inst.price ?? 0 })
    // 걸어 본 답은 결과가 나올 때까지 적어 둔다. 보낸 기회도 처음 답을 골랐다고 치고 적어 둔다.
    const main = c.bet ? c : inst.def.flash === 'chance' || inst.def.card ? inst.def.choices.find(x => x.bet) : undefined
    if (main?.bet && t + main.bet.due <= last) s.bets.push({ id: inst.id, name: inst.def.name, month: t, due: t + main.bet.due, choice: main.id, p: betOdds(main.bet, at?.s ?? s, at?.m ?? pre, !!inst.def.card), taken: !!c.bet, win: main.bet.win, lose: main.bet.lose, won: main.bet.won, lost: main.bet.lost })
    if (inst.id === 'C04' && choice !== 'pass') hireStar(s, prev, t, choice === 'grab', book, plan, ctx)
  }
  if (brief.draft && !(preview && plan.relic === UNANSWERED)) takeRelic(s, plan, t, brief.draft, { t, inst: { id: 'relic', def: chosenDef }, m: pre, b: preBonus, book, holds, late }, fall)
  if (brief.duel) runDuel(s, plan, t, brief.duel, { t, inst: { id: brief.duel.id, def: chosenDef }, m: pre, b: preBonus, book, holds, late })
  s.market = marketAt(s, t)
  applyPeoplePlan(s, plan, t, brief, book, fall)
  applyFundingPlan(s, plan, t, fall)
  if (plan.pivot) applyPivot(s, plan.pivot, t, book, holds, fall)
  if (plan.release && plan.release !== 'hold') launch(s, plan.release, t, fall)
  const hrDone: Record<string, HrPick> = brief.hr ? applyHr(s, plan, t, brief.hr, book, holds, fall) : {}
  if (brief.raiseDue) applyRaise(s, plan.raise ?? 3, t)
  if (brief.move) applyMoves(s, plan, t, brief.move, fall)

  if (s.governance && hasGovernance(s.config)) runBoard(s, prev, plan, book, holds)

  // 계약 제안 결정
  let m = teamMetrics(s, t, preBonus.rampAdd, holds)
  let room = pol.autoSign === 'capacity' ? signRoom(prev) : Infinity
  // 내가 답한 제안이 먼저 돈을 쓰고, 남는 만큼만 대신 서명한다
  const offers = s.contracts.filter(x => x.stage === 'offer').sort((a, b) => Number(!plan.offers?.[a.id]) - Number(!plan.offers?.[b.id]))
  for (const c of offers) {
    const asked = plan.offers?.[c.id], need = signNeed(s, c)
    const what = asked ?? (pol.autoSign === 'ask' ? null : defaultOffer(s, c, capacityLoad(s, m).months, room))
    if (!what) { if (pol.autoSign !== 'ask') log(s, t, 'offerHeld', 'warn', { client: c.client, amount: c.amount, need }, { ref: c.id }); continue }
    if (what !== 'decline') room -= need
    if (brief.bold && what !== 'decline' && plan.haggle?.[c.id] && !callMore(s, c, plan.haggle[c.id], t, prev)) continue
    decideOffer(s, c, what, t, m, preBonus, at)
  }
  if (plan.offers) for (const id in plan.offers) if (!prev.contracts.some(c => c.id === id && c.stage === 'offer')) fall(`계약 ${id}`, '이 분기에서는 이 제안이 오지 않음')
  s.closed.push(...s.contracts.filter(c => c.stage === 'lost'))
  s.contracts = s.contracts.filter(c => c.stage !== 'lost')

  // ⑤ 조합 판정 후 계약·생산·서비스 진척
  const rampBonus = preBonus.rampAdd + ((s.flags.rampBoost ?? 0) >= t ? 0.1 : 0)
  m = teamMetrics(s, t, rampBonus, holds)
  const views = ruleViews(s, m)
  s.activeSynergies = views.filter(v => v.state === 'on').map(v => v.id)
  for (const id of s.activeSynergies) if (!s.seenSynergies.includes(id)) { s.seenSynergies.push(id); addHeat(s, STORM.heat.synergy); log(s, t, 'synergy', 'good', { id, name: views.find(v => v.id === id)!.name }) }
  const b: TeamBonus = bonusOf(s.activeSynergies)
  s.activeBottlenecks = fx ? [] : bottlenecks(s, m, fixedCosts(s, t).total).map(x => x.id)
  for (const id of s.activeBottlenecks) if (!s.seenBottlenecks.includes(id)) s.seenBottlenecks.push(id)

  let revenue = 0, direct = 0
  if (!fx) {
    const points = buildPoints(s, m, b, t)
    const share = pol.priority === 'product' ? 0.35 : pol.priority === 'balanced' ? 0.6 : 0.88
    const need = s.contracts.filter(c => c.stage === 'signed').reduce((a, c) => a + Math.max(0, c.buildNeed - c.buildDone), 0)
    const toContract = Math.min(need, points * share)
    const left = workContracts(s, t, toContract, m.power.deliver * (0.8 + 0.2 * (s.clarity / 100)), b, book)
    const productPts = points - toContract + left.buildLeft
    updateMarketFit(s, t, m, b)
    updateProduct(s, t, m, b, points, productPts, book)
    // ⑥ 검수·인식·청구
    revenue += reviewContracts(s, t, m, b, book)
    const mnt = billMaintenance(s, t, m)
    revenue += mnt.revenue
    direct += mnt.cost
    const sa = runSaas(s, t, m, b)
    revenue += sa.revenue
    direct += sa.cost
    if (mnt.cost + sa.cost > 0) book.pay({ id: `model:${t}`, category: 'model', label: sa.cost > 0 ? '모델·서버 사용료' : '유지관리 운영비', amount: mnt.cost + sa.cost }, 24)
    for (const f of late) f()
    advanceDeals(s, t, m, b)
    addLeads(s, t, m, b)
    addSideLeads(s, t, m)
  } else if (fx.scripted) {
    for (const x of fx.scripted) if (x.acceptMonth === t) {
      const c = s.contracts.find(k => k.id === x.id)!
      c.stage = 'accepted'
      c.accepted = t
      revenue += x.amount
      for (const r of x.receipts) if (r.kind === 'balance') s.schedule.push({ id: `${x.id}:bal`, contractId: x.id, kind: 'balance', label: `${x.client} 잔금`, amount: r.amount, month: r.month, timing: 'start', delays: 9 })
      s.contracts = s.contracts.filter(k => k !== c)
      s.closed.push(c)
      log(s, t, 'accepted', 'good', { client: x.client, amount: x.amount, rest: x.amount - c.received, pay: 0 }, { ref: x.id })
    }
  }
  s.flags.fxRevenue = (s.flags.fxRevenue ?? 0) + (fx ? revenue : 0)

  // 일을 끝내거나 유료 고객이 늘면 기세가 오른다
  addHeat(s, Math.min(STORM.heat.acceptedMax, STORM.heat.accepted * (s.log.slice(prev.log.length).filter(l => l.kind === 'accepted').length + (s.saas.paid > prev.saas.paid ? 1 : 0))))

  // ⑦ 월말 입금
  receiveDue(s, t, 'end', book, m.coverage.finance, b)

  // ⑧ 임금 → 필수 비용 → 세금·채무 (지급 순서는 게임 가정이며 법률 순위가 아니다)
  payMonth(s, t, book)

  // ⑨ 회복·학습·이탈
  if (!fx) updatePeople(s, t, m, b, book)
  if (brief.hr) scoutAnswers(s, t, brief.hr, hrDone, book, brief.raiseDue ? plan.raise ?? 3 : 3)
  if (s.governance && hasGovernance(s.config)) closeBoardMonth(s)
  // 다음 달이 인사 시즌이면 공고를 내지 않아도 이력서가 온다
  const known = [s.founder, ...s.staff].map(p => p.id).concat(s.alumni.map(a => a.id), s.pool.map(p => p.id))
  if (!fx && HR_MONTHS.includes(t + 1)) for (const id of postingIds(s.config, s.context, `hr${t + 1}`, known)) s.pool.push({ id, until: t + 2, source: 'season' })
  // 가끔은 공고를 내지 않아도 우편함에 이력서 한 장이 들어 있다
  else if (!fx && !isOld(s.config) && t >= 2 && t < last - 4 && u(marketSeedOf(s.config), 'market', t + 1, 'walkin') < COEF.hire.walkin && seed !== PREVIEW) for (const id of postingIds(s.config, s.context, `wk${t + 1}`, known, 1)) { s.pool.push({ id, until: t + 4, source: 'walkin' }); log(s, t, 'walkin', 'info', { job: resolveCandidate(id)!.archetypeName, who: resolveCandidate(id)!.alias }) }

  // ⑩ 스스로 정리하기로 했다면 갚을 것을 모두 갚고, 아니면 위기 판정
  if (plan.windDown) {
    const w = windDownEstimate(s)
    if (w.net >= 0) { closeDown(s, w, book); s.flags.windDown = 1; log(s, t, 'windDown', 'info', { net: w.net }) } else fall('회사 정리', `모두 갚으려면 ${-w.net}만원이 모자람`)
  }
  // 회사를 넘기는 달에 못 준 돈은 인수 회사가 이어받아 갚고 대금에서 뺀다
  const owed = payableOf(s)
  if (s.flags.acquired && owed > 0 && owed <= s.flags.acquired) {
    const list = s.payables
    s.payables = []
    s.flags.acquired -= owed
    book.receive(`sale:${t}`, 'factoring', '인수 회사가 이어받아 갚은 돈', owed, 30)
    for (const p of list) book.pay({ id: `sale:${p.id}`, category: p.category, label: `밀린 ${p.label}`, amount: p.amount, ...(p.ref ? { ref: p.ref } : {}) }, 30)
    log(s, t, 'saleOwed', 'info', { amount: owed })
  }
  judgeCrisis(s, prev, t)
  if (s.rival) { const v = rivalEarn(s, t); s.rival.m.push(v); s.rival.sum += v }
  // 모두가 우리를 보는 동안에는 이번 달에 오르내린 평판이 두 배가 된다
  if (t >= (s.flags.spotFrom ?? 999) && t <= (s.flags.spotTo ?? 0)) s.reputation = clamp(prev.reputation + 2 * (s.reputation - prev.reputation), 0, 100)
  if (brief.storm) { addHeat(s, STORM.heat.storm); if (!s.flags.insolvent && t === brief.storm.storm.end) log(s, t, 'stormOut', 'good', { n: brief.storm.storm.n + 1 }) }
  addHeat(s, STORM.heat.month)

  // ⑪ 월 요약·가치·점수
  summarize(s, t, opening, revenue, direct, m, book)
  if (s.flags.windDown) s.taxAccrued = 0 // 정리하면서 이미 냈다
  if (t % 12 === 0) { yearRace(s, t); s.milestones.push(reviewYear(s)) }
  // 마지막 달에 지급하지 못한 돈이 남았으면 생존으로 세지 않는다
  if (t >= last && s.payables.length && !s.flags.insolvent && !s.flags.acquired && !s.flags.windDown) {
    s.flags.insolvent = t
    log(s, t, 'insolvent', 'bad', { owed: payableOf(s), since: s.crisisSince })
  }
  if (s.flags.acquired || s.flags.windDown || s.flags.insolvent || t >= last) {
    s.phase = 'ended'
    s.outcome = settle(s)
    log(s, t, 'end', s.flags.insolvent ? 'bad' : 'good', { ending: s.outcome.ending })
  }
  if (book.duplicates.length) fall('중복 전표', book.duplicates.join(', '))
  book.seal()
  return s
}

/* ───────────── 폭풍, 비법, 맞대결, 기세 ───────────── */

/** 비법과 맞대결의 효과를 걸 때 쓰는 빈 사건 */
const chosenDef = { id: '', scope: 'external' as const, name: '', weight: 0, cooldown: 0, headline: '', body: '', impact: [], choices: [], def: '', preventable: false, ref: '', lesson: '' }

function useUlt(s: GameState, id: UltId, t: number) {
  s.heat = 0
  s.flags.ults = (s.flags.ults ?? 0) + 1
  let got = 0
  if (id === 'push') { s.flags.push = t; for (const p of [s.founder, ...s.staff]) p.fatigue = clamp(p.fatigue + STORM.ult.fatigue, 0, 100) }
  // 받을 돈을 모두 이번 달 첫 입금으로 당긴다. 수수료는 없다.
  if (id === 'collect') for (const x of s.schedule) if (x.kind === 'balance') { if (x.month > t) got += x.amount; x.month = Math.min(x.month, t); x.timing = 'start'; x.delays = 9 }
  log(s, t, 'ult', 'good', { id, got })
}

function takeRelic(s: GameState, plan: MonthPlan, t: number, draft: string[], ctx: EffectCtx, fall: (a: string, b: string) => void) {
  if (plan.relic && !draft.includes(plan.relic)) fall(`비법 ${relicOf(plan.relic)?.name ?? ''}`.trim(), '이 분기에서는 놓이지 않은 비법')
  const id = plan.relic && draft.includes(plan.relic) ? plan.relic : pickRelic(s, draft), r = relicOf(id)!, had = setsOf(s).length, was = hookOf(s, 'morale'), adv = hookOf(s, 'advance')
  s.relics.push({ id, month: t })
  applyEffects(s, relicFor(id, s.sector).effects, { ...ctx, inst: { ...ctx.inst, id } })
  const mood = hookOf(s, 'morale') - was, more = hookOf(s, 'advance') - adv
  if (mood) for (const p of [s.founder, ...s.staff]) p.morale = clamp(p.morale + mood, 0, 100)
  // 아직 서명하지 않은 계약에도 바로 듣는다
  if (more) for (const c of s.contracts) if (c.stage === 'lead' || c.stage === 'proposal' || c.stage === 'offer') c.advancePct = Math.min(60, c.advancePct + more)
  log(s, t, 'relic', 'good', { id, name: r.name, text: relicFor(id, s.sector).text, of: draft.join(',') })
  const sets = setsOf(s)
  if (sets.length > had) { const x = sets.find(q => q.id === r.suit) ?? sets[sets.length - 1]; log(s, t, 'relicSet', 'good', { id: x.id, name: x.set, text: x.text }) }
}

/** 폭풍 마지막 달의 맞대결. 점수는 결재 내용에 적혀 있고, 상대의 점수는 시드가 정한다. */
function runDuel(s: GameState, plan: MonthPlan, t: number, d: DuelBrief, ctx: EffectCtx) {
  const seed = marketSeedOf(s.config)
  if (seed === PREVIEW) return // 예행 계산에서는 결과를 모른다
  const p = playScore(plan.play?.[d.id]), foe = foeScore(seed, t, d), won = p.v + d.bonus >= foe
  s.duels.push({ month: t, id: d.id, play: p.v, auto: p.auto, bonus: d.bonus, foe, won })
  applyEffects(s, won ? d.win : d.lose, ctx)
  if (s.rival) s.rival.adj = clamp(s.rival.adj + (won ? -STORM.duel.gap : STORM.duel.gap), -0.4, 0.5)
  addHeat(s, won ? STORM.heat.duelWon : STORM.heat.duelLost)
  log(s, t, won ? 'duelWon' : 'duelLost', won ? 'good' : 'bad', { id: d.id, name: d.def.name, foe: rivalOf(s)?.name ?? '', mine: p.v + d.bonus, play: p.v, bonus: d.bonus, theirs: foe, text: won ? d.def.won : d.def.lost })
}

/** 값을 더 부른다. 참는 값을 넘기면 고객이 자리를 뜬다. 떠날 확률은 화면이 적은 그대로, 이번 달에 고른 비법과 답을 넣기 전의 회사로 셈한다. */
function callMore(s: GameState, c: Contract, n: number, t: number, prev: GameState): boolean {
  const k = clamp(Math.round(n), 1, HAGGLE_MAX), pct = Math.round(haggleUp(k) * 100), p = Math.round(haggleOdds(prev, k) * 100)
  if (haggleGone(prev, c, k)) { c.stage = 'lost'; log(s, t, 'haggleLost', 'bad', { client: c.client, amount: c.amount, pct, p }, { ref: c.id }); return false }
  const was = c.amount
  c.amount = roundTo(c.amount * (1 + haggleUp(k)), 10)
  c.listAmount = Math.max(c.listAmount, c.amount)
  log(s, t, 'haggled', 'good', { client: c.client, pct, more: c.amount - was, p }, { ref: c.id })
  return true
}

/** 12월에 그해 번 돈을 맞수와 견준다 */
function yearRace(s: GameState, t: number) {
  const r = raceOf(s, t / 12), k = STORM.race
  if (!r) return
  const won = r.mine >= r.theirs, d = won ? 1 : -1
  s.reputation = clamp(s.reputation + d * k.stat, 0, 100)
  for (const p of [s.founder, ...s.staff]) p.morale = clamp(p.morale + d * k.morale, 0, 100)
  if (won) { addHeat(s, STORM.heat.raceWon); s.flags.races = (s.flags.races ?? 0) + 1 }
  log(s, t, won ? 'raceWon' : 'raceLost', won ? 'good' : 'warn', { foe: rivalOf(s)?.name ?? '', mine: r.mine, theirs: r.theirs, year: t / 12 })
}

/* ───────────── 세부 단계 ───────────── */

function receiveDue(s: GameState, t: number, timing: 'start' | 'end', book: Book, finCov: number, b: TeamBonus) {
  const seed = marketSeedOf(s.config)
  const keep: GameState['schedule'] = []
  const cashFlowGap = s.activeBottlenecks.includes('B07') ? 1.35 : 1
  for (const x of s.schedule) {
    if (x.month > t || x.timing !== timing) { keep.push(x); continue }
    const c = s.contracts.find(q => q.id === x.contractId) ?? s.closed.find(q => q.id === x.contractId)
    if (x.kind === 'balance' && c && x.delays < 2) {
      const p = clamp(c.delayTrait * levelOf(s.config).delayMult * (1.35 - 0.8 * (finCov / 100)) * b.payDelayMult * modMul(s, 'payDelay', t) * cashFlowGap, 0, 0.7)
      if (s.config.late || (seed !== PREVIEW && u(seed, 'delay', x.id, x.delays) < p)) {
        keep.push({ ...x, month: t + 1, delays: x.delays + 1 })
        log(s, t, 'payDelay', 'warn', { client: c.client, amount: x.amount, p: Math.round(p * 100) }, { ref: x.contractId })
        continue
      }
    }
    const cat: LedgerCategory = x.kind === 'loan' ? 'loan' : x.kind === 'invest' ? 'invest' : x.kind === 'grant' ? 'grant' : x.kind === 'advance' ? 'advance' : x.contractId ? (c && !isMain(c) ? 'side' : 'customer') : 'subscription'
    const ok = book.receive(x.id, cat, x.label, x.amount, timing === 'start' ? 3 : 28, x.contractId || undefined)
    if (ok && c && (x.kind === 'advance' || x.kind === 'balance')) {
      const live = s.contracts.find(q => q.id === c.id)
      if (live) live.received += x.amount
      else {
        const i = s.closed.findIndex(q => q.id === c.id)
        if (i >= 0) {
          const k = s.closed[i], got = k.received + x.amount
          s.closed[i] = { ...k, received: got, stage: k.stage === 'accepted' && got >= k.amount ? 'closed' : k.stage } // 다 받아야 끝난 계약
        }
      }
      if (x.kind === 'balance') log(s, t, 'paid', 'good', { client: c.client, amount: x.amount }, { ref: c.id, cash: x.amount })
    }
    if (x.kind === 'invest') s.funding.raised += x.amount
  }
  s.schedule = keep
}

function runFunding(s: GameState, t: number, book: Book, finCov: number) {
  const seed = marketSeedOf(s.config)
  const f = s.funding
  if (f.loanReview === t) {
    f.loanReview = 0
    const n = s.loans.filter(l => l.id.startsWith('loan')).length
    const ttm = s.months.slice(-12).reduce((a, m) => a + m.revenue, 0)
    const p = loanOdds(s, finCov)
    if (seed !== PREVIEW && u(seed, 'loan', t, n) < p) {
      const amount = n === 0 ? COEF.loan.amount : clamp(Math.round((ttm * 0.18) / 500) * 500, 2000, 10000)
      const id = `loan${n + 1}`
      s.loans.push({ id, label: `정책자금 대출(가상) ${n + 1}차`, principal: amount, balance: amount, rate: s.market.loanRate, start: t, grace: COEF.loan.grace, months: COEF.loan.months })
      book.receive(`${id}:in`, 'loan', `정책자금 대출(가상) ${n + 1}차`, amount, 3)
      f.loanCount++
      log(s, t, 'loanOk', 'good', { amount, years: COEF.loan.grace / 12, rate: Math.round(s.market.loanRate * 1000) / 10, p: Math.round(p * 100) }, { cash: amount })
    } else {
      s.flags.loanAgain = t + 4
      log(s, t, 'loanNo', 'bad', { p: Math.round(p * 100) })
    }
  }
  if (f.grantReview && f.grantReview.month === t) {
    const g = f.grantReview
    f.grantReview = undefined
    const p = clamp(g.p + 0.3 * (s.docs / 100) + 0.12 * (s.evidence / 100) + 0.1 * (s.product.secure / 100) + ((s.flags.grantBoost ?? 0) >= t ? 0.15 : 0), 0.05, 0.9)
    if (seed !== PREVIEW && u(seed, 'grant', t) < p) {
      const self = Math.round((g.amount * (s.flags.grantSelf ?? 20)) / 100)
      book.receive(`grant:${t}`, 'grant', '지원사업비(용도 제한)', g.amount, 4)
      book.pay({ id: `grantSelf:${t}`, category: 'misc', label: '지원사업 자부담·보고 준비', amount: Math.round(self * 0.5) }, 4)
      f.grantTotal += g.amount
      log(s, t, 'grantOk', 'good', { amount: g.amount, self: Math.round(self * 0.5), p: Math.round(p * 100) }, { cash: g.amount })
    } else {
      f.grantLost++
      s.flags.grantFailed = t + 1
      log(s, t, 'grantNo', 'warn', { p: Math.round(p * 100) })
    }
  }
  if (f.pitchUntil === t) {
    f.pitchUntil = 0
    const p = pitchOdds(s)
    if (u(seed, 'pitch', t, f.pitchCount) < p) {
      const o = termOffer(s, u(seed, 'pitch', t, 'size'))
      f.term = { id: `term${f.pitchCount}`, ...o, expires: t + 1, name: `가상 투자사 ${['가온', '나루', '다산', '라온'][f.pitchCount % 4]}` }
      log(s, t, 'termIn', 'good', { amount: o.amount, pre: o.pre, bp: o.investorBp, p: Math.round(p * 100) })
    } else {
      s.flags.pitchAgain = t + 5
      log(s, t, 'pitchNo', 'warn', { p: Math.round(p * 100) })
    }
  } else if (f.term && f.term.expires < t) {
    f.term = undefined
    log(s, t, 'termGone', 'info', {})
  }
  if (f.term === undefined && s.flags.closing === t) {
    // 실제 납입은 schedule을 통해 들어왔고 여기서 지분을 확정한다
    s.flags.closing = 0
  }
}

function applyFundingPlan(s: GameState, plan: MonthPlan, t: number, fall: (a: string, b: string) => void) {
  if (plan.applyLoan) {
    const why = loanBlock({ ...s, turn: t - 1 })
    if (why) fall('대출 신청', why)
    else { s.funding.loanReview = t + COEF.loan.review; log(s, t, 'loanApply', 'info', {}) }
  }
  if (plan.pitch) startPitch(s, t)
  if (plan.term && s.funding.term) {
    const o = s.funding.term
    if (plan.term === 'accept') {
      s.cap = dilute(s.cap, o.name, o.amount, o.pre)
      s.schedule.push({ id: `${o.id}:close`, contractId: '', kind: 'invest', label: `${o.name} 투자 납입`, amount: o.amount, month: t + COEF.vc.close, timing: 'start', delays: 0 })
      log(s, t, 'termYes', 'good', { amount: o.amount, bp: o.investorBp, month: t + COEF.vc.close })
    } else log(s, t, 'termNo', 'info', { amount: o.amount })
    s.funding.term = undefined
    s.flags.pitchAgain = t + 10
  } else if (plan.term) fall('투자 조건 결정', '이 분기에서는 투자 제안이 없음')
}

function applyPeoplePlan(s: GameState, plan: MonthPlan, t: number, brief: MonthBrief, book: Book, fall: (a: string, b: string) => void) {
  for (const id of plan.letGo ?? []) {
    const p = s.staff.find(x => x.id === id)
    if (!p) { fall('계약 종료', '이 분기에는 없는 팀원'); continue }
    const cost = severanceOf(p)
    book.pay({ id: `settle:${p.id}:${t}`, category: 'settlement', label: `${p.alias} 정산·전환 지원`, amount: cost }, 11)
    removePerson(s, p, t, 'plan')
    for (const q of [s.founder, ...s.staff]) q.morale = clamp(q.morale - 7, 0, 100)
    log(s, t, 'letGo', 'warn', { who: p.alias, cost }, { cash: -cost })
  }
  if (plan.postJob) {
    if (!brief.hireOpen) fall('채용 공고', brief.hireWhy)
    else {
      s.postings++
      s.lastHireMonth = t
      book.pay({ id: `post:${t}`, category: 'recruit', label: '채용 공고·서류 검토', amount: COEF.cost.post }, 11)
      const taken = [s.founder, ...s.staff].map(p => p.id).concat(s.alumni.map(a => a.id), s.pool.map(p => p.id))
      const came = postingIds(s.config, s.context, t, taken)
      for (const id of came) s.pool.push({ id, until: t + 3, source: 'posting' })
      log(s, t, 'posted', 'info', { n: came.length })
    }
  }
  for (const h of plan.hires ?? []) {
    const c = resolveCandidate(h.id)
    if (!c || s.staff.some(p => p.id === h.id) || !s.pool.some(x => x.id === h.id && x.until >= t)) { fall(`채용 ${c?.alias ?? h.id}`, '이 분기에서는 지원 상태가 아님'); continue }
    if (s.staff.length >= 9) { fall(`채용 ${c.alias}`, '팀 정원 초과'); continue }
    if (s.config.marketSeed !== PREVIEW && !offerAccepted(s.config, h.id, h.offer)) { log(s, t, 'offerNo', 'info', { who: c.alias }); continue }
    hireInto(s, c, h.offer, t)
    const p = s.staff[s.staff.length - 1]
    p.evidence = 1
    s.lastHireMonth = t
    const a = plan.alloc?.[p.id]
    p.alloc = validAlloc(a) ? { ...a } : suggestAlloc(s, [{ id: p.id, founder: false, skills: p.skills }])[p.id]
    log(s, t, 'hired', 'good', { who: p.alias, job: p.archetype, pay: p.salary })
  }
  s.pool = s.pool.filter(x => x.until >= t && !s.staff.some(p => p.id === x.id))
}

/** 시장에 나온 사람을 데려온다. 부른 값이면 바로 오고, 시세를 말하면 올 수도 있고 안 올 수도 있다. */
function hireStar(s: GameState, prev: GameState, t: number, grab: boolean, book: Book, plan: MonthPlan, ctx: EffectCtx) {
  const x = starOf(prev, t), c = x && resolveCandidate(x.id)
  if (!x || !c || s.staff.length >= 9 || s.staff.some(p => p.id === x.id)) return
  if (!grab && !(s.config.marketSeed !== PREVIEW && u(marketSeedOf(s.config), 'market', t, 'star', 'deal') < STAR_DEAL)) { log(s, t, 'starNo', 'info', { who: x.alias, p: Math.round(STAR_DEAL * 100) }); return }
  if (grab) book.pay({ id: `sign:${t}`, category: 'recruit', label: `${x.alias} 계약금`, amount: x.sign }, 11)
  hireInto(s, c, 'standard', t)
  const p = s.staff[s.staff.length - 1], a = plan.alloc?.[p.id]
  if (grab) p.salary = x.pay
  s.reputation = clamp(s.reputation + 4, 0, 100)
  // 함께 일하던 고객이 따라온다. 구독 회사에는 이름을 듣고 써 보러 오는 사람이 는다.
  if (sectorOf(s.sector).model === 'saas') applyEffects(s, [{ k: 'mod', m: 'trial', mul: 1.5, months: 4, from: 1, hold: true }], ctx)
  else { s.flags.bonusLeads = (s.flags.bonusLeads ?? 0) + 1; s.flags.bonusBoost = Math.max(s.flags.bonusBoost ?? 0, 25) }
  p.evidence = 1
  p.alloc = validAlloc(a) ? { ...a } : suggestAlloc(s, [{ id: p.id, founder: false, skills: p.skills }])[p.id]
  log(s, t, 'hired', 'good', { who: p.alias, job: p.archetype, pay: p.salary })
}

function applyRaise(s: GameState, pct: number, t: number) {
  const v = [0, 3, 6].includes(pct) ? pct : 3
  for (const p of s.staff) if (p.tenure >= 6) {
    p.salary = Math.round((p.salary * (1 + v / 100)) / 5) * 5
    p.morale = clamp(p.morale + (v === 0 ? -9 : v === 3 ? 0 : 6), 0, 100)
  }
  log(s, t, 'raise', v === 0 ? 'warn' : 'info', { pct: v })
}

export const PIVOT_COST = 300
function applyPivot(s: GameState, id: PivotId, t: number, book: Book, holds: EffectCtx['holds'], fall: (a: string, b: string) => void) {
  if (!availablePivots({ ...s, turn: t - 1 }).includes(id)) { fall('사업 전환', '이 분기에서는 조건이 맞지 않음'); return }
  s.flags.pivoted = t
  s.flags[{ onboarding: 'pivotOnboarding', module: 'pivotModule', audit: 'pivotAudit', poc: 'pivotPoc', license: 'pivotLicense' }[id]] = t
  book.pay({ id: `pivot:${t}`, category: 'event', label: '사업 전환 준비', amount: PIVOT_COST }, 12)
  holds.all = (holds.all ?? 0) + 2
  s.mods.push({ key: 'build', mul: 0.85, from: t, until: t + 1, source: 'pivot' })
  if (id === 'module') s.product.modules = clamp(s.product.modules + 12, 0, 100)
  if (id === 'audit') { s.mods.push({ key: 'price', mul: 1.14, from: t + 1, until: 60, source: 'pivot' }); s.mods.push({ key: 'win', add: 0.05, from: t + 1, until: 60, source: 'pivot' }) }
  log(s, t, 'pivot', 'info', { id })
}

function launch(s: GameState, how: 'launch' | 'beta', t: number, fall: (a: string, b: string) => void) {
  if (s.product.released) return
  const c = releaseCheck(s)
  if (c.ready || (how === 'beta' && c.beta)) {
    s.product.released = true
    s.product.releaseMonth = t
    releaseHeld(s, t)
    s.product.progress = Math.max(s.product.progress, s.product.required * (c.ready ? 1 : 0.8))
    if (!c.ready) s.flags.betaUntil = t + 4
    addHeat(s, STORM.heat.release)
    s.reputation = clamp(s.reputation + (c.ready ? 3 : 0), 0, 100)
    // 인터뷰하며 만난 사람들이 첫 유료 고객이 된다
    if (sectorOf(s.sector).model === 'saas') s.saas.paid += Math.round(Math.min(90, s.interviews * 1.1) * (0.5 + s.fit / 100))
    log(s, t, c.ready ? 'release' : 'beta', 'good', { rel: Math.floor(s.product.reliability) })
  } else fall('출시', c.items.filter(i => !i.ok).map(i => `${i.label} ${i.now}/${i.need}`).join(', '))
}

function crisisAction(s: GameState, t: number, a: string, book: Book, fall: (a: string, b: string) => void) {
  if (a === 'factoring') {
    const items = s.schedule.filter(x => x.kind === 'balance' && x.month > t - 1)
    const sum = items.reduce((v, x) => v + x.amount, 0)
    if (sum <= 0) { fall('채권 조기회수', '받을 돈이 없음'); return }
    const got = Math.round(sum * (1 - COEF.factoring.haircut))
    s.schedule = s.schedule.filter(x => !items.includes(x))
    book.receive(`factor:${t}`, 'factoring', '채권 조기회수', got, 5)
    log(s, t, 'factoring', 'warn', { sum, got, fee: sum - got }, { cash: got })
  } else if (a === 'bridge') {
    if (s.flags.bridge) { fall('긴급 대출', '이미 한 번 사용함'); return }
    s.flags.bridge = t
    const d = COEF.bridge
    s.loans.push({ id: 'bridge', label: '긴급 운영자금(가상)', principal: d.amount, balance: d.amount, rate: d.rate, start: t, grace: d.grace, months: d.months })
    book.receive('bridge:in', 'loan', '긴급 운영자금(가상)', d.amount, 5)
    log(s, t, 'bridge', 'warn', { amount: d.amount, rate: d.rate * 100 }, { cash: d.amount })
  } else if (a === 'cut') {
    s.policies.ad = 0
    s.policies.founderPay = Math.min(s.policies.founderPay, 150)
    s.mods.push({ key: 'cloudCost', mul: 0.7, from: t, until: t + 5, source: 'crisis' })
    for (const p of s.staff) p.morale = clamp(p.morale - 3, 0, 100)
    log(s, t, 'cut', 'warn', {})
  }
}

function payMonth(s: GameState, t: number, book: Book) {
  const fx = s.config.fixture
  if (fx?.fixedMonthlyCost !== undefined) {
    if (fx.fixedMonthlyCost > 0) book.pay({ id: `fixed:${t}`, category: 'fixture', label: '월 고정 지출', amount: fx.fixedMonthlyCost }, 25)
    return
  }
  if (fx?.noCosts) return
  const c = COEF.cost, f = fixedCosts(s, t)
  const fresh = s.staff.filter(p => (p.hiredMonth === 0 && t === 1) || p.hiredMonth === t)
  if (fresh.length) book.pay({ id: `onboard:${t}`, category: 'onboarding', label: `새 팀원 준비 ${fresh.length}명`, amount: c.onboarding * fresh.length }, 25)
  for (const p of s.staff) book.pay({ id: `wage:${p.id}:${t}`, category: 'wage', label: `${p.alias} 급여`, amount: p.salary }, 25)
  if (f.burden) book.pay({ id: `burden:${t}`, category: 'burden', label: '사업주 부담(추정)', amount: f.burden }, 25)
  if (f.founder) book.pay({ id: `founder:${t}`, category: 'founder', label: '대표 급여', amount: f.founder }, 25)
  if (t % 6 === 0 && s.taxAccrued > 0) {
    book.pay({ id: `tax:${t}`, category: 'tax', label: '세금 준비 납부(가상)', amount: s.taxAccrued }, 26)
    s.taxAccrued = 0
    s.flags.halfProfit = 0
  }
  for (const l of s.loans) {
    if (l.balance <= 0 || t <= l.start) continue
    const interest = Math.round((l.balance * l.rate) / 12)
    if (interest) book.pay({ id: `${l.id}:int:${t}`, category: 'interest', label: `${l.label} 이자`, amount: interest }, 26)
    if (t > l.start + l.grace) {
      const p = Math.min(l.balance, Math.ceil(l.principal / l.months))
      const r = book.pay({ id: `${l.id}:pr:${t}`, category: 'principal', label: `${l.label} 원금`, amount: p }, 26)
      l.balance -= r.paid + r.unpaid // 못 낸 원금은 미지급으로 옮겨 이중 계산하지 않는다
    }
  }
  book.pay({ id: `rent:${t}`, category: 'rent', label: '임대·통신·도구', amount: f.rent }, 28)
  book.pay({ id: `cloud:${t}`, category: 'cloud', label: '기본 클라우드', amount: f.cloud }, 28)
  book.pay({ id: `misc:${t}`, category: 'misc', label: '기타 고정비', amount: f.misc }, 28)
  if (f.ad) book.pay({ id: `ad:${t}`, category: 'ad', label: '홍보비', amount: f.ad }, 28)
}

/** 지친 만큼, 의욕이 꺾인 만큼 떠날 확률이 오른다. 그달 말의 피로와 의욕으로 셈하고, 이보다 낮으면 떠나지 않는다. */
export const QUIT_LINE = 0.03
export function quitRisk(p: Pick<Person, 'fatigue' | 'morale'>): { tired: number; low: number; risk: number } {
  const tired = Math.max(0, p.fatigue - 58) * 0.0065, low = Math.max(0, 46 - p.morale) * 0.0095
  return { tired, low, risk: clamp(tired + low, 0, 0.4) }
}

function updatePeople(s: GameState, t: number, m: ReturnType<typeof teamMetrics>, b: TeamBonus, book: Book) {
  const seed = marketSeedOf(s.config)
  const F = COEF.fatigue
  const mode = s.policies.workMode
  const needSum = ROLES.reduce((a, r) => a + m.need[r], 0), powSum = ROLES.reduce((a, r) => a + Math.min(m.power[r], m.need[r] * 1.3), 0)
  const stress = clamp((needSum / Math.max(0.3, powSum) - 1.02) / 0.5, 0, 1)
  const lateNow = s.contracts.some(c => c.stage === 'signed' && t >= c.due && isMain(c))
  const unpaid = s.payables.some(p => p.category === 'wage' || p.category === 'founder')
  const lonely = bottleneckHit(s, 'B09'), ease = hookOf(s, 'fatigue'), mood = hookOf(s, 'morale'), learn = 1 + hookOf(s, 'learn'), sheltered = !!hookOf(s, 'stormRest') && !!stormAt(s.config, t)
  drivers(s, 'fatigue', [
    { label: '한 달 회복', value: -F.recover }, { label: '일감 압박', value: F.pressure * Math.max(stress, lateNow ? 1 : 0) },
    { label: '집중 근무', value: mode === 'crunch' ? F.crunch : 0 }, { label: '쉬는 달', value: mode === 'rest' ? -F.rest : 0 },
  ])
  for (const p of [s.founder, ...s.staff]) {
    const sum = ROLES.reduce((a, r) => a + p.alloc[r], 0)
    let d = -F.recover + F.pressure * Math.max(stress, lateNow ? 1 : 0) + (sum >= 100 ? 1.5 : sum <= 80 ? -3 : 0)
    if (mode === 'crunch') d += F.crunch
    if (mode === 'rest') d -= F.rest
    if (p.away > 0) d -= 20
    if (p.founder && s.policies.founderPay === 0) d += 4
    d += ease
    if (sheltered) d = Math.min(0, d)
    p.fatigue = clamp(p.fatigue + d, 0, 100)
    const target = 71 + mood + b.moraleAdd - 0.24 * p.fatigue + (s.clarity - 50) * 0.13 + s.reputation / 22 + (unpaid ? -42 : 0) + (s.phase === 'crisis' ? -8 : 0) + (p.founder ? 5 - (s.policies.founderPay === 0 ? 22 : s.policies.founderPay < 250 ? 6 : 0) : 0) + (p.equityBp ? 3 : 0)
    p.morale = clamp(p.morale + (target - p.morale) * 0.28 - (lonely ? 2 : 0), 0, 100)
    // 학습: 실제로 맡은 일의 대표 역량이 조금씩 오른다
    if (p.away === 0 && p.grown < 26) {
      const main = (Object.keys(p.alloc) as Role[]).sort((x, y) => p.alloc[y] - p.alloc[x])[0]
      const pool: Record<Role, Skill[]> = { build: ['ENG', 'AI', 'QA'], sell: ['SALES', 'DOMAIN', 'PM'], deliver: ['PM', 'DOC', 'QA'], secure: ['SEC', 'QA', 'OPS'], care: ['UX', 'DOMAIN', 'DOC'], finance: ['FIN', 'PM', 'DOC'] }
      const k = pool[main].slice().sort((x, y) => (95 - p.skills[y]) * p.baseSkills[y] - (95 - p.skills[x]) * p.baseSkills[x])[0]
      const g = Math.min(2, 0.62 * (p.skills.LEARN / 75) * (1 - p.skills[k] / 150) * b.learnMult * learn * (p.rampType === 'adaptive' ? 1.45 : 1) * (mode === 'crunch' ? 0.6 : 1))
      const before = p.skills[k]
      p.skills[k] = Math.min(95, p.skills[k] + g)
      p.grown += p.skills[k] - before
    }
    if (p.style === 'S4' && p.tenure >= 5) { s.product.modules = clamp(s.product.modules + 0.22, 0, 100); s.product.debt = clamp(s.product.debt - 0.14, 0, 100) }
    p.setup = Math.max(0, p.setup - 1.6)
    if (p.post?.left) p.post = { ...p.post, left: p.post.left - 1 }
    p.tenure++
    if (p.away > 0) p.away--
    if (p.tenure >= 3) p.evidence = 3
  }
  // 이탈: 경고가 한 달 이상 앞선 경우에만, 부담과 의욕으로만 결정
  const late = unpaid || s.months.slice(-2).some(x => x.payable > 0)
  if (hookOf(s, 'stay')) return // 사직서 세단기
  for (const p of s.staff.slice()) {
    const { tired, low, risk } = quitRisk(p)
    const why = tired >= low ? 'fatigue' : late ? 'unpaid' : 'morale' // 기록에만 쓰는 이유
    if (p.warned === t - 1 && p.warned > 0 && risk > QUIT_LINE && (s.config.late || u(seed, 'leave', p.id, t) < risk)) {
      const cost = settleOf(p)
      if (cost > 0) book.pay({ id: `settle:${p.id}:${t}`, category: 'settlement', label: `${p.alias} 퇴직 정산`, amount: cost }, 29)
      removePerson(s, p, t, why)
      log(s, t, 'quit', 'bad', { who: p.alias, why, cost, fatigue: Math.round(p.fatigue), morale: Math.round(p.morale), risk: Math.round(risk * 100) }, { cash: -cost })
    } else if (risk >= 0.05) {
      if (p.warned !== t - 1) log(s, t, 'quitWarn', 'warn', { who: p.alias, why, fatigue: Math.round(p.fatigue), morale: Math.round(p.morale) })
      p.warned = t
    }
  }
}
const bottleneckHit = (s: GameState, id: string) => s.activeBottlenecks.includes(id)

function judgeCrisis(s: GameState, prev: GameState, t: number) {
  if (s.payables.length === 0) {
    if (prev.phase === 'crisis') { addHeat(s, STORM.heat.crisisOver); log(s, t, s.flags.stand === t ? 'standWon' : 'crisisOver', 'good', {}) }
    s.phase = 'running'
    s.crisisSince = 0
    return
  }
  const owed = payableOf(s)
  const old = s.payables.some(p => p.since < t)
  if (prev.phase !== 'crisis') {
    s.phase = 'crisis'
    s.crisisSince = t
    log(s, t, 'crisis', 'bad', { owed, cash: available(s) })
    return
  }
  // 지난달 의무를 이번 달에도 못 갚으면 지급불능.
  // 지난달 것은 갚았지만 이번 달 것이 다시 밀리는 상태는, 밀린 금액이 줄고 있을 때만 최대 넉 달까지 버틸 수 있다.
  // 마지막 승부에서 이긴 달에는 문을 닫지 않는다. 이번 달에 또 모자라면 위기를 처음부터 다시 센다. 진 달에는 하나라도 못 갚으면 끝이다.
  const last = s.flags.stand === t && s.flags.saved !== t
  if (s.flags.saved === t) s.crisisSince = t
  const span = t - s.crisisSince
  const shrinking = owed <= payableOf(prev) * 0.9
  if ((old && s.flags.saved !== t) || last || span >= 4 || (span >= 2 && !shrinking)) {
    // 한 판에 한 번, 문을 닫기 직전에 마지막 승부가 남는다
    if (standsLeft(s) > 0 && t < lastOf(s.config)) {
      s.flags.stand = t + 1
      s.flags.stood = (s.flags.stood ?? 0) + 1
      s.phase = 'crisis'
      log(s, t, 'standCall', 'bad', { owed })
      return
    }
    s.flags.insolvent = t
    log(s, t, 'insolvent', 'bad', { owed, since: s.crisisSince })
  } else {
    s.phase = 'crisis'
    log(s, t, 'crisisStill', 'bad', { owed })
  }
}

/** 회사 정리. 받을 돈은 85%에 넘기고 팀 정산, 빚, 세금, 먼저 받은 돈을 그달 통장에서 모두 치른다. 끝에 남는 돈은 화면이 알려 준 값과 같다. */
function closeDown(s: GameState, w: ReturnType<typeof windDownEstimate>, book: Book) {
  s.schedule = []
  if (w.receivable > 0) book.receive('wind:ar', 'factoring', '남은 받을 돈 정리', w.receivable, 30)
  const back = s.restricted, owed = s.payables
  s.restricted = 0
  s.payables = []
  if (back > 0) book.pay({ id: 'wind:grant', category: 'refund', label: '쓰지 않은 지원금 반납', amount: back }, 30)
  for (const p of owed) book.pay({ id: `wind:${p.id}`, category: p.category, label: `밀린 ${p.label}`, amount: p.amount }, 30)
  for (const p of s.staff) book.pay({ id: `wind:${p.id}`, category: 'settlement', label: `${p.alias} 정산·전환 지원`, amount: severanceOf(p) }, 30)
  for (const c of s.contracts) if (c.received > 0 && (c.stage === 'signed' || c.stage === 'review')) { book.pay({ id: `wind:${c.id}`, category: 'refund', label: `${c.client} 선금 환불`, amount: c.received, ref: c.id }, 30); c.received = 0; c.stage = 'canceled'; s.closed.push(c) }
  s.contracts = s.contracts.filter(c => c.stage !== 'canceled')
  if (s.taxAccrued > 0) book.pay({ id: 'wind:tax', category: 'tax', label: '세금 준비 납부(가상)', amount: s.taxAccrued }, 30)
  s.taxAccrued = 0
  for (const l of s.loans) if (l.balance > 0) { book.pay({ id: `wind:${l.id}`, category: 'principal', label: `${l.label} 남은 원금`, amount: l.balance }, 30); l.balance = 0 }
}

function summarize(s: GameState, t: number, opening: number, revenue: number, recurringCost: number, m: ReturnType<typeof teamMetrics>, book: Book) {
  void book
  let inflow = 0, outflow = 0, opIn = 0, opOut = 0, fin = 0, direct = recurringCost
  for (let i = s.ledger.length - 1; i >= 0 && s.ledger[i].month === t; i--) {
    const r = s.ledger[i]
    inflow += r.in
    outflow += r.out
    if (FINANCING.includes(r.category)) fin += r.in - r.out
    else { opIn += r.in; opOut += r.out }
    if (r.category === 'direct') direct += r.out
  }
  const v = valuation(s)
  const half = (s.flags.halfProfit ?? 0) + revenue - opOut
  s.flags.halfProfit = half
  if (!s.config.fixture) s.taxAccrued = Math.max(0, Math.round(half * COEF.cost.taxRate))
  const sum: MonthSummary = {
    month: t, opening, inflow, outflow, closing: s.cash, restricted: s.restricted, available: available(s), opIn, opOut, opNet: opIn - opOut, finNet: fin,
    revenue, directCost: direct, grossMargin: revenue > 0 ? (revenue - direct) / revenue : null,
    receivable: receivableOf(s), deferred: deferredOf(s), payable: payableOf(s), debt: debtOf(s), mrr: mrrOf(s), paid: s.saas.paid,
    headcount: s.staff.length + 1, backlog: backlogOf(s), evidence: s.evidence, fit: s.fit, reputation: s.reputation, reliability: s.product.reliability, secure: s.product.secure,
    evLow: v.na ? null : v.evLow, evHigh: v.na ? null : v.evHigh, coverage: { ...m.coverage }, demand: s.market.demand, competition: s.market.competition,
  }
  s.months.push(sum)
  if (s.cash < s.minCash) { s.minCash = s.cash; s.minCashMonth = t }
}

export { eventOf, forecast, roleSkill, effortOf }
