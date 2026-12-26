import { COEF, contextOf, roleWeights, sectorOf } from './data'
import { modMul } from './market'
import { STORM, hookOf } from './relic'
import { clamp } from './rng'
import { isStormy } from './version'
import { ROLES, type Contract, type GameState, type Person, type Role, type RoleAlloc, type Skill, type SkillVec, type WorkMode } from './types'

export const emptyAlloc = (): RoleAlloc => ({ build: 0, sell: 0, deliver: 0, secure: 0, care: 0, finance: 0 })
export const allocSum = (a: RoleAlloc) => ROLES.reduce((x, r) => x + (a[r] ?? 0), 0)

export function roleSkill(skills: SkillVec, sector: GameState['sector'], role: Role): number {
  const w = roleWeights(sector, role)
  let v = 0
  for (const k in w) v += (w as SkillVec)[k as Skill] * skills[k as Skill]
  return v
}

export const moraleFactor = (m: number) => COEF.morale.min + (COEF.morale.span * clamp(m, 0, 100)) / 100

export function rampOf(p: Person, bonus: number): number {
  if (p.founder) return 1
  const r = p.rampType === 'adaptive' ? COEF.ramp.adaptive : COEF.ramp.std
  const base = r[Math.min(p.tenure, r.length - 1)]
  return Math.min(1, base + (base < 1 ? bonus : 0))
}

/** 자리를 옮긴 사람은 두 달 동안 손이 더디고, 바라던 자리라면 그 뒤 열 달 동안 평소보다 힘을 낸다. */
export const postPace = (p: Person) => (!p.post?.left ? 1 : p.post.left > COEF.move.zeal.months ? COEF.move.pace : p.post.want ? 1 + COEF.move.zeal.up : 1)
export interface EffortPart { base: number; ramp: number; fatigue: number; morale: number; mode: number; setup: number; focus: number; total: number }

export function effortOf(p: Person, mode: WorkMode, rampBonus = 0): EffortPart {
  const base = p.founder ? COEF.effort.founder : COEF.effort.staff
  const ramp = rampOf(p, rampBonus) * postPace(p)
  const fatigue = 1 - clamp(p.fatigue, 0, 100) / COEF.fatigue.divisor
  const morale = moraleFactor(p.morale)
  const modeK = mode === 'crunch' ? COEF.effort.crunch : mode === 'rest' ? COEF.effort.rest : 1
  const used = ROLES.filter(r => p.alloc[r] >= 8).length
  const focus = used <= 2 ? 1 : 1 - 0.04 * (used - 2) // 역할이 셋을 넘으면 전환 비용
  const setup = Math.min(p.setup, 1.6)
  const total = p.away > 0 ? 0 : Math.max(0, base * ramp * fatigue * morale * modeK * focus - setup)
  return { base, ramp, fatigue, morale, mode: modeK, setup, focus, total }
}

export interface TeamMetrics {
  people: Person[]
  n: number
  effort: Record<string, EffortPart>
  roleEffort: RoleAlloc
  power: RoleAlloc
  need: RoleAlloc
  coverage: RoleAlloc
  qaPower: number
  qaNeed: number
  qaCov: number
  docPower: number
  docCov: number
  pmCov: number
  domainAvg: number
  overhead: number
  total: number
  used: number
  /** 기준 이상 역량을 가진 사람이 해당 역할에 실제로 쓰는 노력 */
  line: (skill: Skill, roles: Role[], min?: number) => number
  best: (skill: Skill) => number
}

export const isMain = (c: Contract) => c.kind === 'main' || c.kind === 'repeat'
export const inWork = (c: Contract) => c.stage === 'signed' || c.stage === 'review'

export function teamMetrics(s: GameState, t = s.turn + 1, rampBonus = 0, holds: Partial<Record<Role | 'all', number>> = {}): TeamMetrics {
  const people = [s.founder, ...s.staff]
  const n = people.length
  const mode = s.policies.workMode
  const sector = sectorOf(s.sector)
  const effort: Record<string, EffortPart> = {}
  // 팀장이 있으면 서로 맞추느라 쓰는 시간이 줄어든다
  const overhead = clamp((n - 3) * 0.022 * (1.6 - s.clarity / 100), 0, 0.17) * (1 - COEF.hr.promote.overhead * Math.min(2, s.staff.filter(p => p.lead).length)) + (s.activeBottlenecks.includes('B04') ? 0.05 : 0)
  const roleEffort = emptyAlloc()
  const power = emptyAlloc()
  let total = 0, used = 0, qaPower = 0, docPower = 0, pmPower = 0, domW = 0, domV = 0
  // 비법과 총력전이 보태는 힘
  const drive = (1 + hookOf(s, 'effort')) * (s.flags.push === t ? 1 + STORM.ult.effort : 1)
  for (const p of people) {
    const e = effortOf(p, mode, rampBonus)
    effort[p.id] = e
    const avail = e.total * (1 - overhead) * drive
    total += avail
    for (const r of ROLES) {
      let x = (avail * (p.alloc[r] ?? 0)) / 100
      if (x <= 0) continue
      used += x
      if (r === 'build' && p.style === 'S1' && !s.product.released) x *= 0.95 // 검증형은 첫 출시까지 조금 느리다
      roleEffort[r] += x
      power[r] += (x * roleSkill(p.skills, s.sector, r)) / 100
      const q = r === 'secure' ? 1 : r === 'deliver' ? 0.55 : r === 'build' ? 0.15 : 0
      qaPower += (x * q * p.skills.QA) / 100
      const d = r === 'deliver' ? 0.6 : r === 'care' ? 0.5 : r === 'secure' ? 0.4 : r === 'finance' ? 0.3 : r === 'build' ? 0.12 : 0
      docPower += (x * d * p.skills.DOC) / 100
      const pm = r === 'deliver' ? 0.7 : r === 'sell' ? 0.25 : r === 'finance' ? 0.2 : 0
      pmPower += (x * pm * p.skills.PM) / 100
      if (r === 'sell' || r === 'deliver' || r === 'care') { domW += x; domV += x * p.skills.DOMAIN }
    }
  }
  // 사건·선택으로 묶인 노력 차감
  const holdAll = holds.all ?? 0
  const cutAll = holdAll > 0 ? clamp(1 - holdAll / Math.max(total, 0.1), 0.35, 1) : 1
  for (const r of ROLES) {
    const h = holds[r] ?? 0
    const cut = h > 0 ? clamp(1 - h / Math.max(roleEffort[r], 0.1), 0.2, 1) : 1
    // 담당 노력이 모자라면 나머지는 전체에서 나눠 낸다
    const rest = h > 0 ? Math.max(0, h - roleEffort[r] * 0.8) : 0
    const spill = rest > 0 ? clamp(1 - rest / Math.max(total, 0.1), 0.5, 1) : 1
    power[r] *= cut * cutAll
    roleEffort[r] *= cut * cutAll
    if (spill < 1) for (const q of ROLES) { power[q] *= spill; roleEffort[q] *= spill }
    if (r === 'secure' || r === 'deliver') { qaPower *= r === 'secure' ? 0.35 + 0.65 * cut : 0.75 + 0.25 * cut }
  }
  qaPower *= cutAll

  const work = s.contracts.filter(inWork)
  const mainWork = work.filter(isMain)
  const pace = (c: Contract, need: number, done: number) => Math.max(0, need - done) / Math.max(1, c.due - t + 1)
  const buildPace = work.reduce((a, c) => a + pace(c, c.buildNeed, c.buildDone), 0)
  const deliverPace = work.reduce((a, c) => a + pace(c, c.deliverNeed, c.deliverDone), 0)
  const openDeals = s.contracts.filter(c => c.stage === 'lead' || c.stage === 'proposal' || c.stage === 'offer').length
  const rn = sector.roleNeed
  const contractual = sector.model === 'contract'
  const need: RoleAlloc = {
    build: rn.build * (s.product.released ? 0.42 : 0.62) + buildPace,
    sell: rn.sell * (0.82 + 0.03 * Math.min(8, openDeals)),
    deliver: (contractual ? rn.deliver * 0.3 : 0.4) + deliverPace,
    secure: rn.secure * (0.72 + 0.045 * Math.min(6, mainWork.length)) * (s.product.released ? 1.05 : 0.92),
    care: rn.care * (0.62 + s.saas.paid / 520 + s.maintenance.length * 0.06),
    finance: rn.finance * (0.62 + 0.06 * (work.length + s.schedule.length) + 0.05 * Math.max(0, n - 3)),
  }
  const coverage = emptyAlloc()
  for (const r of ROLES) coverage[r] = clamp((100 * power[r]) / Math.max(0.2, need[r]), 0, 100)

  const qaNeed = 1.25 + 0.42 * Math.max(power.build, 0) + 0.3 * mainWork.length
  const docNeed = 1.95 + 0.42 * Math.max(0, n - 2) + 0.24 * mainWork.length
  const pmNeed = 0.85 + 0.28 * mainWork.length + 0.1 * n
  const line = (skill: Skill, roles: Role[], min = 65) => {
    let v = 0
    for (const p of people) {
      if (p.skills[skill] < min) continue
      const avail = effort[p.id].total * (1 - overhead) * drive
      for (const r of roles) v += (avail * (p.alloc[r] ?? 0)) / 100
    }
    return v
  }
  return {
    people, n, effort, roleEffort, power, need, coverage,
    qaPower, qaNeed, qaCov: clamp((100 * qaPower) / qaNeed, 0, 100),
    docPower, docCov: clamp((100 * docPower) / docNeed, 0, 100),
    pmCov: clamp((100 * pmPower) / pmNeed, 0, 100),
    domainAvg: domW > 0 ? domV / domW : 30,
    overhead, total, used, line,
    best: k => people.reduce((a, p) => Math.max(a, p.skills[k]), 0),
  }
}

/** 만들고 지키고 돌보는 일이 거의 비어 있는 정도(0~1). 그대로 둔 제품은 낡고, 답을 못 받은 고객은 떠난다. */
export const idleOf = (m: TeamMetrics) => clamp(1 - (0.5 * m.coverage.build + 0.25 * m.coverage.secure + 0.25 * m.coverage.care) / COEF.idle.line, 0, 1)

/** 지금 필요량 기준의 추천 배분 (만들기는 제품 단계에 맞춰 바닥을 둔다) */
export function currentNeed(s: GameState, m: TeamMetrics): RoleAlloc {
  const rn = sectorOf(s.sector).roleNeed
  // 고객이 요구하는 보안 기준에 못 미치면 보안·시험 쪽을 더 잡는다
  const gap = requiredQa(s, 0).secure - s.product.secure
  return { ...m.need, secure: m.need.secure * (gap > 0 ? 1.15 + Math.min(0.35, gap / 80) : 1), build: Math.max(m.need.build, rn.build * (s.product.released ? 0.62 : 0.92)) }
}

/** 배분 자동 보정: 어떤 역할이 60% 아래로 떨어졌을 때만, 추천 배분 쪽으로 사람당 최대 max%p 옮긴다. */
export function flexAlloc(s: GameState, t: number, max = 20): boolean {
  const m = teamMetrics(s, t)
  if (!ROLES.some(r => m.coverage[r] < 60 && m.need[r] > 0.5)) return false
  const people = [s.founder, ...s.staff], next = fillIn(s, t, people.filter(p => fresh(p, t) || byHand(p, t)).map(p => p.id), max, m)
  for (const p of people) if (next[p.id]) p.alloc = next[p.id]
  return true
}
/** 막 옮긴 사람. 석 달 동안은 그 자리를 건드리지 않는다. */
export const fresh = (p: Person, t: number) => !!p.post && t - p.post.at <= 3
/** 손으로 정한 자리. 석 달 동안은 '서로 돕기'가 되돌리지 않는다. */
export const byHand = (p: Person, t: number) => !!p.hand && t - p.hand < COEF.flex.hand
/** fixed에 든 사람은 그대로 두고, 나머지가 추천 배분 쪽으로 사람당 최대 max%p 옮긴 배분 */
export function fillIn(s: GameState, t: number, fixed: string[], max: number, m = teamMetrics(s, t)): Record<string, RoleAlloc> {
  const need = currentNeed(s, m), rest = m.people.filter(p => !fixed.includes(p.id)), out: Record<string, RoleAlloc> = {}
  for (const p of m.people) if (fixed.includes(p.id)) for (const r of ROLES) need[r] = Math.max(0.2, need[r] - (m.effort[p.id].total * (1 - m.overhead) * p.alloc[r] * roleSkill(p.skills, s.sector, r)) / 10000)
  const goal = suggestAlloc(s, rest.map(p => ({ id: p.id, founder: p.founder, skills: p.skills })), need, floorOf(s.config))
  for (const p of rest) {
    const g = goal[p.id]
    const up = ROLES.reduce((a, r) => a + Math.max(0, g[r] - p.alloc[r]), 0)
    if (up <= 0) continue
    const k = Math.min(1, max / up)
    const next = emptyAlloc()
    for (const r of ROLES) next[r] = Math.round(p.alloc[r] + (g[r] - p.alloc[r]) * k)
    const over = allocSum(next) - 100
    if (over > 0) next[ROLES.reduce((a, r) => (next[r] > next[a] ? r : a), ROLES[0])] -= over
    out[p.id] = next
  }
  return out
}

/** 배분 총합 검사: 정수, 0 이상, 합계 100 이하 */
export function validAlloc(a: unknown): a is RoleAlloc {
  if (!a || typeof a !== 'object') return false
  let sum = 0
  for (const r of ROLES) {
    const v = (a as RoleAlloc)[r]
    if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 100) return false
    sum += v
  }
  return sum <= 100
}

export const requiredQa = (s: GameState, t: number) => {
  const sec = sectorOf(s.sector), ctx = contextOf(s.context)
  return { qa: sec.acceptQa + ctx.qaAdd, secure: sec.acceptSecure + ctx.secureAdd, t }
}
export const buildMod = (s: GameState, t: number) => modMul(s, 'build', t)

/**
 * 역할 추천 배분. 각자의 역량과 역할별 필요량을 보고 10% 단위로 나눈다.
 * skillsOf는 화면에서는 추정치, 엔진 정책에서는 관찰치를 넘긴다.
 * floor를 주면 아무도 잘하지 못하는 역할도 필요량의 그만큼까지는 채운다.
 */
export function suggestAlloc(
  s: Pick<GameState, 'sector'>,
  members: { id: string; founder: boolean; skills: SkillVec }[],
  need?: Partial<RoleAlloc>,
  floor = 0,
): Record<string, RoleAlloc> {
  const sector = sectorOf(s.sector)
  // 따로 주지 않으면 '계약이 아직 없는 첫 석 달'의 필요량을 쓴다: 만들기와 고객 만나기가 먼저다.
  const rn = sector.roleNeed, saas = sector.model === 'saas'
  const early: RoleAlloc = { build: rn.build * 0.95, sell: rn.sell * (saas ? 0.62 : 0.98), deliver: saas ? 0.45 : rn.deliver * 0.42, secure: rn.secure * (sector.id === 'gov' ? 0.95 : 0.72), care: rn.care * 0.66, finance: rn.finance * 0.55 }
  const target: RoleAlloc = { ...early, ...(need ?? {}) }
  const step = 10
  const M = members.length, R = ROLES.length
  const sk = members.map(m => ROLES.map(r => roleSkill(m.skills, s.sector, r)))
  const avg = sk.map(v => v.reduce((x, y) => x + y, 0) / R)
  const unit = members.map(m => ((m.founder ? COEF.effort.founder : COEF.effort.staff) * step) / 100)
  const tgt = ROLES.map(r => Math.max(0.3, target[r]))
  const got = new Array<number>(R).fill(0)
  const grid = members.map(() => new Array<number>(R).fill(0))
  const left = new Array<number>(M).fill(100), used = new Array<number>(M).fill(0)
  for (let turn = 0; turn < M * (100 / step); turn++) {
    let best = -Infinity, bm = -1, br = 0
    for (let m = 0; m < M; m++) {
      if (left[m] < step) continue
      for (let r = 0; r < R; r++) {
        const v = sk[m][r], ratio = got[r] / tgt[r]
        const spread = grid[m][r] > 0 ? 0 : used[m] >= 3 ? 40 : used[m] === 2 ? 16 : used[m] === 1 ? 5 : 0
        // 덜 찬 역할일수록, 상대적으로 잘하는 일일수록 먼저
        const gain = v * 0.55 + (v - avg[m]) * 1.1 + (ratio < 1 ? 62 * (1 - ratio) : -46 * (ratio - 1)) - spread
        if (gain > best) { best = gain; bm = m; br = r }
      }
    }
    if (bm < 0) break
    if (grid[bm][br] === 0) used[bm]++
    grid[bm][br] += step
    left[bm] -= step
    got[br] += (unit[bm] * sk[bm][br]) / 100
  }
  // 가장 비어 있는 역할이 바닥에 닿을 때까지, 잃는 것이 가장 적은 사람의 시간을 옮긴다. 바닥의 절반도 안 찬 역할은 넉넉하지 않은 역할에서라도 덜어 온다.
  const full = (r: number, d = 0) => (got[r] + d) / tgt[r]
  for (let i = 0; floor > 0 && i < M * 5; i++) {
    const low = ROLES.reduce((a, _, r) => (full(r) < full(a) ? r : a), 0)
    if (full(low) >= floor) break
    let best = -Infinity, bm = -1, bq = 0
    for (let m = 0; m < M; m++) for (let q = 0; q < R; q++) {
      const lose = (unit[m] * sk[m][q]) / 100, gain = (unit[m] * sk[m][low]) / 100
      if (q === low || grid[m][q] < step || full(q, -lose) < Math.max(full(low) < floor / 2 ? floor / 2 : floor, full(low, gain))) continue
      const v = gain / tgt[low] - lose / tgt[q] + (grid[m][low] > 0 ? 0.04 : 0)
      if (v > best) { best = v; bm = m; bq = q }
    }
    if (bm < 0) break
    grid[bm][bq] -= step
    grid[bm][low] += step
    got[bq] -= (unit[bm] * sk[bm][bq]) / 100
    got[low] += (unit[bm] * sk[bm][low]) / 100
  }
  const out: Record<string, RoleAlloc> = {}
  members.forEach((m, i) => { out[m.id] = Object.fromEntries(ROLES.map((r, k) => [r, grid[i][k]])) as RoleAlloc })
  return out
}
/** 추천이 비워 두지 않는 바닥. 옛 판의 추천과 서로 돕기는 그때 하던 대로 둔다. */
export const floorOf = (c: GameState['config']) => (isStormy(c) && !c.fixture ? COEF.flex.floor : 0)
