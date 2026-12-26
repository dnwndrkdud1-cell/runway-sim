import { coreAt, coreId, peopleOf, postingIds, resolveCandidate } from './candidates'
import { COEF, CONTACTS, EVENTS, EventDef, Effect, WAVE_MONTHS, contextOf, difficultyOf, eventFor, eventOf, sectorOf, type Bet } from './data'
import { Book, available, fixedCosts, receivableOf, payableOf } from './economy'
import { log } from './log'
import { contactAt, doubtAt, marketSeedOf, scheduleOf } from './market'
import { addJob, makeLead, signContract } from './pipeline'
import { ROPE, STORM, hookOf } from './relic'
import { clamp, roundTo, u } from './rng'
import { BAD_UP, calm, eveAt, ropeDef, ropesLeft, stormAt, stormCards, stormDef, twistDef } from './storm'
import type { Odds } from './odds'
import { isMain, type TeamMetrics } from './team'
import type { TeamBonus } from './synergy'
import type { Contract, DifficultyId, GameState, Person, Role } from './types'
import { ttmRevenue, valuation } from './valuation'
import { isOld, lastOf } from './version'

export interface EventInstance {
  id: string
  def: EventDef
  /** 우리 회사에 적용되지 않는 이유. 있으면 선택지 없이 소식으로만 보여준다. */
  noop?: string
  who?: string
  whoName?: string
  contractId?: string
  price?: number
  founderShare?: number
  /** 한꺼번에 맡는 큰 계약. 화면에 보인 그 계약을 그대로 서명한다. */
  deals?: Record<string, Contract>
  /** 모임에서 만난 사람에게서 본 것 셋, 그 가운데 수상한 것의 수 */
  clues?: string[]
  doubt?: number
}

const topReceivable = (s: GameState, t: number) =>
  s.schedule.filter(x => x.kind === 'balance' && x.contractId && x.month === t && x.delays < 2 && x.amount >= 200).sort((a, b) => b.amount - a.amount)[0]
const prepayTarget = (s: GameState) =>
  s.contracts.filter(c => (c.stage === 'signed' || c.stage === 'review') && isMain(c) && c.amount - c.received >= 600 && !s.flags['pre_' + c.id]).sort((a, b) => b.amount - a.amount)[0]
const scopeTarget = (s: GameState) => s.contracts.filter(c => c.stage === 'signed' && isMain(c) && c.buildDone + c.deliverDone > 0.4 && !s.flags['scope_' + c.id]).sort((a, b) => b.amount - a.amount)[0]
const qaTarget = (s: GameState) => s.contracts.filter(c => (c.stage === 'signed' && c.deliverDone > c.deliverNeed * 0.35) || c.stage === 'review').filter(isMain)[0]
const tired = (s: GameState) => [s.founder, ...s.staff].filter(p => p.away === 0).sort((a, b) => b.fatigue - a.fatigue)[0]

function concentration(s: GameState): { share: number; client: string; id: string } {
  const by: Record<string, { v: number; id: string }> = {}
  let sum = 0
  for (const c of s.closed) if (c.accepted > s.turn - 12 && c.accepted > 0) {
    by[c.client] = { v: (by[c.client]?.v ?? 0) + c.amount, id: c.id }
    sum += c.amount
  }
  let best = { share: 0, client: '', id: '' }
  for (const k in by) if (by[k].v / Math.max(1, sum) > best.share) best = { share: by[k].v / sum, client: k, id: by[k].id }
  return sum >= 2000 ? best : { share: 0, client: '', id: '' }
}

/** 내부 사건 조건. 충족하지 않으면 null (다른 사건으로 바꾸지 않는다). */
function internalMatch(s: GameState, id: string, t: number): Partial<EventInstance> | null {
  switch (id) {
    case 'E08': return s.funding.pitchUntil >= t && s.funding.pitchUntil - t <= 1 && !s.funding.term ? {} : null
    case 'E13': return s.contracts.some(c => c.stage === 'proposal' || (c.stage === 'signed' && isMain(c))) ? {} : null
    case 'E14': return t >= 4 && s.product.secure < 46 && (s.product.released || s.contracts.some(isMain)) ? {} : null
    case 'E16': { const c = prepayTarget(s); return c ? { contractId: c.id } : null }
    case 'E17': { const c = scopeTarget(s); return c && u(marketSeedOf(s.config), 'internal', t, 'scopeGate') > (s.activeSynergies.includes('S06') ? 0.45 : 0) + clamp((s.clarity - 45) / 160, 0, 0.3) ? { contractId: c.id } : null }
    case 'E18': { const c = qaTarget(s); return c && (s.product.defect > 11 || s.product.reliability < 40) ? { contractId: c.id } : null }
    case 'E19': { const x = topReceivable(s, t); return x ? { contractId: x.contractId } : null }
    case 'E20': { const c = concentration(s); return c.share >= 0.6 && s.paidWins >= 2 ? { contractId: c.id } : null }
    case 'E25': { const p = tired(s); return p && p.fatigue > 62 ? { who: p.id, whoName: p.alias } : null }
    case 'E26': {
      const list = s.staff.filter(p => p.tenure >= 4 && p.away === 0)
      if (!list.length) return null
      const p = list[Math.floor(u(marketSeedOf(s.config), 'internal', t, 'who') * list.length)]
      return { who: p.id, whoName: p.alias }
    }
    case 'E27': return s.docs >= 52 && s.staff.length >= 2 && t >= 8 ? {} : null
    case 'E28': { const p = s.staff.filter(x => x.skills.LEARN >= 80 && x.tenure >= 5 && x.away === 0).sort((a, b) => b.skills.LEARN - a.skills.LEARN)[0]; return p ? { who: p.id, whoName: p.alias } : null }
    case 'E29': return s.clarity < 46 && s.staff.length >= 2 ? {} : null
    case 'E30': return s.paidWins >= 1 && s.docs >= 34 && s.product.modules < 85 ? {} : null
    case 'E33': return s.flags.grantFailed === t ? {} : null
    case 'E38': case 'E39': return s.staff.length >= 2 ? {} : null
    case 'E41': return s.staff.length >= 2 && !s.flags.last_E41 ? {} : null
    case 'E43': return s.paidWins >= 2 || s.saas.paid >= 120 ? {} : null
    case 'E44': return s.staff.length >= 1 && s.docs < 45 ? {} : null
    case 'E45': return (s.flags.scamAt ?? 0) === t - 1 && t > 1 && t < lastOf(s.config) ? { who: 'founder' } : null // 마지막 달에는 결과를 볼 날이 없다
    case 'E36': {
      if (t < 24 || s.payables.length || s.docs < 40) return null
      const v = valuation(s)
      const saas = sectorOf(s.sector).model === 'saas'
      if (v.na || v.equityHigh < 8000 || (saas ? s.saas.paid < 250 : s.paidWins < 5) || ttmRevenue(s) < 6000) return null
      const up = (s.flags.offerUp ?? 0) >= t ? 1.1 : 1
      const r = u(marketSeedOf(s.config), 'internal', t, 'price')
      const price = roundTo((v.equityLow * 0.55 + v.equityHigh * 0.6) * (0.85 + 0.45 * r) * up, 500)
      return { price, founderShare: s.cap.find(h => h.id === 'founder')?.bp ?? 10000 }
    }
    default: return null
  }
}

const INTERNAL_ORDER = ['E45', 'E33', 'E36', 'E25', 'E18', 'E19', 'E16', 'E17', 'E20', 'E08', 'E14', 'E29', 'E26', 'E30', 'E28', 'E27', 'E13', 'E44', 'E43', 'E41', 'E38', 'E39']

/** 파도는 해가 갈수록 세지고, 맞서는 답의 효과와 비용도 함께 커진다. 화면에 적히는 수도 이 값이다. size는 지난달에 쓴 돈. */
export function waveDef(def: EventDef, d: DifficultyId, t: number, size = 0): EventDef {
  if (!def.wave) return def
  const k = COEF.wave.years[Math.max(0, WAVE_MONTHS.indexOf(t))] * difficultyOf(d).wave, r = (x: number, n: number) => Math.round(x * n) / n
  const up = (e: Effect): Effect => e.k === 'mod' ? { ...e, ...(e.mul !== undefined ? { mul: r(clamp(1 + (e.mul - 1) * k, 0.4, 2.2), 100) } : {}), ...(e.add !== undefined ? { add: r(e.add * k, Math.abs(e.add) < 1 ? 1000 : 1) } : {}) }
    : e.k === 'stat' ? { ...e, v: r(e.v * k, 1) } : e.k === 'cost' ? { ...e, v: roundTo(e.v * clamp(size / 2000, 1, 6), 10) } : e
  return { ...def, impact: def.impact.map(up), choices: def.choices.map(c => ({ ...c, effects: c.effects.map(up) })) }
}
/** 우리 사업에 없는 효과는 적지도 않고 걸지도 않는다. 돈은 k배로 맞춘다. */
export function fitEffects(l: Effect[], s: GameState, k = 1): Effect[] {
  const saas = sectorOf(s.sector).model === 'saas'
  return l.filter(e => !(saas && e.k === 'job')).filter(e => e.k !== 'mod' || (e.m !== (saas ? 'lead' : 'trial') && e.m !== (saas ? 'direct' : 'modelCost') && !(saas && (e.m === 'win' || e.m === 'payDelay' || e.m === 'price')))).map((e): Effect => (e.k === 'cost' || e.k === 'gain' ? { ...e, v: roundTo(e.v * k, 10) } : e.k === 'job' ? { ...e, amount: roundTo(e.amount * k, 50) } : e.k === 'mod' && e.m === 'trial' && !s.product.released ? { ...e, hold: true } : e))
}
/** 회사 크기. 지난달에 쓴 돈으로 잰다. */
export const sizeOf = (s: GameState) => clamp((s.months[s.months.length - 1]?.opOut ?? 0) / COEF.flash.size, 1, COEF.flash.max)
/** 기회에 드는 돈은 지난달에 쓴 돈에, 악재에 드는 돈은 가진 돈에도 맞춰 커진다. */
export function flashDef(def: EventDef, s: GameState): EventDef {
  if (!def.flash) return def
  const k = def.flash === 'blow' ? clamp(Math.max((s.months[s.months.length - 1]?.opOut ?? 0) / COEF.flash.size, available(s) / COEF.flash.wealth), 1, COEF.flash.maxBlow) : sizeOf(s), fit = (l: Effect[]) => fitEffects(l, s, k)
  return { ...def, impact: fit(def.impact), choices: def.choices.map(c => ({ ...c, effects: fit(c.effects), ...(c.bet ? { bet: { ...c.bet, win: fit(c.bet.win), lose: fit(c.bet.lose) } } : {}) })) }
}
/** 걸어 볼 답의 성공 확률. 엔진과 화면이 같은 값을 쓴다. */
export function betOdds(b: Bet, s: GameState, m: TeamMetrics, met = false): number {
  // 명함을 내민 사람이 진짜인지는 비법으로 바뀌지 않는다
  const luck = met ? 0 : hookOf(s, 'bet')
  if (!b.by) return luck ? clamp(b.p + luck, 0.05, 0.95) : b.p
  const v = b.by.stat === 'care' || b.by.stat === 'finance' ? m.coverage[b.by.stat] : s[b.by.stat]
  return clamp(b.p + (b.by.k * v) / 100 + luck, 0.05, luck ? 0.95 : 0.9)
}
/** 시장에 나온 이름난 사람. 시드와 달로만 정해지고, 이미 아는 사람이면 그다음 사람이다. */
export function starOf(s: GameState, t: number): { id: string; alias: string; job: string; pay: number; base: number; sign: number } | null {
  const seed = marketSeedOf(s.config), known = new Set([...s.staff, ...s.alumni].map(p => p.id.split('@')[0]))
  const list = Array.from({ length: 16 }, (_, i) => coreId(Math.floor(u(seed, 'market', t, 'star', i) * peopleOf(s.config)))).filter(id => !known.has(id))
    .map(id => { const c = coreAt(Number(id.slice(3)) - 1), k = c.arche.core; return { id, v: c.skills[k[0]] * 2 + c.skills[k[1]] + c.skills[k[2]] + (resolveCandidate(`${id}@${s.context}`)!.grade === 'unverified' ? -40 : 0) } }).sort((a, b) => b.v - a.v)
  const c = list[0] && resolveCandidate(`${list[0].id}@${s.context}`)
  if (!c) return null
  const pay = Math.round((c.salary * 1.1) / 5) * 5
  return { id: c.id, alias: c.alias, job: c.archetypeName, pay, base: c.salary, sign: Math.round(pay * 0.4) }
}
export const STAR_DEAL = 0.45
/** 한꺼번에 맡는 큰 계약. 요구 기준은 지금 우리 수준에 맞춰 준다. */
export function bigDealOf(s: GameState, t: number, half: boolean): Contract {
  const c = makeLead(s, t, 'big'), sec = sectorOf(s.sector), mid = (sec.amount[0] + sec.amount[1]) / 2, was = Math.max(1, c.listAmount)
  const amount = roundTo(Math.max(was, mid) * (half ? 1.1 : 2.2), 50), k = amount / was
  return { ...c, id: `X${t}`, amount, listAmount: amount, buildNeed: c.buildNeed * k, deliverNeed: c.deliverNeed * k, advancePct: 30, delayTrait: Math.min(c.delayTrait, 0.15), needSecure: Math.min(c.needSecure, Math.floor(s.product.secure)), needQa: Math.min(c.needQa, 45), needEvidence: 0 }
}

/** 걸어 둔 답의 주사위. 어떤 답을 골랐든, 언제 물어보든 같다. */
export const rollOf = (seed: string, month: number, id: string, p: number): boolean => u(seed, 'market', month, id, 'roll') < p
/** 같은 일이 다시 오면 다른 말로 온다 */
const again = (def: EventDef, s: GameState): EventDef => {
  if (!def.heads) return def
  const n = s.eventHistory.filter(h => h.id === def.id).length
  return n ? { ...def, headline: [def.headline, ...def.heads][n % (def.heads.length + 1)] } : def
}

/**
 * 모임에 나갔다면 다음 달에 명함 한 장이 연락해 온다. 누구인지, 단서 셋 가운데 몇이 수상한지, 진짜인지는 시드로만 정해진다.
 * 수상한 단서의 수마다 진짜일 확률이 정해져 있고(COEF.net.odds), 화면은 그 표를 그대로 보여 준다. 세는 것은 플레이어의 몫이다.
 */
export function contactOf(s: GameState, t: number): EventInstance | null {
  if ((s.flags.netAt ?? 0) !== t) return null
  const seed = marketSeedOf(s.config), c = contactAt(seed, t - 1), doubt = doubtAt(seed, t - 1), fake = !rollOf(seed, t, c.id, COEF.net.odds[doubt])
  const take = (l: string[], n: number, k: string) => l.map((v, i) => ({ v, r: u(seed, 'market', t, k, i) })).sort((a, b) => a.r - b.r).slice(0, n).map(x => x.v)
  // 상품권이나 개인 계좌처럼 그것 하나로 충분한 점은 사기꾼에게서만 나온다. 수상한 것의 수와 확률은 그대로다.
  const clues = take([...take(fake ? [...c.bad, ...c.sure] : c.bad, doubt, 'bad'), ...take(c.good, 3 - doubt, 'good')], 3, 'mix')
  const def = flashDef(eventOf(c.id), s), p = COEF.net.odds[doubt]
  return { id: c.id, def: { ...def, choices: def.choices.map(x => (x.bet ? { ...x, bet: { ...x.bet, p } } : x)) }, clues, doubt }
}

/** 바깥에서 온 일 하나를 우리 회사에 맞춘다 */
function outside(s: GameState, t: number, ext: string): EventInstance {
  const def = stormDef(again(flashDef(waveDef(eventFor(ext, s.sector), s.config.difficulty, t, s.months[s.months.length - 1]?.opOut), s), s), s, t)
  const rel = !def.sectors || def.sectors.includes(s.sector) || (ext === 'E11' && s.context === 8), star = ext === 'C04' ? starOf(s, t) : null
  if (ext === 'C04' && (!star || s.staff.length >= 9)) return { id: ext, def, noop: '우리 팀은 이미 자리가 다 찼습니다.' }
  if (def.live && sectorOf(s.sector).model === 'saas' && !s.product.released) return { id: ext, def, noop: '우리는 아직 내놓은 것이 없습니다.' }
  return rel ? { id: ext, def, ...(star ? { who: star.id, whoName: star.alias, price: star.pay } : {}), ...(ext === 'C09' ? { deals: { bigDeal: bigDealOf(s, t, false), halfDeal: bigDealOf(s, t, true) } } : {}) } : { id: ext, def, noop: def.noop }
}
/** 이번 달에 받을 돈을 다 받아도 밀린 돈과 고정비를 치르지 못하면 동아줄이 내려온다. 한 번 오면 열 달 동안은 다시 오지 않는다. */
export function ropeFor(s: GameState, t: number): EventInstance | null {
  if (calm(s.config) || t < 3 || s.flags.stand === t || ropesLeft(s) <= 0 || t - (s.flags['last_' + ROPE.id] ?? -99) < STORM.life.gap) return null
  const need = fixedCosts(s, t).total, due = s.schedule.reduce((a, x) => a + (x.month <= t && x.timing === 'start' && x.kind !== 'grant' ? x.amount : 0), 0)
  return available(s) + due < need + payableOf(s) ? { id: ROPE.id, def: ropeDef(s, need, t) } : null
}

/** 이번 달 사건. 외부 사건은 시드로만, 내부 사건은 회사 상태로 정해진다. 모임에서 만난 사람은 여기에 더해 온다. 폭풍 달에는 닥치는 일이 몰리고 회사 안의 일은 쉰다. */
export function eventsFor(s: GameState, t = s.turn + 1): EventInstance[] {
  if (s.config.fixture?.noEvents || s.phase === 'ended' || t > lastOf(s.config)) return []
  const out: EventInstance[] = []
  const seed = marketSeedOf(s.config), eve = eveAt(s.config, t), storm = stormAt(s.config, t), cards = storm ? stormCards(s.config).get(t) : undefined
  const rope = ropeFor(s, t)
  if (rope) out.push(rope)
  if (eve) out.push({ id: eve.twist, def: twistDef(eve.twist, s, eve) })
  for (const ext of cards ? [...cards.blows, cards.chance] : [scheduleOf(s.config)[t]]) if (ext) out.push(outside(s, t, ext))
  const met = contactOf(s, t)
  if (met) out.push(met)
  const rate = difficultyOf(s.config.difficulty).internalRate * (calm(s.config) ? 1 : STORM.internalRate), old = isOld(s.config)
  for (const id of INTERNAL_ORDER) {
    if (id !== 'E45' && (storm || eve || rope)) continue
    const def = id === 'E45' ? afterScam(eventOf(id), s, t) : again(eventOf(id), s)
    if (old && def.since) continue
    const last = s.flags['last_' + id] ?? -99
    if (t - last < def.cooldown) continue
    // 당한 다음 달의 일은 주사위 없이 온다
    if (id !== 'E45' && u(seed, 'internal', t, id) >= clamp((def.chance ?? 0.2) * rate, 0, 1)) continue
    const x = internalMatch(s, id, t)
    if (!x) continue
    // 혼자 남은 대표에게는 일을 나눌 동료가 없다
    out.push({ id, def: id === 'E25' && !s.staff.length ? { ...def, choices: def.choices.filter(c => c.id !== 'share'), def: 'rest' } : def, ...x })
    break
  }
  return out
}

/** 신고해서 되찾을 수 있는 돈은 잃은 돈에 맞춘다. 끝이 가까우면 결과도 그 전에 온다. */
const afterScam = (def: EventDef, s: GameState, t: number): EventDef => ({ ...def, choices: def.choices.map(c => (c.bet ? { ...c, bet: { ...c.bet, due: Math.min(c.bet.due, lastOf(s.config) - t), win: c.bet.win.map(e => (e.k === 'gain' ? { ...e, v: Math.max(10, roundTo((s.flags.scamLoss ?? 0) * COEF.net.back, 10)) } : e)) } } : c)) })

/** 다음 달 외부 사건의 조짐. 시드로 정해지고 가끔은 조짐 없이 온다. */
export function signalFor(s: GameState, t = s.turn + 2): string | null {
  if (t > lastOf(s.config) || s.config.fixture?.noEvents) return null
  // 폭풍은 전야의 신문이 알린다. 그 한 달 전에는 하늘만 어둡다.
  if (stormAt(s.config, t)) return null
  if (eveAt(s.config, t)) return '먼 하늘에서 마른번개가 칩니다. 바람이 바뀌고 있습니다.'
  const seed = marketSeedOf(s.config)
  const id = scheduleOf(s.config)[t]
  if (!id) return null
  const def = eventOf(id)
  return def.wave || u(seed, 'signal', t) < 0.72 ? def.signal ?? null : null
}

const setStat = (s: GameState, k: string, v: number) => {
  const c = (x: number) => clamp(x, 0, 100)
  switch (k) {
    case 'evidence': s.evidence = c(s.evidence + v); break
    case 'fit': s.fit = c(s.fit + v); break
    case 'reputation': s.reputation = c(s.reputation + v); break
    case 'clarity': s.clarity = c(s.clarity + v); break
    case 'docs': s.docs = c(s.docs + v); break
    case 'diff': s.diff = c(s.diff + v); break
    case 'reliability': s.product.reliability = c(s.product.reliability + v); break
    case 'defect': s.product.defect = c(s.product.defect + v); break
    case 'debt': s.product.debt = c(s.product.debt + v); break
    case 'secure': s.product.secure = c(s.product.secure + v); break
    case 'modules': s.product.modules = c(s.product.modules + v); break
    case 'morale': for (const p of [s.founder, ...s.staff]) p.morale = c(p.morale + v); break
    case 'fatigue': for (const p of [s.founder, ...s.staff]) p.fatigue = c(p.fatigue + v); break
  }
}

/** 출시를 기다리는 효과가 서 있는 자리. 출시하는 달에 그달부터로 옮긴다. */
const HOLD = 1000
export const releaseHeld = (s: GameState, t: number) => { s.mods = s.mods.map(m => (m.from >= HOLD ? { ...m, from: t + m.from - HOLD, until: t + m.until - HOLD } : m)) }

export interface EffectCtx { t: number; inst: EventInstance; m: TeamMetrics; b: TeamBonus; book: Book; holds: Partial<Record<Role | 'all', number>>; late: (() => void)[]; /** 화면이 확률을 적을 때 본 회사. 폭풍이 있는 판에서만 넣는다. */ at?: Odds }

export function applyEffects(s: GameState, list: Effect[], x: EffectCtx): void {
  const { t, inst, book } = x
  for (const e of list) {
    switch (e.k) {
      case 'cost': book.pay({ id: `ev:${inst.id}:${t}:${e.label}`, category: e.cat ?? 'event', label: e.label, amount: e.v }, 10); break
      case 'gain': book.receive(`ev:${inst.id}:${t}:${e.label}`, e.cat ?? 'event', e.label, e.v, e.cat === 'rescue' ? 4 : 10); break
      case 'effort': { const r = e.role ?? 'all'; x.holds[r] = (x.holds[r] ?? 0) + e.v; break }
      case 'stat': setStat(s, e.s, e.v); break
      case 'mod': { const at = e.hold && !s.product.released ? HOLD : t; s.mods.push({ key: e.m, mul: e.mul, add: e.add, from: at + (e.from ?? 0), until: at + (e.from ?? 0) + e.months - 1, source: inst.id }); break }
      case 'lead': s.flags.bonusLeads = (s.flags.bonusLeads ?? 0) + e.n; s.flags.bonusBoost = Math.max(s.flags.bonusBoost ?? 0, Math.round((e.boost ?? 0) * 100)); break
      case 'job': addJob(s, t, e, inst.id); break
      case 'delayPipeline':
        for (const c of s.contracts) if (c.stage === 'lead' || c.stage === 'proposal') c.cycle += e.v
        break
      case 'grant':
        s.funding.grantReview = { month: t + e.review, amount: e.amount, p: e.p, name: inst.def.name }
        s.flags.grantSelf = Math.round(e.self * 100)
        break
      case 'flag': s.flags[e.f] = t + e.v; break
      case 'do': special(s, e.id, x); break
    }
  }
}

/** 팀 모두에게 주는 보너스: 한 달 급여의 절반 */
export const bonusPay = (s: GameState) => Math.round(s.staff.reduce((a, p) => a + p.salary, 0) * 0.5)

/** 연기를 요청받은 바로 그 입금(이번 달, 그 고객, 가장 큰 금액)만 옮긴다. */
function shiftReceipt(s: GameState, t: number, contractId: string | undefined, f: (item: GameState['schedule'][number]) => void) {
  const it = s.schedule.filter(x => x.contractId === contractId && x.kind === 'balance' && x.month === t && x.delays < 2).sort((a, b) => b.amount - a.amount)[0]
  if (it) f(it)
}

/** 주사위가 걸린 답의 성공 확률. 엔진이 굴릴 때와 화면이 보여 줄 때 같은 값을 쓴다. */
export function oddsOf(e: Effect, s: GameState, m: TeamMetrics, b: TeamBonus): number | null {
  const fin = m.coverage.finance / 100
  if (e.k === 'grant') return clamp(e.p + 0.3 * (s.docs / 100) + 0.12 * (s.evidence / 100) + 0.1 * (s.product.secure / 100), 0.05, 0.9)
  if (e.k !== 'do') return null
  return e.id === 'prepayBest' ? 0.45 + b.advanceP + fin * 0.15 : e.id === 'midpay' ? 0.35 + fin * 0.22 + b.advanceP : e.id === 'arClaim' ? 0.42 + fin * 0.4 : e.id === 'lockClient' ? 0.72
    : e.id === 'scopePaid' ? clamp(0.3 + s.clarity / 160 + (s.activeSynergies.includes('S06') ? 0.15 : 0), 0.2, 0.92) : null
}
function special(s: GameState, id: string, x: EffectCtx): void {
  const { t, inst, m, b } = x
  const seed = marketSeedOf(s.config)
  const roll = (k: string) => (s.config.late ? 1 : u(seed, 'internal', t, inst.id, k)), p = oddsOf({ k: 'do', id }, x.at?.s ?? s, x.at?.m ?? m, x.at?.b ?? b) ?? 0, pct = Math.round(p * 100)
  const c: Contract | undefined = s.contracts.find(q => q.id === inst.contractId)
  const person: Person | undefined = [s.founder, ...s.staff].find(p => p.id === inst.who)
  const prepay = (k: Contract, pct: number, cut: number) => {
    k.amount = roundTo(k.amount * (1 - cut), 10)
    const amount = Math.min(k.amount - k.received, Math.round((k.amount * pct) / 100))
    if (amount > 0) s.schedule.push({ id: `${k.id}:mid`, contractId: k.id, kind: 'advance', label: `${k.client} ${pct >= 30 ? '선금' : '중도금'}`, amount, month: t + 1, timing: 'start', delays: 0 })
    s.flags['pre_' + k.id] = t
    log(s, t, 'prepay', 'good', { client: k.client, amount, pct }, { ref: k.id })
  }
  switch (id) {
    case 'pitch': startPitch(s, t); break
    case 'delayPitch': if (s.funding.pitchUntil) s.funding.pitchUntil += 2; break
    case 'prepayBest': { const k = prepayTarget(s); if (k && roll('p') < p) prepay(k, 30, 0.03); else log(s, t, 'advanceNo', 'info', { client: k?.client ?? '고객', p: pct }); break }
    case 'prepay': if (c) prepay(c, 30, 0.03); break
    case 'midpay': if (c) { if (roll('p') < p) prepay(c, 20, 0); else log(s, t, 'advanceNo', 'info', { client: c.client, p: pct }) } break
    case 'secureLeads': x.late.push(() => { if (s.product.secure >= 45) { s.flags.bonusLeads = (s.flags.bonusLeads ?? 0) + 2; log(s, t, 'secureLeads', 'good', {}) } else log(s, t, 'secureNoLeads', 'info', { sec: Math.floor(s.product.secure) }) }); break
    case 'docLeads': x.late.push(() => { if (s.docs >= 45) { s.flags.bonusLeads = (s.flags.bonusLeads ?? 0) + 2; log(s, t, 'docLeads', 'good', {}) } else log(s, t, 'docNoLeads', 'info', { docs: Math.floor(s.docs) }) }); break
    case 'amend5': for (const k of s.contracts) if (k.stage === 'signed' && isMain(k)) { k.amount = roundTo(k.amount * 1.05, 10); k.listAmount = Math.max(k.listAmount, k.amount) } break
    case 'rework': if (c) { c.deliverDone = Math.max(0, c.deliverDone - 1.6); c.buildDone = Math.max(0, c.buildDone - 0.8); c.due = Math.max(c.due, t) } break
    case 'scopePaid': if (c) {
      if (roll('p') < p) { c.amount = roundTo(c.amount * 1.16, 10); c.listAmount = c.amount; log(s, t, 'scopePaid', 'good', { client: c.client, amount: c.amount, p: pct }, { ref: c.id }) } else log(s, t, 'scopeUnpaid', 'warn', { client: c.client, p: pct }, { ref: c.id })
      c.buildNeed *= 1.2; c.deliverNeed *= 1.12; c.due += 1; s.flags['scope_' + c.id] = t
    } break
    case 'scopeFree': if (c) { c.buildNeed *= 1.2; c.deliverNeed *= 1.14; s.flags['scope_' + c.id] = t; log(s, t, 'scopeFree', 'warn', { client: c.client }, { ref: c.id }) } break
    case 'repeatLead': s.flags.bonusLeads = (s.flags.bonusLeads ?? 0) + 1; s.flags.bonusBoost = Math.max(s.flags.bonusBoost ?? 0, 10); if (c) s.flags['scope_' + c.id] = t; break
    case 'arSplit': shiftReceipt(s, t, inst.contractId, it => { const half = Math.floor(it.amount / 2); it.delays = 9; s.schedule.push({ ...it, id: it.id + ':2', amount: it.amount - half, month: t + 1, delays: 9 }); it.amount = half }); break
    case 'arDelay': shiftReceipt(s, t, inst.contractId, it => { it.month = t + 1; it.delays = 9 }); break
    case 'arClaim': shiftReceipt(s, t, inst.contractId, it => { it.delays = 9; if (roll('p') < p) log(s, t, 'claimOk', 'good', { p: pct }); else { it.month = t + 1; log(s, t, 'claimNo', 'warn', { p: pct }) } }); break
    case 'subAdvance': for (const it of s.schedule) if (it.id.startsWith('SAAS-') && it.month === t) it.amount = Math.round(it.amount * 0.88); break
    case 'subDelay': for (const it of s.schedule) if (it.id.startsWith('SAAS-') && it.month === t) it.month = t + 1; break
    case 'lockClient': { const k = s.closed.find(q => q.id === inst.contractId); if (k && roll('p') < p) { const fee = Math.max(20, roundTo(k.amount * 0.03, 5)); s.maintenance.push({ id: `${k.id}+`, client: k.client, fee, since: t + 1 }); log(s, t, 'maintain', 'good', { client: k.client, fee }) } break }
    case 'restPerson': if (person) { person.fatigue = clamp(person.fatigue - 32, 0, 100); person.morale = clamp(person.morale + 6, 0, 100); x.holds.all = (x.holds.all ?? 0) + 1.3; for (const k of s.contracts) if (k.stage === 'signed') k.due += 1; s.reputation = clamp(s.reputation - 1, 0, 100) } break
    case 'sharePerson': if (person) { person.fatigue = clamp(person.fatigue - 20, 0, 100); for (const p of [s.founder, ...s.staff]) if (p.id !== person.id) p.fatigue = clamp(p.fatigue + 5, 0, 100) } break
    case 'pushPerson': if (person) { person.fatigue = clamp(person.fatigue + 8, 0, 100); person.morale = clamp(person.morale - 9, 0, 100); person.warned = t } break
    // 붙잡는 돈은 회사 크기에 맞춰 커진다
    case 'keepBonus': x.book.pay({ id: `bonus:${t}`, category: 'event', label: '붙잡기 보너스', amount: bonusPay(s) }, 10); for (const p of s.staff) p.morale = clamp(p.morale + 14, 0, 100); break
    case 'leave': if (person && !person.founder) person.away = 2; break
    case 'coverByDocs': { const loss = clamp(1.6 - s.docs / 45, 0.2, 1.6); x.holds.all = (x.holds.all ?? 0) + loss; s.docs = clamp(s.docs + 2, 0, 100); break }
    case 'extendDue': for (const k of s.contracts) if (k.stage === 'signed') k.due += 1; break
    case 'mentorUp': if (person) growBest(s, person, 3) ; break
    case 'soloUp': if (person) growBest(s, person, 1.5); break
    // 빨리 배우는 사람부터 배우러 간다
    case 'classOne': case 'classTwo': for (const p of [...s.staff.filter(p => p.away === 0).sort((a, b) => b.skills.LEARN - a.skills.LEARN), s.founder].slice(0, id === 'classTwo' ? 2 : 1)) growBest(s, p, 8); break
    case 'meet': s.flags.netAt = t + 1; s.flags.meets = (s.flags.meets ?? 0) + 1; break
    case 'introThree': for (const id of postingIds(s.config, s.context, `in${t}`, [s.founder, ...s.staff].map(p => p.id).concat(s.alumni.map(a => a.id), s.pool.map(p => p.id)), 3)) s.pool.push({ id, until: t + 4, source: 'intro' }); break
    case 'bigDeal': case 'halfDeal': { const k = { ...inst.deals![id] }; s.contracts.push(k); signContract(s, k, t, b); k.due = t + Math.max(2, Math.ceil((k.buildNeed + k.deliverNeed) / 4.5)); break }
    case 'acquire': s.flags.acquired = inst.price ?? 0; break
    case 'guard': s.flags.stance = 1; break
    case 'hold': s.flags.stance = 2; break
    case 'bet': s.flags.stance = 3; break
    // 모두가 우리를 보는 동안에는 평판이 두 배로 오르내린다. 달을 닫을 때 한꺼번에 셈한다.
    case 'spot': s.flags.spotFrom = t + 1; s.flags.spotTo = eveAt(s.config, t)?.end ?? t + 3; break
    case 'rivalUp': if (s.rival) s.rival.adj += 0.1; break
  }
}

/** 지금 맡은 일에서 가장 자신 있는 역량. 배우면 여기가 오른다. */
export function mainSkill(p: Person): keyof Person['skills'] | undefined {
  const main = (Object.keys(p.alloc) as Role[]).sort((a, b) => p.alloc[b] - p.alloc[a])[0]
  const pool: Record<Role, (keyof Person['skills'])[]> = { build: ['ENG', 'AI', 'QA'], sell: ['SALES', 'DOMAIN'], deliver: ['PM', 'DOC', 'QA'], secure: ['SEC', 'OPS', 'QA'], care: ['UX', 'DOMAIN'], finance: ['FIN', 'PM'] }
  return pool[main].filter(x => p.skills[x] < 95).sort((a, b) => p.skills[b] - p.skills[a])[0]
}
export function growBest(s: GameState, p: Person, v: number) {
  const k = mainSkill(p)
  if (!k || p.grown > 24) return
  p.skills[k] = Math.min(95, p.skills[k] + v)
  p.grown += v
}

export function pitchBlock(s: GameState): string | null {
  if (s.funding.pitchUntil || s.funding.term) return '이미 진행 중입니다'
  const saas = sectorOf(s.sector).model === 'saas'
  if (saas ? s.saas.paid < 80 : s.paidWins < 2) return saas ? `유료 고객 80명 이상이 필요합니다 (지금 ${s.saas.paid}명)` : `유상 검증 2건 이상이 필요합니다 (지금 ${s.paidWins}건)`
  if (s.payables.length) return '밀린 지급이 있으면 심사를 시작할 수 없습니다'
  if ((s.flags.pitchAgain ?? 0) > s.turn + 1) return `다시 신청하려면 ${s.flags.pitchAgain - s.turn - 1}개월이 더 필요합니다`
  if (s.turn > lastOf(s.config) - 6) return '남은 기간이 짧아 새 투자를 검토하지 않습니다'
  return null
}
export function startPitch(s: GameState, t: number): boolean {
  if (pitchBlock(s)) { log(s, t, 'pitchBlocked', 'info', {}); return false }
  s.funding.pitchUntil = t + 2
  s.funding.pitchCount++
  log(s, t, 'pitchStart', 'info', {})
  return true
}

/** 선택지의 예상 비용·효과를 사람이 읽는 짧은 문구로 바꾼다. 화면과 문서가 함께 쓴다. */
const STAT_NAME: Record<string, string> = {
  evidence: '고객 근거', fit: '시장 적합도', reputation: '평판', clarity: '범위 명확도', docs: '문서화', reliability: '신뢰도', defect: '결함', debt: '유지보수 빚',
  secure: '보안 증거', modules: '공통 모듈', diff: '차별화', morale: '의욕', fatigue: '피로',
}
const MOD_NAME: Record<string, string> = {
  demand: '시장 수요', competition: '경쟁', modelCost: '모델 비용', lead: '문의', win: '계약 확률', payDelay: '입금 지연', churn: '이탈', trial: '체험 유입',
  cloudCost: '클라우드 비용', loanRate: '대출 금리', cycle: '영업 기간', direct: '직접비', price: '단가', acceptQa: '시험 기준', acceptSecure: '보안 기준', reuse: '재사용', support: '고객 지원', vc: '투자 분위기', build: '개발 속도',
}
const DO_NAME: Record<string, string> = {
  pitch: '투자 심사 시작(2개월)', delayPitch: '심사 결과 2개월 연기', prepayBest: '진행 계약 선금', prepay: '금액 −3%, 30% 다음 달 입금', midpay: '다음 달 중도금 20%', secureLeads: '보안 45 이상이면 문의 +2', docLeads: '문서화 45 이상이면 문의 +2',
  amend5: '진행 계약 +5% 협의', rework: '재작업 발생', scopePaid: '성사되면 계약 +16%, 일감 +20%', scopeFree: '일감 +20%, 대금 그대로', repeatLead: '다음 계약 문의 +1', arSplit: '절반 이번 달, 절반 다음 달', arDelay: '입금 한 달 뒤로',
  arClaim: '이번 달 입금', subAdvance: '구독료의 88%가 이번 달 입금', subDelay: '이번 달 구독료가 한 달 뒤로', lockClient: '유지관리 계약', restPerson: '피로 −32, 납기 +1개월', sharePerson: '피로 −20, 동료 피로 +5', pushPerson: '피로 +8, 의욕 −9', leave: '두 달 공백', coverByDocs: '문서화가 좋을수록 손실 감소', extendDue: '진행 계약 납기 +1개월',
  meet: '다음 달 명함 한 장', introThree: '이력서 세 장', classOne: '한 사람의 핵심 역량 +8', classTwo: '두 사람의 핵심 역량 +8',
  starGrab: '바로 채용', starDeal: '시세대로 채용', bigDeal: '큰 계약', halfDeal: '절반 계약', keepBonus: '모두의 의욕 +14', mentorUp: '핵심 역량 +3', guard: '악재 −35%, 기회 −30%', hold: '오는 그대로', bet: '악재 +30%, 기회 +60%', spot: '평판이 두 배로 오르내림', rivalUp: '맞수가 버는 돈 +10%', soloUp: '핵심 역량 +1.5', acquire: '회사 매각, 판 종료',
}
export interface Tag { text: string; tone: 'good' | 'bad' | 'flat' }
/** 지금 회사 상태에 따라 달라지는 덧붙임: 주사위가 걸린 답의 확률, 회사 크기에 맞춘 비용 */
export const moreOf = (s: GameState, m: TeamMetrics, b: TeamBonus) => (e: Effect): string => {
  const p = oddsOf(e, s, m, b), won = (v: number) => `${v.toLocaleString('ko-KR')}만`
  if (p !== null) return `, 확률 ${Math.round(p * 100)}%`
  if (e.k !== 'do') return ''
  if (e.id === 'keepBonus') return `, 현금 −${won(bonusPay(s))}`
  if (e.id === 'bigDeal' || e.id === 'halfDeal') { const c = bigDealOf(s, s.turn + 1, e.id === 'halfDeal'); return ` ${won(c.amount)}, 선금 30%, 일감 ${(c.buildNeed + c.deliverNeed).toFixed(1)}점` }
  if (e.id === 'starGrab' || e.id === 'starDeal') { const x = starOf(s, s.turn + 1); return !x ? '' : e.id === 'starGrab' ? `, 월 ${won(x.pay)}, 계약금 ${won(x.sign)}` : `, 월 ${won(x.base)}, 확률 ${Math.round(STAR_DEAL * 100)}%` }
  return ''
}
export function effectTags(list: Effect[], luck: (e: Effect) => string = () => ''): Tag[] {
  const good = (up: boolean): Tag['tone'] => (up ? 'good' : 'bad')
  return list.map((e): Tag => {
    switch (e.k) {
      case 'cost': return { text: `현금 −${e.v.toLocaleString('ko-KR')}만`, tone: 'bad' }
      case 'gain': return { text: `현금 +${e.v.toLocaleString('ko-KR')}만`, tone: 'good' }
      case 'effort': return { text: `노력 ${e.v > 0 ? '−' : '+'}${Math.abs(e.v)}점`, tone: good(e.v < 0) }
      case 'stat': return { text: `${STAT_NAME[e.s]} ${e.v > 0 ? '+' : '−'}${Math.abs(e.v)}`, tone: good(e.v > 0 !== BAD_UP.includes(e.s)) }
      case 'mod': {
        const up = e.mul !== undefined ? e.mul > 1 : (e.add ?? 0) > 0
        const pct = e.mul !== undefined ? `${Math.round(Math.abs(e.mul - 1) * 100)}%` : e.m === 'win' || e.m === 'churn' || e.m === 'loanRate' ? `${Math.round(Math.abs(e.add ?? 0) * 1000) / 10}%p` : `${Math.abs(e.add ?? 0)}`
        return { text: `${MOD_NAME[e.m]} ${up ? '+' : '−'}${pct}${e.months < 60 ? ` ${e.hold ? '출시 뒤 ' : ''}${e.months}개월` : ''}`, tone: good(up !== BAD_UP.includes(e.m)) }
      }
      case 'lead': return { text: `문의 +${e.n}`, tone: 'good' }
      case 'job': return { text: `단기 일감 ${e.amount.toLocaleString('ko-KR')}만 (노력 ${Math.round((e.build + e.deliver) * 10) / 10}점)`, tone: 'good' }
      case 'delayPipeline': return { text: `서명 전 계약 ${e.v}개월 지연`, tone: 'bad' }
      case 'grant': return { text: `용도 제한금 ${e.amount.toLocaleString('ko-KR')}만${luck(e)}`, tone: 'flat' }
      case 'flag': return { text: { rampBoost: '새 팀원 빨리 적응', grantBoost: '다음 심사 확률 +', offerUp: '다음 제안가 +10%' }[e.f] ?? e.f, tone: 'good' }
      case 'do': return { text: (DO_NAME[e.id] ?? e.id) + luck(e), tone: 'flat' }
    }
  })
}

export { CONTACTS, EVENTS, available, receivableOf, contextOf, makeLead }
