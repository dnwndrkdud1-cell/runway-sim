import { estimateSkills, dealDeck, resolveCandidate, skillRange } from './candidates'
import { SCENARIO, SECTORS, sectorOf } from './data'
import { HR_PICKS, suggestHr } from './hr'
import { suggestMoves } from './move'
import { pickRelic, relicOf, suitCount } from './relic'
import { available, fixedCosts, forecast, receivableOf } from './economy'
import type { MonthBrief } from './tick'
import { clamp, u } from './rng'
import { floorOf, roleSkill, suggestAlloc, teamMetrics } from './team'
import { capacityLoad } from './pipeline'
import { founderSkills, monthBrief } from './tick'
import { ROLES, type CrisisAction, type Focus, type GameConfig, type GameState, type MonthPlan, type OfferDecision, type Role, type RoleAlloc, type SectorId, type SetupPlan, type SideKind, type SkillVec } from './types'

export type PolicyId = 'random' | 'balanced' | 'expert' | 'specialist' | 'bootstrap' | 'growth' | 'service' | 'vc'
export const POLICY_NAMES: Record<PolicyId, string> = {
  random: '무작위', balanced: '신중', expert: '숙련', specialist: '전문가 위주', bootstrap: '무차입 자력', growth: '공격 채용', service: '용역 우선', vc: '투자 우선',
}

const r = (c: GameConfig, ...k: (string | number)[]) => u(c.seed, 'policy', ...k)

/** 화면에 보이는 정보(추정 구간)만으로 팀 조합의 쓸모를 잰다. 봇도 숨은 수치를 보지 않는다. */
function teamValue(config: GameConfig, sector: SectorId, ids: string[], founder: SkillVec, level: Record<string, 0 | 1 | 2>, w: { cost: number; breadth: number }): number {
  const sec = sectorOf(sector)
  const members = [{ id: 'founder', founder: true, skills: founder }, ...ids.map(id => ({ id, founder: false, skills: estimateSkills(config.seed, id, level[id] ?? 0) }))]
  const alloc = suggestAlloc({ sector }, members)
  let score = 0
  for (const role of ROLES) {
    let p = 0
    for (const m of members) p += ((m.founder ? 4 : 5) * alloc[m.id][role] * roleSkill(m.skills, sector, role)) / 10000
    const need = sec.roleNeed[role]
    score += Math.min(role === 'build' ? 1.3 : 1.05, p / need) * (role === 'build' ? 2.7 : role === 'sell' ? 1.3 : role === 'deliver' ? (sec.model === 'contract' ? 1.1 : 0.3) : role === 'secure' ? (sector === 'gov' ? 1.4 : 0.8) : role === 'care' ? (sector === 'consumer' ? 1.1 : 0.5) : 0.45) * w.breadth
  }
  const cs = ids.map(id => resolveCandidate(id)!)
  score -= cs.reduce((a, c) => a + c.salary, 0) * w.cost
  score -= cs.reduce((a, c) => a + c.setup, 0) * 0.05
  score += cs.filter(c => c.grade === 'fit').length * 0.08
  return score
}

/** 숙련 봇의 팀 평가: 파는 힘·만드는 힘·납품하는 힘 가운데 가장 좁은 곳이 매출을 정한다고 보고 월 손익을 어림한다. */
function expertValue(config: GameConfig, sector: SectorId, ids: string[], founder: SkillVec, level: Record<string, 0 | 1 | 2>, caution: number): number {
  const sec = sectorOf(sector)
  const members = [{ id: 'founder', founder: true, skills: founder }, ...ids.map(id => ({ id, founder: false, skills: estimateSkills(config.seed, id, level[id] ?? 0) }))]
  const rn = sec.roleNeed
  const saas = sec.model === 'saas'
  const alloc = suggestAlloc({ sector }, members, saas ? undefined : { build: rn.build * 0.95, sell: rn.sell * 0.95, deliver: rn.deliver * 0.8, secure: rn.secure * (sector === 'gov' ? 1.05 : 0.72), care: rn.care * 0.62, finance: rn.finance * 0.65 })
  const pw = Object.fromEntries(ROLES.map(role => [role, members.reduce((a, m) => a + ((m.founder ? 4 : 5) * 0.94 * alloc[m.id][role] * roleSkill(m.skills, sector, role)) / 10000, 0)])) as RoleAlloc
  const cs = ids.map(id => resolveCandidate(id)!)
  const wage = cs.reduce((a, c) => a + c.salary, 0)
  const cov = (role: Role, k = 1) => Math.min(1, pw[role] / (rn[role] * k))
  const setup = cs.reduce((a, c) => a + c.setup, 0)
  if (saas) return 640 * cov('sell', 0.85) + 420 * cov('care', 0.7) + 760 * Math.min(1.25, pw.build / 4.2) + 160 * cov('secure', 0.7) - wage * 1.12 * (1 + caution) - setup * 24
  const dom = members.reduce((a, m) => Math.max(a, m.skills.DOMAIN), 0)
  const cs1 = cov('sell', 0.92)
  const amount = sec.amount[0] + (sec.amount[1] - sec.amount[0]) * 0.44
  const sales = sec.leadBase * 1.45 * (0.46 + 0.7 * cs1) * (0.1 + 0.3 * cs1 + 0.1 + 0.08 * (dom / 100)) * 1.15 * amount
  const build = ((pw.build * 0.55) / (sec.workBuild * 0.86)) * 1000
  const deliver = ((pw.deliver * 0.92) / sec.workDeliver) * 1000
  const lo = Math.min(sales, build, deliver), hi = (sales + build + deliver) / 3
  const gate = Math.min(1, 0.35 + 0.8 * cov('secure', sector === 'gov' ? 0.95 : 0.55))
  const rev = (lo * 0.8 + hi * 0.2) * gate
  return rev * (1 - (sec.direct[0] + sec.direct[1]) / 2) + 90 * cov('finance', 0.6) + 60 * cov('care', 0.6) - wage * 1.12 * (1 + caution) - setup * 24
}

function combos(ids: string[], sizes: number[]): string[][] {
  const out: string[][] = []
  const rec = (start: number, cur: string[], k: number) => {
    if (cur.length === k) { out.push(cur.slice()); return }
    for (let i = start; i < ids.length; i++) { cur.push(ids[i]); rec(i + 1, cur, k); cur.pop() }
  }
  for (const k of sizes) rec(0, [], k)
  return out
}

export function policySetup(id: PolicyId, config: GameConfig, sector: SectorId): SetupPlan {
  const sec = sectorOf(sector)
  const context = sec.contexts[Math.floor(r(config, 'ctx') * sec.contexts.length)]
  const deck = dealDeck(config, context).ids
  const preset = SCENARIO.founderPresets
  const base = SCENARIO.founderBase as SkillVec
  const side: SideKind = id === 'random' ? (['none', 'education', 'diagnosis', 'consulting'] as SideKind[])[Math.floor(r(config, 'side') * 4)] : id === 'vc' || id === 'growth' ? 'none' : id === 'service' ? 'consulting' : sector === 'consumer' ? 'education' : 'diagnosis'
  const pts = id === 'random' ? preset[Math.floor(r(config, 'pre') * 4)].points : (preset.find(p => p.id === (sector === 'consumer' ? 'seller' : id === 'bootstrap' ? 'cfo' : 'seller'))!.points)
  const founder = founderSkills(base, pts, SCENARIO.founderPoints.cap)
  const maxPay = config.capital <= 3000 ? 760 : config.capital <= 10000 ? (id === 'specialist' ? 1900 : id === 'growth' ? 1900 : id === 'balanced' ? 1250 : 1500) : 2300
  let hires: string[]
  const level: Record<string, 0 | 1 | 2> = {}
  let interviews: string[] = [], samples: string[] = []
  if (id === 'random') {
    const n = 2 + Math.floor(r(config, 'n') * 3)
    hires = deck.map((d, i) => ({ d, k: r(config, 'pick', i) })).sort((a, b) => a.k - b.k).slice(0, n).map(x => x.d)
  } else {
    const keys = sec.keySkills
    const rank = deck.slice().sort((a, b) => keys.reduce((v, k) => v + skillRange(config.seed, b, k, 0).mid - skillRange(config.seed, a, k, 0).mid, 0))
    interviews = rank.slice(0, 3)
    samples = rank.slice(0, 2)
    for (const x of interviews) level[x] = 1
    for (const x of samples) level[x] = 2
    const w = id === 'specialist' ? { cost: 0.0003, breadth: 1 } : id === 'growth' || id === 'vc' ? { cost: 0.0006, breadth: 1 } : id === 'bootstrap' ? { cost: 0.0022, breadth: 1 } : id === 'expert' ? { cost: 0.00165, breadth: 1 } : { cost: 0.0016, breadth: 0.95 }
    const sizes = id === 'growth' ? [3, 4] : id === 'bootstrap' ? [2] : [2, 3]
    let best = -Infinity
    hires = deck.slice(0, 2)
    for (const c of combos(deck, sizes)) {
      if (c.reduce((a, x) => a + resolveCandidate(x)!.salary, 0) > maxPay) continue
      const v = id === 'expert' || id === 'bootstrap' ? expertValue(config, sector, c, founder, level, id === 'bootstrap' ? 0.5 : 0.3) : teamValue(config, sector, c, founder, level, w) + (id === 'balanced' ? r(config, 'noise', c.join()) * 0.35 : 0)
      if (v > best) { best = v; hires = c }
    }
  }
  const members = [{ id: 'founder', founder: true, skills: founder }, ...hires.map(h => ({ id: h, founder: false, skills: estimateSkills(config.seed, h, level[h] ?? 0) }))]
  const alloc = suggestAlloc({ sector }, members)
  return {
    companyName: '시험회사', sector, context, founderPoints: pts, founderPay: 250, interviews, samples, rerolls: 0,
    hires: hires.map(h => ({ id: h, offer: 'standard' as const })), alloc, priority: id === 'service' ? 'delivery' : id === 'vc' ? 'product' : 'balanced', side, ad: 0,
    applyLoan: id === 'random' ? r(config, 'loan') < 0.6 : id !== 'bootstrap',
  }
}

const load = (s: GameState) => capacityLoad(s, teamMetrics(s)).months
/** 사건별 우선 선택 (숙련 봇). 상태를 보고 현금이 급하면 현금 쪽으로 기운다. doubt는 모임에서 만난 사람의 수상한 단서 수다. */
function smartChoice(s: GameState, id: string, tight: boolean, doubt?: number): string | undefined {
  if (doubt !== undefined) return doubt === 0 || (doubt === 1 && !tight) ? 'trust' : doubt < 3 && !tight ? 'check' : 'pass'
  const saas = sectorOf(s.sector).model === 'saas'
  const map: Record<string, string> = {
    E01: saas ? 'cut' : 'keep', E02: saas ? 'alt' : 'hold', E03: 'niche', E04: 'small', E05: 'local', E06: 'plan', E07: s.paidWins >= 3 || s.saas.paid > 200 ? 'ir' : 'focus', E08: tight ? 'prepay' : 'keep', E09: 'special',
    E10: s.product.secure > 34 ? 'onprem' : 'review', E11: tight ? 'side' : 'docs', E12: 'amend', E13: 'synth', E14: 'fix', E15: 'audit', E16: tight ? 'advance' : 'split', E17: 'paid', E18: 'root', E19: tight ? 'claim' : 'split', E20: 'lock',
    E21: saas ? 'queue' : 'ignore', E22: tight ? 'write' : 'go', E23: tight || s.turn < 14 ? 'take' : 'survey', E24: tight ? 'once' : 'contract', E25: 'rest', E26: 'cover', E27: 'standard', E28: 'mentor', E29: 'meet', E30: 'module',
    E31: tight ? 'terms' : 'decline', E32: 'small', E33: 'reuse', E34: 'retain', E35: s.docs > 40 ? 'invest' : 'partial', E36: 'decline',
    C01: tight ? 'pass' : 'go', C02: s.docs > 38 ? 'rush' : 'pass', C03: tight ? 'pass' : (s.months.slice(-3).reduce((a, m) => a + m.directCost, 0) / 3) * 12 * 0.16 > 600 ? 'year' : 'pass', C04: 'pass', C05: capacityLoad(s, teamMetrics(s)).months > 2.5 ? 'pass' : 'fit', C06: 'tiny', C07: s.clarity > 50 ? 'go' : 'pass', C08: s.docs > 40 ? 'self' : 'pass', C09: capacityLoad(s, teamMetrics(s)).months > 3 ? 'pass' : tight ? 'take' : 'half',
    B01: tight ? 'self' : 'fix', B02: 'visit', B03: 'move', B04: s.docs > 55 ? 'paper' : 'meet', B05: 'own', B06: tight ? 'early' : 'call', B07: tight ? 'small' : 'move', B08: 'rest', B09: teamMetrics(s).coverage.finance > 60 ? 'argue' : 'pay',
    C10: load(s) > 2.5 ? 'pass' : s.clarity > 58 ? 'all' : 'part', C11: 'cap', C12: tight ? 'page' : s.reputation > 20 ? 'ad' : 'page', C13: s.docs > 42 && !tight ? 'go' : 'lite', C14: tight ? 'draft' : 'bet', C15: tight ? 'one' : 'two',
    B10: tight ? 'change' : 'pro', B11: tight ? 'redo' : 'lab', B12: s.docs > 40 || tight ? 'appeal' : 'other', B13: tight ? 'cafe' : 'new', B14: 'tell', B15: tight ? 'self' : 'new',
    M1: tight ? 'home' : 'go', M2: tight ? 'home' : 'go', M3: tight ? 'home' : 'go', M4: tight ? 'home' : 'go', M5: tight ? 'home' : 'go',
    E37: 'home', E38: tight ? 'home' : 'lunch', E39: tight ? 'cafe' : 'new', E40: 'online', E41: 'rule', E42: 'help', E43: 'case', E44: 'rule', E45: s.docs > 45 ? 'report' : 'list',
    W1: saas || tight ? 'match' : 'hold', W2: tight ? 'grow' : 'bonus', W3: tight ? 'avoid' : 'audit', W4: saas ? 'keep' : 'cut', W5: tight ? 'deep' : 'jump',
  }
  return map[id]
}

/** 폭풍, 비법, 맞대결, 기세를 다루는 솜씨. 숙련 봇도 숨은 값은 보지 않고, 손으로 겨루는 점수만 사람마다 다르다고 본다. */
function boldMoves(id: PolicyId, s: GameState, b: MonthBrief, plan: MonthPlan, tight: boolean, months: number, expert: boolean, rnd: (...k: (string | number)[]) => number): void {
  if (!b.bold) return
  const wild = id === 'random', hand = (k: string) => Math.round(wild ? 20 + 60 * rnd('hand', k) : expert ? 62 + 30 * rnd('hand', k) : 45 + 35 * rnd('hand', k))
  for (const e of b.events) {
    if (e.def.twist) plan.events![e.id] = wild ? e.def.choices[Math.floor(rnd('stance') * 3)].id : months < 4 || tight ? 'guard' : expert && months > 8 ? 'bet' : 'hold'
    if (e.def.rope) plan.events![e.id] = wild ? e.def.choices[Math.floor(rnd('rope') * 4)].id : s.product.modules > 45 && !b.crisis ? 'sell' : b.crisis && b.crisis.owed > fixedCosts(s).total ? 'rival' : 'prepay'
  }
  if (b.draft) plan.relic = wild ? b.draft[Math.floor(rnd('relic') * b.draft.length)] : expert ? b.draft.slice().sort((x, y) => worth(s, y, tight) - worth(s, x, tight))[0] : pickRelic(s, b.draft)
  if (b.duel && (wild || expert || rnd('duel') < 0.6)) plan.play = { [b.duel.id]: hand('duel') }
  if (b.stand) plan.stand = { how: wild ? b.stand.ways[Math.floor(rnd('way') * 3)].def.id : b.stand.ways.slice().sort((x, y) => y.bonus - x.bonus)[0].def.id, score: hand('stand') }
  for (const o of b.offers) if (plan.offers?.[o.id] && plan.offers[o.id] !== 'decline') {
    const k = wild ? Math.floor(rnd('hag', o.id) * 6) : expert ? (tight ? 1 : 2) : rnd('hag', o.id) < 0.4 ? 1 : 0
    if (k) plan.haggle = { ...plan.haggle, [o.id]: k }
  }
  if (b.ult) {
    const blows = b.events.filter(e => e.def.flash === 'blow' && !e.noop).length, soon = receivableOf(s)
    plan.ult = wild ? (['push', 'collect', 'dodge'] as const)[Math.floor(rnd('ult') * 3)] : tight && soon > fixedCosts(s).total * 0.7 ? 'collect' : blows ? 'dodge' : expert && b.storm === null && s.turn % 12 < 8 && !tight ? undefined : 'push'
  }
}
/** 숙련 봇이 비법을 고르는 기준: 지금 모자란 것과 한 벌 */
function worth(s: GameState, id: string, tight: boolean): number {
  const r = relicOf(id)!, saas = sectorOf(s.sector).model === 'saas', n = suitCount(s, r.suit)
  const base: Partial<Record<string, number>> = { K12: 5, K18: 4.4, K23: 2.2, K05: 2.4, K04: tight ? 3.4 : 2.8, K16: 3.4, K03: saas ? 2 : 3, K20: 2.9, K19: 2.6, K22: saas ? 3 : 2.2, K06: 3.4, K09: 1.6, K24: 2.4, K01: 2 }
  return (base[id] ?? 1.8) + (n === 2 ? 2 : n === 1 ? 0.6 : 0)
}

export function policyMonth(id: PolicyId, s: GameState): MonthPlan {
  const t = s.turn + 1
  const c = s.config
  const b = monthBrief(s)
  const plan: MonthPlan = { month: t, events: {}, offers: {}, seen: b.offers.map(o => o.id) }
  const rnd = (...k: (string | number)[]) => r(c, t, ...k)
  if (id === 'random') {
    for (const e of b.events) if (!e.noop) plan.events![e.id] = e.def.choices[Math.floor(rnd('ev', e.id) * e.def.choices.length)].id
    for (const o of b.offers) plan.offers![o.id] = (['sign', 'sign', 'advance', 'descope', 'decline'] as OfferDecision[])[Math.floor(rnd('of', o.id) * 5)]
    plan.focus = (['none', 'interview', 'quality', 'sales', 'docs', 'ship'] as Focus[])[Math.floor(rnd('focus') * 6)]
    if (rnd('mode') < 0.12) plan.workMode = 'crunch'
    else if (rnd('mode') < 0.24) plan.workMode = 'rest'
    if (b.release && rnd('rel') < 0.7) plan.release = b.release.ready ? 'launch' : 'beta'
    if (b.hireOpen && rnd('hire') < 0.12 && s.pool.length) plan.hires = [{ id: s.pool[Math.floor(rnd('who') * s.pool.length)].id, offer: 'standard' }]
    if (!b.loan && rnd('loan') < 0.08) plan.applyLoan = true
    if (!b.pitch && rnd('pitch') < 0.1) plan.pitch = true
    if (b.term) plan.term = rnd('term') < 0.6 ? 'accept' : 'decline'
    if (b.crisis) plan.crisis = (['factoring', 'bridge', 'cut'] as CrisisAction[]).filter(a => rnd('cr', a) < 0.5)
    if (b.raiseDue) plan.raise = ([0, 3, 6] as const)[Math.floor(rnd('raise') * 3)]
    if (b.move) plan.move = Object.fromEntries(b.move.items.map(i => [i.id, (['wish', 'need', 'stay'] as const)[Math.floor(rnd('move', i.id) * 3)]]))
    if (b.hr) plan.hr = Object.fromEntries(b.hr.items.map(i => [i.id, HR_PICKS[Math.floor(rnd('hr', i.id) * 4)]]))
    boldMoves(id, s, b, plan, false, 5, false, rnd)
    return plan
  }

  const expert = id === 'expert' || id === 'bootstrap' || id === 'vc' || id === 'growth' || id === 'service'
  const f = fixedCosts(s, t)
  const fc = forecast(s, 5)
  const tight = fc.minSafe.safe < f.total * 0.6 || available(s) < f.total * 2.4
  const m = teamMetrics(s, t)
  const load = capacityLoad(s, m).months
  const saas = sectorOf(s.sector).model === 'saas'

  for (const e of b.events) if (!e.noop) {
    if (e.id === 'E36') {
      // 숙련 봇도 오래 버티는 쪽을 고르되, 현금이 말랐을 때만 매각한다
      plan.events![e.id] = tight && (e.price ?? 0) > 6000 ? 'accept' : 'decline'
    } else plan.events![e.id] = expert ? smartChoice(s, e.id, tight, e.doubt) ?? e.def.def : rnd('ev', e.id) < 0.55 ? smartChoice(s, e.id, tight, e.doubt) ?? e.def.def : e.def.def
  }
  const work = s.contracts.filter(x => x.stage === 'signed' || x.stage === 'review')
  for (const o of b.offers) {
    const heavy = load > (expert ? 3.4 : 5)
    const upfront = o.amount * o.directRate * (s.sector === 'mfg' ? 0.5 : 0.3)
    const danger = upfront > available(s) - f.total * 1.6
    const unsafe = s.sector === 'gov' && o.needSecure > s.product.secure + 14 && !tight
    if ((heavy && work.length >= 2) || (expert && unsafe)) plan.offers![o.id] = id === 'service' ? 'descope' : 'decline'
    else if (expert && (tight || danger || o.advancePct === 0)) plan.offers![o.id] = 'advance'
    else plan.offers![o.id] = expert ? (o.advancePct < 30 ? 'advance' : 'sign') : tight ? 'advance' : 'sign'
  }
  // 역할 재배분: 신중 봇은 석 달에 한 번, 숙련 봇은 부족이 보일 때
  const weak = ROLES.some(x => m.coverage[x] < 48 && m.need[x] > 0.5)
  if ((expert && (t % 2 === 1 || weak)) || (!expert && t % 4 === 1)) {
    const need: Partial<Record<Role, number>> = { ...m.need }
    if (expert) {
      need.sell = (need.sell ?? 1) * (load > 4 ? 0.7 : 1.12)
      need.deliver = (need.deliver ?? 1) * 1.1
      need.secure = (need.secure ?? 1) * (s.sector === 'gov' && s.product.secure < 62 ? 1.5 : 1.1)
      need.build = Math.max(need.build ?? 1, sectorOf(s.sector).roleNeed.build * (s.product.released ? 0.7 : 1))
    }
    plan.alloc = suggestAlloc(s, [s.founder, ...s.staff].map(p => ({ id: p.id, founder: p.founder, skills: p.skills })), need as RoleAlloc, floorOf(s.config))
    // 인사이동으로 옮긴 자리는 석 달 동안 거두지 않는다
    for (const p of s.staff) if (p.post && t - p.post.at <= 3) delete plan.alloc[p.id]
  }
  const tired = Math.max(...[s.founder, ...s.staff].map(p => p.fatigue))
  if (expert && tired > 48) plan.workMode = 'rest'
  else if (!expert && tired > 66) plan.workMode = 'rest'
  plan.focus = expert
    ? s.evidence < sectorOf(s.sector).releaseEvidence + 8 && t < 12 ? 'interview' : !s.product.released && s.product.progress > s.product.required * 0.75 && s.product.reliability < sectorOf(s.sector).releaseReliability ? 'quality' : s.docs < 34 ? 'docs' : load < 1.6 ? 'sales' : m.qaCov < 60 ? 'quality' : 'none'
    : t < 7 ? 'interview' : t % 3 === 0 ? 'quality' : 'none'
  if (b.release?.ready) plan.release = 'launch'
  else if (b.release && saas && expert && b.release.beta && tight) plan.release = 'beta'
  plan.priority = id === 'service' ? 'delivery' : id === 'vc' ? 'product' : load > 3 ? 'delivery' : s.product.released ? 'balanced' : 'balanced'
  if (saas) {
    const rich = available(s) > f.total * 5
    plan.ad = !s.product.released ? 0 : id === 'growth' || id === 'vc' ? (rich ? 600 : 300) : expert ? (rich ? 300 : tight ? 0 : 100) : rich ? 100 : 0
    if (s.product.released && expert && t % 6 === 0) plan.price = s.fit > 58 ? 4 : 3
    if (s.saas.paid > 420 && s.policies.side !== 'none') plan.side = 'none'
  } else if (expert && s.policies.side !== 'none' && id !== 'service' && work.length >= 3 && !tight) plan.side = 'none'
  else if (expert && s.policies.side === 'none' && tight && id !== 'vc') plan.side = 'diagnosis'
  if (!b.loan && id !== 'bootstrap' && (tight || (expert && t < 10 && !s.loans.length))) plan.applyLoan = true
  if (!b.pitch && (id === 'vc' || id === 'growth' || (id === 'balanced' && saas && s.market.funding > 40) || (id === 'expert' && (saas ? s.market.funding > 38 : s.paidWins >= 3 && (tight || s.market.funding > 55))))) plan.pitch = true
  if (b.term) plan.term = id === 'bootstrap' || id === 'service' ? 'decline' : 'accept'
  if (b.raiseDue) plan.raise = tight ? 0 : 3
  if (b.hr && (expert || rnd('hr') < 0.55)) plan.hr = suggestHr(s, b.hr)
  if (b.move && (expert || rnd('move') < 0.55)) plan.move = suggestMoves(s, b.move)
  if (b.pivots.length && !tight) plan.pivot = expert ? b.pivots[0] : undefined
  // 채용: 여유 현금과 일감이 함께 있을 때만
  const months = available(s) / Math.max(1, f.total)
  const net = s.months.slice(-3).reduce((a, x) => a + x.opNet, 0)
  const wantHire = id === 'growth' || id === 'vc' ? months > 5 && s.staff.length < 8 : id === 'expert' || id === 'service' ? months > 6 && net > -f.total * 0.6 && (load > 2.6 || (saas && s.product.released)) && s.staff.length < 6 : id === 'balanced' ? months > 9 && load > 3 && s.staff.length < 5 : months > 7 && load > 3.5 && s.staff.length < 4
  if (b.hireOpen && wantHire) {
    if (s.pool.length === 0) plan.postJob = true
    else {
      const need = m.need, cov = m.coverage
      const weakest = ROLES.slice().sort((x, y) => cov[x] / 100 - need[x] * 0.05 - (cov[y] / 100 - need[y] * 0.05))[0]
      const best = s.pool.map(p => ({ id: p.id, v: roleSkill(estimateSkills(c.seed, p.id, 1), s.sector, load > 3 ? 'build' : weakest) - resolveCandidate(p.id)!.salary * 0.06 })).sort((x, y) => y.v - x.v)[0]
      if (best && best.v > 34) plan.hires = [{ id: best.id, offer: 'standard' }]
      else plan.postJob = true
    }
  }
  if (b.crisis) {
    plan.crisis = []
    if (receivableOf(s) > b.crisis.owed * 0.6) plan.crisis.push('factoring')
    if (!s.flags.bridge && (plan.crisis.length === 0 || expert)) plan.crisis.push('bridge')
    plan.crisis.push('cut')
  }
  // 인력 축소: 오래 적자이고 현금이 두 달치 아래면 가장 덜 쓰이는 사람부터
  if (expert && id !== 'growth' && s.staff.length > 2 && months < 2 && net < 0 && receivableOf(s) < f.total && t > 6) {
    const worst = s.staff.slice().sort((x, y) => y.salary - x.salary)[0]
    plan.letGo = [worst.id]
  }
  boldMoves(id, s, b, plan, tight, months, expert, rnd)
  if (expert && months < 1.8 && f.founder > 150) plan.founderPay = 150
  if (expert && months > 5 && f.founder < 250) plan.founderPay = 250
  return plan
}

export const sectorForSeed = (i: number): SectorId => SECTORS[i % SECTORS.length].id
export { clamp }
