import { COEF, MOVE_MONTHS, roleWeights } from './data'
import { log } from './log'
import { marketSeedOf } from './market'
import { clamp, u } from './rng'
import { allocSum, emptyAlloc, fillIn, fresh, roleSkill, teamMetrics } from './team'
import { ROLES, type GameState, type MonthPlan, type MovePick, type Person, type Role, type RoleAlloc, type Skill, type SkillVec } from './types'
import { isOld } from './version'

/** 인사이동에서 한 사람의 자리. 지금 자리, 본인이 가 보고 싶은 자리, 회사가 비어서 부탁하는 자리 */
export interface MoveItem { id: string; alias: string; job: string; months: number; from: Role; /** 지금 역할의 힘 가운데 이 사람의 몫(%) */ part: number; wish: Role | null; need: Role | null }
export interface MoveSeason { /** 희망이나 부탁이 있어 정해야 하는 사람 */ items: MoveItem[]; /** 지금 자리에 그대로 있겠다는 사람 */ rest: string[]; /** 지금 가장 빈 자리 */ gap: { role: Role; cov: number } | null }

const mainRole = (a: RoleAlloc) => ROLES.slice().sort((x, y) => a[y] - a[x])[0]
/** 7월의 안건. 누가 어디로 가고 싶어 하는지는 시드와 그 사람의 역량으로 정해진다. */
export function movesOf(s: GameState, t = s.turn + 1): MoveSeason | null {
  if (!MOVE_MONTHS.includes(t) || isOld(s.config) || s.config.fixture || s.phase !== 'running') return null
  const k = COEF.move, seed = marketSeedOf(s.config), people = s.staff.filter(p => p.tenure >= k.tenure && p.away === 0)
  if (!people.length) return null
  const m = teamMetrics(s, t), fit = (p: Person, r: Role) => roleSkill(p.skills, s.sector, r)
  // 가장 모자란 자리는 충족률이 아니라 모자란 일의 양으로 정한다
  const short = (r: Role) => (m.need[r] * (100 - m.coverage[r])) / 100, low = ROLES.filter(r => m.coverage[r] < 70).sort((a, b) => short(b) - short(a))[0], gap = low && short(low) > 0.4 ? { role: low, cov: m.coverage[low] } : null
  // 빈자리는 그 일을 가장 잘할 두 사람에게만, 지금 자리가 그보다 넉넉할 때만 부탁한다
  const able = gap ? people.filter(p => mainRole(p.alloc) !== gap.role && fit(p, gap.role) >= 40 && m.coverage[mainRole(p.alloc)] > gap.cov + 15).sort((a, b) => fit(b, gap.role) - fit(a, gap.role)).slice(0, 2) : []
  const all = people.map((p): MoveItem => {
      const from = mainRole(p.alloc), mine = (m.effort[p.id].total * (1 - m.overhead) * p.alloc[from] * fit(p, from)) / 10000
      const next = ROLES.filter(r => r !== from && fit(p, r) >= 32).sort((a, b) => fit(p, b) - fit(p, a)), r = u(seed, 'move', t, 'which', p.id)
      const wish = u(seed, 'move', t, 'has', p.id) < k.wish ? next[r < 0.5 ? 0 : r < 0.8 ? 1 : 2] ?? next[0] ?? null : null
      return { id: p.id, alias: p.alias, job: p.archetype, months: p.tenure, from, part: Math.round(clamp((100 * mine) / Math.max(0.01, m.power[from]), 0, 100)), wish, need: able.includes(p) ? gap!.role : null }
  }), items = all.filter(i => i.wish || i.need)
  return items.length ? { gap, items, rest: all.filter(i => !i.wish && !i.need).map(i => i.alias) } : null
}
/** 고른 대로라면 옮겨 갈 자리. 옮기지 않으면 null */
export const moveTo = (i: MoveItem, x: MovePick | undefined): Role | null => (x === 'wish' ? i.wish : x === 'need' ? i.need : null)
/** 자리를 옮긴 뒤의 그 사람. 하던 일을 덜어 새 자리에 쓰고, 그 일의 역량이 늘고, 두 달 동안 손이 더디다. 결재와 화면의 미리 보기가 같은 값을 쓴다. */
export function movedPerson(p: Person, i: MoveItem, to: Role, sector: GameState['sector'], t: number, own?: RoleAlloc): Person {
  const k = COEF.move, want = to === i.wish, grow = want ? k.grow : k.sent, a = emptyAlloc(), skills = { ...p.skills }
  // 하던 일마다 같은 비율로 덜어 새 자리에 모은다
  for (const r of ROLES) if (r !== to) a[r] = Math.round((p.alloc[r] * (1 - k.share / 100)) / 5) * 5
  a[to] = allocSum(p.alloc) - allocSum(a)
  const top = (Object.entries(roleWeights(sector, to)) as [Skill, number][]).sort((x, y) => y[1] - x[1]).slice(0, 2)
  top.forEach(([q], n) => { skills[q as keyof SkillVec] = Math.max(p.skills[q], Math.min(92, p.skills[q] + grow[n])) })
  // 결재 전에 배분을 직접 고쳤다면 그대로 둔다
  return { ...p, skills, alloc: own && own[to] >= k.promise ? { ...own } : a, morale: clamp(p.morale + (want ? k.morale + (i.need === to ? k.match : 0) : k.moved), 0, 100), post: { role: to, at: t, left: k.months + k.zeal.months, want } }
}

/** 고른 대로 옮긴 뒤의 팀. 서로 돕기를 켜 두었다면 옮긴 사람이 비운 일을 남은 사람이 조금씩 나눠 맡는다. 결재와 화면의 미리 보기가 같은 값을 쓴다. */
export function movedTeam(s: GameState, v: MoveSeason, picks: Record<string, MovePick>, t = s.turn + 1, own?: Record<string, RoleAlloc>): { founder: Person; staff: Person[]; moved: { item: MoveItem; to: Role }[] } {
  const moved = v.items.flatMap(item => { const to = moveTo(item, picks[item.id]); return to && s.staff.some(p => p.id === item.id) ? [{ item, to }] : [] })
  const staff = s.staff.map(p => { const x = moved.find(q => q.item.id === p.id); return x ? movedPerson(p, x.item, x.to, s.sector, t, own?.[p.id]) : p })
  if (!moved.length || own || !s.policies.flex) return { founder: s.founder, staff, moved }
  const fill = fillIn({ ...s, staff }, t, staff.filter(p => fresh(p, t)).map(p => p.id), COEF.move.fill), give = (p: Person) => (fill[p.id] ? { ...p, alloc: fill[p.id] } : p)
  return { founder: give(s.founder), staff: staff.map(give), moved }
}

/** 얼마나 골고루 채워졌는가. 덜 찬 일일수록, 필요한 양이 많은 일일수록 크게 친다. */
function fullness(s: GameState, t: number): number {
  const m = teamMetrics(s, t), all = ROLES.reduce((a, r) => a + m.need[r], 0)
  return ROLES.reduce((a, r) => a + (0.5 / ROLES.length + (0.5 * m.need[r]) / all) * Math.sqrt(m.coverage[r] / 100), 0)
}
/** 화면의 '추천대로'와 봇, 압축 속도가 함께 쓰는 기준. 옮긴 뒤 회사의 일이 더 고르게 채워지는 자리에서만, 한 번에 절반까지 옮긴다. */
export function suggestMoves(s: GameState, v: MoveSeason, t = s.turn + 1): Record<string, MovePick> {
  const k = COEF.move, out = Object.fromEntries(v.items.map(i => [i.id, 'stay'])) as Record<string, MovePick>, most = Math.ceil(v.items.length / 2)
  // 손이 더딘 두 달은 한 해로 나누어 셈한다
  const value = (x: Record<string, MovePick>) => { const q = movedTeam(s, v, x, t); return fullness({ ...s, founder: q.founder, staff: q.staff.map(p => (p.post?.at === t ? { ...p, post: { ...p.post, left: 0 } } : p)) }, t) - q.moved.length * k.slow }
  let now = value(out)
  for (let n = 0; n < most; n++) {
    let best: { id: string; pick: MovePick; v: number } | null = null
    for (const i of v.items) if (out[i.id] === 'stay') for (const pick of ['wish', 'need'] as const) {
      if (!moveTo(i, pick) || (pick === 'need' && i.need === i.wish)) continue
      const x = value({ ...out, [i.id]: pick }) + (pick === 'wish' ? k.like : 0)
      if (x > now && (!best || x > best.v)) best = { id: i.id, pick, v: x }
    }
    if (!best) break
    out[best.id] = best.pick
    now = value(out)
  }
  return out
}

/** 한 사람만 다르게 정했을 때 충족률이 달라지는 역할들. 오르는 것과 내리는 것을, 필요한 일이 많은 역할부터 적는다. */
export function moveEffect(s: GameState, v: MoveSeason, picks: Record<string, MovePick>, id: string, pick: MovePick, t = s.turn + 1): { up: { role: Role; a: number; b: number }[]; down: { role: Role; a: number; b: number }[] } {
  const at = (x: MovePick) => { const q = movedTeam(s, v, { ...picks, [id]: x }, t); return teamMetrics({ ...s, founder: q.founder, staff: q.staff }, t) }
  const a = at('stay'), b = at(pick), by = ROLES.map(role => ({ role, a: a.coverage[role], b: b.coverage[role], w: (b.coverage[role] - a.coverage[role]) * a.need[role] })).sort((x, y) => y.w - x.w)
  return { up: by.filter(x => x.b - x.a >= 3), down: by.filter(x => x.a - x.b >= 3).reverse() }
}

/** 발령을 반영한다. 옮긴 사람은 새 자리의 일을 배우고, 두 달 동안 손이 더디다. */
export function applyMoves(s: GameState, plan: MonthPlan, t: number, v: MoveSeason, fall: (a: string, b: string) => void): void {
  let denied = 0
  for (const i of v.items) {
    const p = s.staff.find(x => x.id === i.id), x = plan.move?.[i.id] ?? 'stay'
    if (!p) continue
    if (x !== 'stay' && !moveTo(i, x)) fall('인사이동', '이 분기에서는 없는 자리')
    if (!moveTo(i, x) && i.wish) { denied++; p.morale = clamp(p.morale + COEF.move.denied, 0, 100) }
  }
  const q = movedTeam(s, v, plan.move ?? {}, t, plan.alloc)
  s.founder = q.founder
  s.staff = q.staff
  for (const { item: i, to } of q.moved) {
    s.clarity = clamp(s.clarity - 1.5, 0, 100)
    log(s, t, 'moved', to === i.wish ? 'good' : 'info', { id: i.id, who: i.alias, from: i.from, to, want: to === i.wish ? 1 : 0 })
  }
  if (denied) log(s, t, 'moveDenied', 'info', { n: denied })
}
/** 옮겨 놓고 석 달 안에 그 일을 거두면 의욕이 떨어진다. 배분을 직접 고친 달에만 본다. */
export function keepPromise(s: GameState, plan: MonthPlan, t: number): void {
  for (const p of s.staff) if (p.post && t > p.post.at && t - p.post.at <= 3 && plan.alloc?.[p.id] && p.alloc[p.post.role] < COEF.move.promise) {
    p.morale = clamp(p.morale + COEF.move.broken, 0, 100)
    log(s, t, 'moveBroken', 'warn', { who: p.alias, to: p.post.role })
    p.post = undefined
  }
}
