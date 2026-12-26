import { SIDE_TITLES, clientName, workTitle } from '../content/clients'
import { COEF, contextOf, sectorOf } from './data'
import { forecast, type Book } from './economy'
import { drivers, log } from './log'
import { marketSeedOf, modAdd, modMul, pricePressure } from './market'
import { STORM, hookOf } from './relic'
import { between, clamp, lerp, pick, powq, roundTo, stochasticRound, u } from './rng'
import type { Odds } from './odds'
import { calm, flowOf, levelOf } from './storm'
import type { TeamBonus } from './synergy'
import { idleOf, inWork, isMain, type TeamMetrics } from './team'
import type { Contract, GameState, OfferDecision, SectorId, SideKind, Skill } from './types'
import { isOld } from './version'

const SLOTS = 6

export const reuseRatio = (s: GameState, b: Pick<TeamBonus, 'reuseAdd'>) => {
  const doc = clamp(s.docs / 50, 0.35, 1)
  const sec = s.product.secure >= 30 ? 1 : 0.7
  return clamp((s.product.modules / 100) * 0.42 * doc * sec + b.reuseAdd, 0, COEF.reuseMax)
}

function blank(id: string, t: number): Contract {
  return {
    id, kind: 'main', client: '', title: '', stage: 'lead', created: t, cycle: 2, amount: 0, listAmount: 0, needEvidence: 0, needQa: 0, needSecure: 0,
    advancePct: 0, payLag: 1, delayTrait: 0.1, buildNeed: 0, buildDone: 0, deliverNeed: 0, deliverDone: 0, directRate: 0, directPaid: 0,
    signed: 0, due: 0, delivered: 0, accepted: 0, rework: 0, received: 0, winRoll: 1, winP: 0, tries: 0, maintain: 0, negotiated: false,
  }
}

/** 시드·월·슬롯만으로 정해지는 고객 속성. 팀이 달라져도 같은 자리에는 같은 고객이 온다. */
export function makeLead(s: GameState, t: number, slot: string, opts: { boost?: number; parent?: Contract } = {}): Contract {
  const seed = marketSeedOf(s.config)
  const sec = sectorOf(s.sector), ctx = contextOf(s.context)
  const r = (k: string) => u(seed, 'client', t, slot, k)
  const c = blank(`C${t}-${slot}`, t)
  const level = (s.product.released ? 1 + Math.min(0.18, 0.045 * (s.product.version - 1)) : 0.95) * (0.96 + 0.17 * (s.reputation / 100)) * ctx.price * modMul(s, 'price', t)
  const raw = opts.parent ? opts.parent.listAmount * lerp(0.85, 1.35, r('amount')) : lerp(sec.amount[0], sec.amount[1], powq(r('amount'), 1.25)) * level
  c.kind = opts.parent ? 'repeat' : 'main'
  c.client = opts.parent?.client ?? clientName(seed, s.sector, t, slot)
  c.title = workTitle(seed, s.context, t, slot)
  // 일의 크기는 원래 금액으로, 받는 돈은 경쟁이 깎아 놓은 금액으로 정한다
  const size = Math.max(150, roundTo(raw, 50))
  c.listAmount = c.amount = Math.max(150, roundTo(raw * (1 - (opts.parent ? 0.6 : 1) * pricePressure(s)), 50))
  // 출시 전에는 작은 유상 검증이라 결정이 조금 빠르다
  c.cycle = Math.max(1, Math.round((between(sec.cycle[0], sec.cycle[1], r('cycle')) + ctx.cycleAdd) * (s.product.released ? 1 : 0.68)) - (opts.parent ? 2 : 0))
  const small = size / (sec.amount[1] * ctx.price)
  c.needEvidence = Math.round(sec.releaseEvidence * (0.35 + 0.75 * r('evi')) * (0.7 + 0.5 * small) * (s.product.released ? 1 : 0.72))
  // 출시 전의 시범 검증은 가상 자료로 하므로 요구 기준이 조금 낮다
  const pilot = s.product.released ? 1 : 0.8
  c.needQa = Math.round((sec.acceptQa + ctx.qaAdd) * (0.86 + 0.18 * r('qa')) * (s.product.released ? 1 : 0.9))
  c.needSecure = Math.round((sec.acceptSecure + ctx.secureAdd) * (0.86 + 0.18 * r('sec')) * pilot)
  c.advancePct = Math.min(60, pick(sec.advance, r('adv')) + hookOf(s, 'advance'))
  c.payLag = Math.max(1, between(sec.payLag[0], sec.payLag[1], r('lag')) + ctx.lagAdd)
  c.delayTrait = clamp(sec.delayRisk * lerp(0.5, 1.6, r('delay')), 0.01, 0.6)
  c.directRate = lerp(sec.direct[0], sec.direct[1], r('direct'))
  const scope = lerp(0.86, 1.18, r('scope'))
  const k = powq(size / 1000, 0.94) * ctx.work * scope
  c.buildNeed = k * sec.workBuild
  c.deliverNeed = k * sec.workDeliver
  if (opts.boost) c.source = 'boost'
  c.winRoll = opts.boost ?? 0 // 임시: 확률 보너스를 담아 두고 서명 판정 때 쓴다
  return c
}

export function addLeads(s: GameState, t: number, m: TeamMetrics, b: TeamBonus): void {
  const seed = marketSeedOf(s.config)
  const sec = sectorOf(s.sector), ctx = contextOf(s.context)
  const sell = 0.46 + 0.7 * (m.coverage.sell / 100)
  const fit = 0.86 + 0.3 * (s.fit / 100)
  const rep = 1 + s.reputation / 260
  const ad = 1 + 0.22 * powq(s.policies.ad / 100, 0.6)
  const rel = s.product.released ? 1.12 : 1
  const bott = s.activeBottlenecks.includes('B01') ? 0.9 : 1
  const comp = clamp(1.17 - (s.market.competition - s.diff * 0.35) / 190, 0.62, 1.2)
  const lam = sec.leadBase * ctx.demand * s.market.demand * sell * fit * rep * ad * rel * b.leadMult * bott * comp * modMul(s, 'lead', t) * (s.policies.focus === 'sales' ? 1.2 : 1) * flowOf(s)
  drivers(s, 'lead', [
    { label: '시장 기본 문의', value: sec.leadBase * ctx.demand },
    { label: `시장 수요 ${Math.round(s.market.demand * 100)}%`, value: sec.leadBase * ctx.demand * (s.market.demand - 1) },
    { label: `영업 충족률 ${Math.round(m.coverage.sell)}%`, value: sec.leadBase * (sell - 1) },
    { label: `시장 적합도 ${Math.floor(s.fit)}`, value: sec.leadBase * (fit - 1) },
    { label: `평판 ${Math.floor(s.reputation)}`, value: sec.leadBase * (rep - 1) },
  ])
  const press = COEF.press
  const raw = Math.max(0, s.market.competition - press.from), cut = pricePressure(s)
  drivers(s, 'price', [
    { label: `경쟁 ${Math.floor(s.market.competition)}`, value: -100 * Math.min(press.max, raw * press.k), unit: '%' },
    { label: `차별화 ${Math.floor(s.diff)}`, value: 100 * (Math.min(press.max, raw * press.k) - cut), unit: '%' },
    { label: s.product.released ? `출시한 제품 ${s.product.version}판` : '아직 출시 전', value: s.product.released ? 100 * Math.min(0.18, 0.045 * (s.product.version - 1)) : -5, unit: '%' },
    { label: `평판 ${Math.floor(s.reputation)}`, value: 100 * (0.17 * (s.reputation / 100) - 0.04), unit: '%' },
    { label: '사건·전환 효과', value: 100 * (modMul(s, 'price', t) - 1), unit: '%' },
  ])
  for (let i = 0; i < SLOTS; i++) {
    const p = clamp(lam / SLOTS, 0, 0.92)
    if (u(seed, 'client', t, i, 'arrive') < p) s.contracts.push(makeLead(s, t, String(i)))
  }
  // 사건으로 얻은 추가 문의
  const extra = s.flags.bonusLeads ?? 0
  const boost = (s.flags.bonusBoost ?? 0) / 100
  for (let i = 0; i < extra; i++) {
    const c = makeLead(s, t, `x${i}`, { boost })
    if (s.flags.warm) { c.cycle = Math.min(c.cycle, 1 + (i % 2)); c.needEvidence = Math.min(c.needEvidence, 9) } // 이미 이야기하던 고객
    s.contracts.push(c)
  }
  s.flags.warm = 0
  s.flags.bonusLeads = 0
  s.flags.bonusBoost = 0
  // 기존 고객의 다음 계약
  for (const c of s.closed) {
    if (c.stage !== 'closed' && c.stage !== 'accepted') continue
    if (!isMain(c) || c.accepted === 0) continue
    const age = t - c.accepted
    if (age < 3 || age > 10 || (s.flags['rep_' + c.id] ?? 0) > 0) continue
    const p = (sec.repeatProb / 8) * (0.5 + 0.7 * (s.reputation / 60)) * (0.6 + 0.6 * (m.coverage.care / 100)) * s.market.demand
    if (u(seed, 'client', t, c.id, 'repeat') < p) {
      s.flags['rep_' + c.id] = 1
      s.contracts.push(makeLead(s, t, `r${c.id}`, { boost: 0.18, parent: c }))
      s.repeatWins += 0
      log(s, t, 'repeatLead', 'good', { client: c.client })
    }
  }
}

/** 서명 확률. 문서 6장의 공식 + 난이도·사건·조합 보정 */
export function signChance(s: GameState, c: Contract, m: TeamMetrics, b: TeamBonus, t: number): number {
  const k = COEF.sign
  const premium = Math.max(0, modMul(s, 'price', t) - 1) * 4
  let p = k.base + (k.sell * m.coverage.sell) / 100 + (k.fit * s.fit) / 100 + (k.rep * s.reputation) / 100 + (k.domain * m.domainAvg) / 100
    - (k.comp * clamp(s.market.competition - s.diff * 0.4, 0, 100)) / 100 - k.premium * premium
  p += levelOf(s.config).win + b.winAdd + (c.needSecure >= 40 ? b.winSecureAdd : 0) + modAdd(s, 'win', t)
  if (s.policies.focus === 'sales') p += 0.03
  if (c.source === 'boost' || c.kind === 'repeat') p += c.winRoll
  if (s.product.secure < c.needSecure - 25) p -= 0.08
  return clamp(p, k.min, k.max)
}

export function advanceDeals(s: GameState, t: number, m: TeamMetrics, b: TeamBonus): void {
  const seed = marketSeedOf(s.config)
  const keep: Contract[] = []
  for (const c of s.contracts) {
    if (c.stage === 'lead' && c.created < t) {
      const okE = s.evidence >= c.needEvidence, okC = s.clarity > 28
      if (okE && okC) c.stage = 'proposal'
      else if (t - c.created >= 4) {
        c.stage = 'lost'
        log(s, t, 'leadLost', 'warn', { client: c.client, why: okE ? 'clarity' : 'evidence', have: Math.floor(s.evidence), need: c.needEvidence, clarity: Math.floor(s.clarity) })
      }
    }
    if (c.stage === 'proposal' && t >= c.created + c.cycle) {
      const p = signChance(s, c, m, b, t) * (c.tries > 0 ? 0.45 : 1) // 두 번째 제안은 훨씬 어렵다
      c.winP = p
      const r = u(seed, 'sign', c.id, c.tries)
      if (r < p) {
        c.stage = 'offer'
        c.tries = 0
        c.signed = 0
        c.delivered = 0
        c.winRoll = 0
        log(s, t, 'offer', 'good', { client: c.client, amount: c.amount, title: c.title }, { ref: c.id })
      } else {
        c.tries++
        if (c.tries >= 2) {
          c.stage = 'lost'
          log(s, t, 'dealLost', 'info', { client: c.client, p: Math.round(p * 100) }, { ref: c.id })
        }
      }
    } else if (c.stage === 'offer') {
      c.tries++
      if (c.tries >= 2) {
        c.stage = 'lost'
        log(s, t, 'offerExpired', 'warn', { client: c.client })
      }
    }
    if (c.stage === 'lost' || c.stage === 'canceled') s.closed.push(c)
    else keep.push(c)
  }
  s.contracts = keep
}

export function applyReuse(c: Contract, s: GameState, b: TeamBonus) {
  const reuse = reuseRatio(s, b)
  c.buildNeed = Math.max(0.2, c.buildNeed * (1 - reuse) * b.buildNeedMult)
  c.deliverNeed = Math.max(0.2, c.deliverNeed * (1 - reuse * 0.35))
}

export function planDue(c: Contract, t: number): number {
  return t + Math.max(1, Math.ceil((c.buildNeed + c.deliverNeed) / 3.1)) + (c.amount >= 3000 ? 1 : 0)
}

/** 서명 확정. 선금은 다음 달 월초 입금으로 예약된다(서명만으로 현금 증가 0). */
export function signContract(s: GameState, c: Contract, t: number, b: TeamBonus): void {
  applyReuse(c, s, b)
  c.stage = 'signed'
  c.signed = t
  c.due = planDue(c, t)
  if (c.advancePct > 0) {
    const adv = Math.round((c.amount * c.advancePct) / 100)
    if (adv > 0) s.schedule.push({ id: `${c.id}:adv`, contractId: c.id, kind: 'advance', label: `${c.client} 선금`, amount: adv, month: t + 1, timing: 'start', delays: 0 })
  }
  log(s, t, 'signed', 'good', { client: c.client, amount: c.amount, adv: c.advancePct, due: c.due }, { ref: c.id })
}

export function advanceChance(s: GameState, m: TeamMetrics, b: TeamBonus): number {
  return clamp(0.22 + 0.22 * (m.coverage.sell / 100) + 0.16 * (m.coverage.finance / 100) + 0.12 * (s.reputation / 60) + b.advanceP, 0.1, 0.9)
}

/** 값을 k번째로 더 불렀을 때까지 고객이 자리를 떴을 확률. 평판이 좋을수록 오래 앉아 있다. */
export const haggleOdds = (s: GameState, k: number) => (k < 1 ? 0 : clamp(STORM.haggle.leave[Math.min(k, STORM.haggle.leave.length) - 1] * (1 - (STORM.haggle.rep * s.reputation) / 100) * (1 - Math.min(0.9, hookOf(s, 'haggle'))), 0, 0.95))
/** 지금까지 앉아 있던 고객이 한 번 더 부르면 떠날 확률 */
export const haggleNext = (s: GameState, k: number) => { const a = haggleOdds(s, k - 1), b = haggleOdds(s, k); return a >= 1 ? 1 : (b - a) / (1 - a) }
/** 고객마다 참는 값이 하나 정해져 있다. 시드로만 정해지므로 다시 불러도 같다. */
export const haggleGone = (s: GameState, c: Contract, k: number) => u(s.config.pathSeed ?? marketSeedOf(s.config), 'haggle', c.id) < haggleOdds(s, k)
export const haggleUp = (k: number) => STORM.haggle.up[Math.min(k, STORM.haggle.up.length) - 1] ?? 0
export const HAGGLE_MAX = STORM.haggle.up.length

/** 선금을 더 달라고 했을 때 고객이 자리를 뜰 확률. 받아들이지 않은 고객 가운데 일부가 떠난다. */
export const walkChance = (s: GameState, m: TeamMetrics, b: TeamBonus) => (1 - advanceChance(s, m, b)) * walkOff(b)
const walkOff = (b: TeamBonus) => (b.advanceP > 0 ? 0.05 : 0.11)

export function decideOffer(s: GameState, c: Contract, d: OfferDecision, t: number, m: TeamMetrics, b: TeamBonus, at?: Odds): void {
  const seed = marketSeedOf(s.config)
  if (d === 'decline') {
    c.stage = 'lost'
    log(s, t, 'declined', 'info', { client: c.client, amount: c.amount }, { ref: c.id })
    return
  }
  if (d === 'advance') {
    const p = at ? advanceChance(at.s, at.m, at.b) : advanceChance(s, m, b)
    c.negotiated = true
    if (u(seed, 'negotiate', c.id) < p) {
      c.advancePct = Math.min(60, c.advancePct + 30)
      c.amount = roundTo(c.amount * 0.97, 10)
      log(s, t, 'advanceWon', 'good', { client: c.client, pct: c.advancePct, p: Math.round(p * 100) }, { ref: c.id })
    } else if (u(seed, 'walkaway', c.id) < walkOff(b)) {
      // 조건 협상에는 작은 위험이 있다
      c.stage = 'lost'
      log(s, t, 'advanceLost', 'bad', { client: c.client, amount: c.amount }, { ref: c.id })
      return
    } else log(s, t, 'advanceNo', 'info', { client: c.client, p: Math.round(p * 100) }, { ref: c.id })
  }
  if (d === 'descope') {
    c.amount = roundTo(c.amount * 0.82, 10)
    c.buildNeed *= 0.68
    c.deliverNeed *= 0.74
    s.clarity = clamp(s.clarity + 2, 0, 100)
  }
  signContract(s, c, t, b)
}

/** 이번 달 납품 여력 대비 남은 일감 (자동 서명 정책과 화면 경고에 사용) */
export function capacityLoad(s: GameState, m: TeamMetrics): { months: number; build: number; deliver: number } {
  const work = s.contracts.filter(c => c.stage === 'signed' || c.stage === 'review')
  const left = work.reduce((a, c) => ({ b: a.b + Math.max(0, c.buildNeed - c.buildDone), d: a.d + Math.max(0, c.deliverNeed - c.deliverDone) }), { b: 0, d: 0 })
  const share = s.policies.priority === 'product' ? 0.35 : s.policies.priority === 'balanced' ? 0.6 : 0.88
  const bp = Math.max(0.15, m.power.build * share * 0.8), dp = Math.max(0.15, m.power.deliver)
  return { build: left.b / bp, deliver: left.d / dp, months: Math.max(left.b / bp, left.d / dp) }
}

export function addSideLeads(s: GameState, t: number, m: TeamMetrics): void {
  const kind = s.policies.side
  if (kind === 'none') return
  const seed = marketSeedOf(s.config)
  const def = COEF.side[kind]
  let cap = 0
  for (const k in def.weights) cap += (def.weights as Record<string, number>)[k] * m.best(k as Skill)
  const reach = 0.45 + 0.55 * (m.coverage.sell / 100)
  const p = clamp(def.lead * (0.25 + 0.95 * (cap / 100)) * reach * s.market.demand, 0, 0.85)
  const open = s.contracts.filter(c => c.kind === 'side').length
  if (open >= 2) return
  if (u(seed, 'side', t, kind) >= p) return
  const c = blank(`S${t}`, t)
  c.kind = 'side'
  c.sideKind = kind
  c.client = clientName(seed, s.sector === 'consumer' ? 'b2b' : s.sector, 'side', t)
  c.title = pick(SIDE_TITLES[kind], u(seed, 'side', t, 'title'))
  c.amount = c.listAmount = roundTo(lerp(def.amount[0], def.amount[1], u(seed, 'side', t, 'amount')) * (0.88 + 0.3 * (s.reputation / 100)), 10)
  const w = def.work * lerp(0.85, 1.15, u(seed, 'side', t, 'work')) * powq(c.amount / ((def.amount[0] + def.amount[1]) / 2), 0.5)
  c.deliverNeed = w
  c.buildNeed = kind === 'consulting' ? w * 0.2 : 0
  c.directRate = 0.07
  c.payLag = 1
  c.delayTrait = 0.07
  c.needQa = 20
  c.stage = 'signed'
  c.signed = t
  c.due = t + (w > 3 ? 2 : 1)
  s.contracts.push(c)
  log(s, t, 'sideSigned', 'info', { client: c.client, amount: c.amount, title: c.title }, { ref: c.id })
}

/** 사건에서 생긴 단기 일감 */
export function addJob(s: GameState, t: number, j: { title: string; /** 이름이 정해진 고객 */ client?: string; amount: number; build: number; deliver: number; direct: number; lag: number; advance: number; evidence?: number }, key: string): void {
  const seed = marketSeedOf(s.config)
  const c = blank(`J${t}-${key}`, t)
  c.kind = 'special'
  c.client = j.client ?? clientName(seed, s.sector === 'consumer' ? 'b2b' : s.sector, 'job', t, key)
  c.title = j.title
  c.amount = c.listAmount = j.amount
  c.buildNeed = j.build
  c.deliverNeed = j.deliver
  c.directRate = j.direct
  c.payLag = j.lag
  c.advancePct = j.advance
  c.delayTrait = 0.08
  c.needQa = 20
  c.needEvidence = j.evidence ?? 0
  c.stage = 'signed'
  c.signed = t
  c.due = t + Math.max(1, Math.ceil((j.build + j.deliver) / 3))
  s.contracts.push(c)
  if (c.advancePct > 0) s.schedule.push({ id: `${c.id}:adv`, contractId: c.id, kind: 'advance', label: `${c.client} 선금`, amount: Math.round((c.amount * c.advancePct) / 100), month: t + 1, timing: 'start', delays: 0 })
  log(s, t, 'signed', 'good', { client: c.client, title: c.title, amount: c.amount, adv: c.advancePct, due: c.due }, { ref: c.id })
}

/** 계약 작업 진척 + 진척에 따른 직접비 지급 */
export function workContracts(s: GameState, t: number, buildPts: number, deliverPts: number, b: TeamBonus, book: Pick<Book, 'pay'>): { buildLeft: number; deliverLeft: number } {
  const list = s.contracts.filter(c => c.stage === 'signed').sort((x, y) => x.due - y.due || (x.id < y.id ? -1 : 1))
  const upfront = UPFRONT[s.sector]
  for (const c of list) {
    const before = c.buildNeed + c.deliverNeed
    const x = Math.min(buildPts, Math.max(0, c.buildNeed - c.buildDone))
    c.buildDone += x
    buildPts -= x
    // 납품 작업은 개발 진척보다 너무 앞서 나갈 수 없다
    const gate = c.buildNeed > 0 ? Math.min(1, 0.35 + (0.65 * c.buildDone) / c.buildNeed) : 1
    const y = Math.min(deliverPts, Math.max(0, c.deliverNeed * gate - c.deliverDone))
    c.deliverDone += y
    deliverPts -= y
    const ratio = before > 0 ? (c.buildDone + c.deliverDone) / before : 1
    const total = Math.round(c.amount * c.directRate * b.directMult * modMul(s, 'direct', t))
    const target = Math.round(total * Math.min(1, (isMain(c) ? upfront : 0) + (1 - (isMain(c) ? upfront : 0)) * ratio))
    const pay = Math.max(0, target - c.directPaid)
    if (pay > 0) {
      c.directPaid += pay
      book.pay({ id: `${c.id}:direct:${t}`, category: 'direct', label: `${c.client} 납품 직접비`, amount: pay, ref: c.id }, 20)
    }
    if (c.buildDone >= c.buildNeed - 1e-6 && c.deliverDone >= c.deliverNeed - 1e-6) {
      c.stage = 'review'
      c.delivered = t
      log(s, t, 'delivered', 'info', { client: c.client }, { ref: c.id })
    }
  }
  return { buildLeft: buildPts, deliverLeft: deliverPts }
}

export function acceptChance(s: GameState, c: Contract, m: TeamMetrics, b: TeamBonus, t: number) {
  const needQa = c.needQa + modAdd(s, 'acceptQa', t)
  const needSec = c.needSecure + b.secureNeedAdd + modAdd(s, 'acceptSecure', t)
  const qaGap = Math.max(0, needQa - m.qaCov), secGap = Math.max(0, needSec - s.product.secure), relGap = Math.max(0, 48 - s.product.reliability)
  const side = !isMain(c)
  const p = side ? 0.97 : clamp(0.93 - qaGap * 0.0105 - secGap * 0.017 - relGap * 0.005 + b.acceptAdd - Math.max(0, 45 - s.clarity) * 0.004, 0.05, 0.98)
  return { p, qaGap, secGap, relGap, needQa, needSec, blocked: !side && s.sector === 'gov' && secGap > 6 }
}

export function reviewContracts(s: GameState, t: number, m: TeamMetrics, b: TeamBonus, book: Pick<Book, 'pay'>): number {
  const seed = marketSeedOf(s.config)
  const sec = sectorOf(s.sector)
  let revenue = 0
  const lag = s.sector === 'gov' || s.sector === 'mfg' ? 1 : 0
  const keep: Contract[] = []
  for (const c of s.contracts) {
    // 납기 지연
    if (c.stage === 'signed' && t > c.due) {
      if (!c.late) s.lateCount++
      c.late = true
      if (isMain(c)) {
        s.reputation = clamp(s.reputation - 1.6, 0, 100)
        c.amount = Math.max(Math.round(c.listAmount * 0.8), c.amount - Math.round(c.listAmount * 0.02))
        log(s, t, 'late', 'bad', { client: c.client, over: t - c.due }, { ref: c.id })
        if (t - c.due >= BREAK.after && (s.config.late || u(seed, 'cancel', c.id, t) < BREAK.p)) {
          cancelContract(s, c, t, book)
          s.closed.push(c)
          continue
        }
      }
    }
    if (c.stage === 'review' && t >= c.delivered + (isMain(c) ? lag : 0)) {
      const a = acceptChance(s, c, m, b, t)
      const roll = s.config.late && c.rework >= BREAK.holds - 1 ? 1 : u(seed, 'accept', c.id, c.rework)
      if (!a.blocked && roll < a.p) {
        c.stage = 'accepted'
        c.accepted = t
        revenue += c.amount
        // 약속된 선금·중도금이 아직 안 들어왔다면 이제 미수금이 된다. 그만큼 잔금에서 뺀다(이중 청구 방지).
        let left = Math.max(0, c.amount - c.received)
        for (const x of s.schedule) if (x.contractId === c.id && x.kind === 'advance') { x.kind = 'balance'; x.amount = Math.min(x.amount, left); left -= x.amount }
        s.schedule = s.schedule.filter(x => x.amount > 0)
        const rest = left
        // 지체금으로 계약금액이 먼저 받은 돈보다 작아졌다면 그만큼 돌려준다. 받은 돈이 매출보다 커지지 않는다.
        const over = c.received - c.amount
        if (over > 0) {
          book.pay({ id: `${c.id}:late`, category: 'refund', label: `${c.client} 지체금 정산`, amount: over, ref: c.id }, 24)
          c.received = c.amount
        }
        if (c.received >= c.amount) c.stage = 'closed'
        if (rest > 0) s.schedule.push({ id: `${c.id}:bal`, contractId: c.id, kind: 'balance', label: `${c.client} 잔금`, amount: rest, month: t + c.payLag, timing: 'start', delays: 0 })
        if (isMain(c)) {
          s.paidWins++
          if (c.kind === 'repeat') s.repeatWins++
          s.reputation = clamp(s.reputation + 2.6 + Math.min(4, c.amount / 1400) - c.rework * 1.5 - (c.late ? 1.5 : 0), 0, 100)
          s.evidence = clamp(s.evidence + 4 * (1 - s.evidence / 115), 0, 100)
          s.product.modules = clamp(s.product.modules + (s.docs / 100) * 4.5, 0, 100)
          const mp = sec.maintProb * (0.45 + 0.6 * (m.coverage.care / 100)) * clamp(s.product.reliability / 68, 0.4, 1.15) * (s.flags.pivotModule ? 1.25 : 1)
          if (u(seed, 'maintain', c.id) < mp) {
            const rate = lerp(sec.maintRate[0], sec.maintRate[1], u(seed, 'maintain', c.id, 'rate')) * (s.flags.pivotLicense ? 1.45 : 1) * (s.flags.pivotModule ? 1.2 : 1)
            const fee = Math.max(10, roundTo(c.amount * rate, 5))
            c.maintain = fee
            s.maintenance.push({ id: c.id, client: c.client, fee, since: t + 1 })
            log(s, t, 'maintain', 'good', { client: c.client, fee }, { ref: c.id })
          }
        } else {
          s.sideDone++
          s.evidence = clamp(s.evidence + (c.kind === 'side' && c.sideKind ? COEF.side[c.sideKind as Exclude<SideKind, 'none'>].evidence : c.needEvidence) * (1 - s.evidence / 115), 0, 100)
          s.reputation = clamp(s.reputation + 0.9, 0, 100)
          if (c.kind === 'side' && (c.sideKind === 'education' || c.sideKind === 'diagnosis')) {
            const p = (c.sideKind === 'diagnosis' ? 0.3 : 0.18) + b.sideLead + (s.flags.pivotPoc ? 0.25 : 0)
            if (u(seed, 'sideToMain', c.id) < p) {
              s.flags.bonusLeads = (s.flags.bonusLeads ?? 0) + 1
              s.flags.bonusBoost = Math.max(s.flags.bonusBoost ?? 0, 8)
              log(s, t, 'sideToMain', 'good', { client: c.client })
            }
          }
        }
        log(s, t, 'accepted', 'good', { client: c.client, amount: c.amount, rest, pay: t + c.payLag }, { ref: c.id })
        s.closed.push(c)
        continue
      }
      // 보류·재작업
      c.rework++
      c.stage = 'signed'
      c.buildDone = Math.max(0, c.buildDone - c.buildNeed * 0.16)
      c.deliverDone = Math.max(0, c.deliverDone - c.deliverNeed * 0.3)
      c.due = Math.max(c.due, t + 1)
      s.reputation = clamp(s.reputation - 1.5, 0, 100)
      const why = a.blocked || a.secGap >= Math.max(a.qaGap * 0.6, 1) ? 'secure' : a.qaGap > 0 ? 'qa' : a.relGap > 0 ? 'reliability' : 'detail'
      log(s, t, 'rework', 'bad', { client: c.client, why, qa: Math.floor(m.qaCov), needQa: Math.round(a.needQa), sec: Math.floor(s.product.secure), needSec: Math.round(a.needSec), n: c.rework }, { ref: c.id })
      if (c.rework >= BREAK.holds) {
        cancelContract(s, c, t, book)
        s.closed.push(c)
        continue
      }
    }
    keep.push(c)
  }
  s.contracts = keep
  return revenue
}

/** 서명한 달에 먼저 나가는 직접비의 몫 */
export const UPFRONT: Record<SectorId, number> = { consumer: 0.1, b2b: 0.12, gov: 0.28, mfg: 0.5, research: 0.34 }
/** 대신 서명해도 되는 돈. 정해진 입금이 한 달씩 늦어도 석 달 동안 남는 가장 적은 잔액이다. 지급이 밀려 있으면 없다. */
export const signRoom = (s: GameState) => (s.payables.length ? -1 : forecast(s, 3).minSafe.safe)
/** 계약 하나가 석 달 안에 먼저 가져가는 돈 */
export const signNeed = (s: GameState, c: Contract) => { const direct = c.amount * c.directRate; return Math.round(Math.max(direct * (isMain(c) ? UPFRONT[s.sector] : 0), direct - (c.amount * c.advancePct) / 100)) }
/** 납기를 넉 달 넘긴 계약은 달마다 이 확률로 깨지고, 받은 돈을 모두 돌려준다. */
export const BREAK = { after: 4, p: 0.35, /** 검수가 이만큼 보류되면 깨진다 */ holds: 4 }
export interface Shaky { c: Contract; why: 'break' | 'breakSoon' | 'breakHold'; /** 이번 달에 깨질 수 있는가 */ now: boolean; refund: number }
/** 이번 달이나 다음 달에 깨질 수 있는 계약과 그 까닭 */
export function shaky(s: GameState, t = s.turn + 1): Shaky[] {
  const out: Shaky[] = []
  for (const c of s.contracts) {
    if (inWork(c) && c.rework >= BREAK.holds - 1) out.push({ c, why: 'breakHold', now: true, refund: c.received })
    else if (c.stage === 'signed' && isMain(c) && t - c.due >= BREAK.after - 1) out.push({ c, why: t - c.due >= BREAK.after ? 'break' : 'breakSoon', now: t - c.due >= BREAK.after, refund: c.received })
  }
  return out
}

/** 계약 취소. 인식하지 않은 선금은 한 번만 환불한다. */
export function cancelContract(s: GameState, c: Contract, t: number, book: Pick<Book, 'pay'>): void {
  if (c.stage === 'canceled') return
  c.stage = 'canceled'
  s.schedule = s.schedule.filter(x => !(x.contractId === c.id && x.kind === 'advance'))
  const refund = c.received
  c.received = 0
  if (refund > 0) book.pay({ id: `${c.id}:refund`, category: 'refund', label: `${c.client} 선금 환불`, amount: refund, ref: c.id }, 24)
  s.reputation = clamp(s.reputation - 5, 0, 100)
  log(s, t, 'canceled', 'bad', { client: c.client, amount: c.amount, refund }, { ref: c.id, cash: -refund })
}

/** 유지관리 고객 한 곳이 이번 달 떠날 확률. 돌볼 사람이 모자라면(고객 역할 충족률이 기준 아래면) 빠르게 오른다. */
export function upkeepChurn(s: GameState, m: TeamMetrics, t: number): number {
  const k = COEF.upkeep
  return clamp(k.base + s.product.defect * k.defect + modAdd(s, 'churn', t) * k.mod + (Math.max(0, k.careLine - m.coverage.care) / 100) * k.gap + idleOf(m) * COEF.idle.upkeep - (s.fit / 100) * k.fit, k.min, k.max)
}

/** 유지관리·라이선스 반복매출: 이번 달 청구 → 다음 달 월초 입금 */
export function billMaintenance(s: GameState, t: number, m: TeamMetrics): { revenue: number; cost: number } {
  const seed = marketSeedOf(s.config)
  let revenue = 0
  const keep: GameState['maintenance'] = []
  const churn = upkeepChurn(s, m, t)
  for (const x of s.maintenance) {
    if (t < x.since) { keep.push(x); continue }
    if (t > x.since + 5 && u(seed, 'churn', x.id, t) < churn) {
      log(s, t, 'maintainEnd', 'warn', { client: x.client, fee: x.fee, care: Math.round(m.coverage.care) })
      continue
    }
    revenue += x.fee
    keep.push(x)
  }
  s.maintenance = keep
  if (revenue > 0) s.schedule.push({ id: `MNT-${t}`, contractId: '', kind: 'balance', label: '유지관리·라이선스', amount: revenue, month: t + 1, timing: 'start', delays: 0 })
  return { revenue, cost: Math.round(revenue * 0.12) }
}

/** SaaS 한 달: 유입 → 체험 → 유료 → 이탈 → 청구. 가입자 수 × 요금이 곧바로 현금이 되지 않는다. */
export function runSaas(s: GameState, t: number, m: TeamMetrics, b: TeamBonus): { revenue: number; cost: number } {
  const sec = sectorOf(s.sector)
  if (!sec.saas || !s.product.released) return { revenue: 0, cost: 0 }
  const seed = marketSeedOf(s.config)
  const ctx = contextOf(s.context), z = s.saas
  const noise = (k: string) => 0.86 + 0.28 * u(seed, 'saas', t, k)
  // 만들고 지키고 돌볼 사람이 없으면 있던 고객은 더 떠나고 새 고객은 덜 남는다
  const idle = idleOf(m), old = isOld(s.config), idleChurn = idle * (old ? COEF.idle.oldChurn : COEF.idle.churn)
  const ad = s.policies.ad > 0 ? 62 * powq(s.policies.ad / 100, 0.78) : 0
  const base = sec.saas.trialBase * ctx.demand * s.market.demand * (0.36 + 0.74 * (m.coverage.sell / 100)) * (0.55 + 0.45 * (s.fit / 100)) * (1 + s.reputation / 150)
  const referral = z.paid * 0.06 * clamp(s.fit / 62, 0.3, 1.4)
  // 한 시장의 크기는 정해져 있다. 많이 팔수록 새로 만날 사람이 줄어든다.
  const room = clamp(1 - z.paid / (sec.saas.marketCap * (0.75 + 0.5 * (s.product.version > 1 ? Math.min(1, (s.product.version - 1) / 5) : 0))), 0.08, 1)
  const trials = Math.round((base + ad + referral) * room * modMul(s, 'trial', t) * powq(modMul(s, 'lead', t), 0.5) * noise('trial') * (s.policies.focus === 'sales' ? 1.12 : 1) * flowOf(s))
  const comp = clamp(s.market.competition - s.diff * 0.45, 0, 100)
  const conv = clamp((0.036 + 0.092 * (s.fit / 100) + 0.026 * (m.coverage.care / 100) + 0.02 * (s.product.reliability / 100) - 0.022 * (z.price - 3) - 0.05 * ((comp - 35) / 100)) * b.convMult * (modMul(s, 'price', t) < 1 ? 1.08 : 1) * (1 - idle * (old ? 0 : COEF.idle.conv)), 0.006, 0.24)
  const fresh = stochasticRound(trials * conv, u(seed, 'saas', t, 'conv'))
  const k = COEF.churn
  const pChurn = clamp(k.base + k.defect * s.product.defect + k.comp * comp - k.care * m.coverage.care - k.fit * s.fit + 0.004 * (z.price - 3) + Math.max(0, 40 - s.product.secure) * 0.0006 + ctx.churnAdd + (calm(s.config) ? 0 : STORM.churn) + modAdd(s, 'churn', t) + idleChurn, k.min, k.max)
  const lost = Math.min(z.paid, stochasticRound(z.paid * pChurn * noise('churn'), u(seed, 'saas', t, 'lost')))
  z.paid = Math.max(0, z.paid + fresh - lost)
  z.trialsTotal += trials
  z.signedTotal += fresh
  z.churnedTotal += lost
  z.lastTrials = trials
  z.lastNew = fresh
  z.lastChurn = lost
  if (!z.firstPaidMonth && z.paid > 0) { z.firstPaidMonth = t; log(s, t, 'firstPaid', 'good', { n: z.paid }) }
  const revenue = Math.round(z.paid * z.price * (modMul(s, 'price', t) < 1 ? 0.94 : 1))
  if (revenue > 0) s.schedule.push({ id: `SAAS-${t}`, contractId: '', kind: 'balance', label: '구독 결제 정산', amount: Math.round(revenue * 0.97), month: t + 1, timing: 'start', delays: 0 })
  const unit = calm(s.config) ? 1 : STORM.unit
  const cost = Math.round((z.paid * sec.saas.unitCost * b.modelCostMult + trials * sec.saas.trialCost) * unit * s.market.modelCost + sec.saas.hosting * s.market.cloudCost + z.paid * 0.03 + revenue * 0.03)
  drivers(s, 'churn', [
    { label: '기본 이탈', value: (k.base + (calm(s.config) ? 0 : STORM.churn)) * 100, unit: '%p' },
    { label: '제품과 고객을 맡을 사람이 없음', value: idleChurn * 100, unit: '%p' },
    { label: `결함 ${Math.floor(s.product.defect)}`, value: k.defect * s.product.defect * 100, unit: '%p' },
    { label: `경쟁 ${Math.floor(s.market.competition)}${s.diff >= 1 ? `, 차별화가 ${Math.round(s.market.competition - comp)} 막음` : ''}`, value: k.comp * comp * 100, unit: '%p' },
    { label: `고객 충족률 ${Math.round(m.coverage.care)}%`, value: -k.care * m.coverage.care * 100, unit: '%p' },
    { label: `시장 적합도 ${Math.floor(s.fit)}`, value: -k.fit * s.fit * 100, unit: '%p' },
    { label: `보안 증거 ${Math.floor(s.product.secure)}`, value: Math.max(0, 40 - s.product.secure) * 0.06, unit: '%p' },
  ])
  // 유료 고객이 많으면 온보딩 계약 문의가 생긴다(전환 전략을 고른 경우)
  if (s.flags.pivotOnboarding && u(seed, 'saas', t, 'onboard') < clamp(z.paid / 1600, 0.05, 0.4)) s.contracts.push(makeLead(s, t, 'onb'))
  return { revenue, cost }
}
