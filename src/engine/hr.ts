import { COEF, HR_MONTHS } from './data'
import { type Book, available, fixedCosts } from './economy'
import { mainSkill } from './events'
import { log } from './log'
import { marketSeedOf, scheduleOf } from './market'
import { hookOf } from './relic'
import { PREVIEW, clamp, roundTo, u } from './rng'
import { inWork, roleSkill, teamMetrics } from './team'
import { ROLES, type GameState, type HrPick, type MonthPlan, type Person, type Role } from './types'
import { isOld } from './version'

/** 인사 시즌에 한 사람에게 줄 수 있는 것과 그 값. leave는 스카우트 제의를 받은 사람이 이번 달에 옮길 확률이다. */
export interface HrOption { ok: boolean; why?: string; /** 이번 달에 드는 돈 */ cost: number; /** 앞으로의 월급 */ pay: number; leave: number }
export interface HrItem {
  id: string; alias: string; job: string; months: number
  /** 가장 많은 시간을 쓰는 역할과, 그 역할의 힘 가운데 이 사람의 몫(%) */
  role: Role; part: number
  /** 다른 회사가 부른 월급. 제의가 없으면 0 */
  scout: number
  /** 떠나면 주어야 하는 퇴직 정산 */
  settle: number
  picks: Record<HrPick, HrOption>
}
export interface HrSeason { items: HrItem[] }
export const HR_PICKS: HrPick[] = ['promote', 'bonus', 'train', 'keep']
/** 스스로 떠나는 사람에게 주는 퇴직 정산. more는 떠나는 날까지 더 채울 달수 */
export const settleOf = (p: Person, more = 0) => Math.round(p.salary * Math.min(1, (p.tenure + more) / 12))
/** 스카우트 제의를 받은 사람이 떠날 확률. 모두의 급여를 올리면 내려가고, 동결하면 오른다. 비법으로 아무도 떠나지 않게 했으면 늘 0이다. 화면과 엔진이 같은 값을 쓴다. */
export const leaveOf = (i: HrItem, x: HrPick, raise: number = 3) => (i.scout && i.picks[x].leave > 0 ? clamp(i.picks[x].leave + (i.months >= 6 ? (raise === 6 ? -1 : raise === 0 ? 1 : 0) * COEF.hr.leave.raise : 0), 0.02, 0.8) : 0)

/** 올해가 인재 쟁탈전의 해인가. 그해에는 스카우트 전화가 더 많이 온다. */
const warYear = (s: GameState, t: number) => scheduleOf(s.config)[Math.floor((t - 1) / 12) * 12 + 1] === 'W2'
const topSkill = (p: Person) => Math.max(...Object.values(p.skills))

/** 인사 시즌의 안건. 누구에게 스카우트 제의가 왔는지는 시드, 시장, 그 사람의 역량과 의욕으로 정해진다. */
export function hrOf(s: GameState, t = s.turn + 1): HrSeason | null {
  if (!HR_MONTHS.includes(t) || !s.staff.length || s.config.fixture || s.phase === 'ended') return null
  const k = COEF.hr, seed = marketSeedOf(s.config), m = teamMetrics(s, t), war = warYear(s, t) ? k.scout.war : 0
  const call = s.staff.map(p => ({ id: p.id, r: u(seed, 'hr', t, 'scout', p.id), p: p.tenure < k.scout.tenure || p.away > 0 ? 0 : clamp(k.scout.base + (s.market.labor - 50) * k.scout.labor + (topSkill(p) >= 82 ? k.scout.star : 0) + (p.morale < 55 ? k.scout.low : 0) + war, 0.05, k.scout.max) }))
    .filter(x => x.r < x.p).sort((a, b) => a.r / a.p - b.r / b.p).slice(0, k.scout.most).map(x => x.id)
  return {
    items: s.staff.map(p => {
      const role = ROLES.slice().sort((a, b) => p.alloc[b] - p.alloc[a])[0], mine = (m.effort[p.id].total * (1 - m.overhead) * p.alloc[role] * roleSkill(p.skills, s.sector, role)) / 10000
      const scout = call.includes(p.id) ? roundTo(p.salary * (1.12 + 0.12 * u(seed, 'hr', t, 'price', p.id)), 5) : 0
      const leave = (x: HrPick) => (scout && !hookOf(s, 'stay') ? clamp(k.leave[x] + (60 - p.morale) * 0.004 - (p.equityBp ? 0.1 : 0), 0.02, 0.8) : 0)
      const why = p.lead ? '이미 팀장입니다' : p.tenure < k.promote.tenure ? `승진은 함께한 지 ${k.promote.tenure}개월이 지나야 합니다` : undefined
      return {
        id: p.id, alias: p.alias, job: p.archetype, months: p.tenure, role, part: Math.round(clamp((100 * mine) / Math.max(0.01, m.power[role]), 0, 100)), scout, settle: settleOf(p, 1), // 이달을 채우고 떠난다
        picks: {
          promote: { ok: !why, why, cost: 0, pay: Math.round((p.salary * (1 + k.promote.pay)) / 5) * 5, leave: leave('promote') },
          bonus: { ok: true, cost: Math.round(p.salary * k.bonus.months), pay: p.salary, leave: leave('bonus') },
          train: { ok: true, cost: k.train.cost, pay: p.salary, leave: leave('train') },
          keep: { ok: true, cost: 0, pay: p.salary, leave: leave('keep') },
        },
      }
    }),
  }
}

/** 화면의 '추천대로'와 봇이 함께 쓰는 기준. 붙잡아야 할 사람부터, 통장이 버티는 만큼만 쓴다. */
export function suggestHr(s: GameState, hr: HrSeason): Record<string, HrPick> {
  const f = fixedCosts(s).total, out: Record<string, HrPick> = {}
  let cash = available(s), led = false
  const byPart = hr.items.slice().sort((a, b) => Number(b.scout > 0) - Number(a.scout > 0) || b.part - a.part)
  for (const i of byPart) {
    const spare = (cost: number, months: number) => cash - cost > f * months
    let x: HrPick = 'keep'
    // 떠나면 정산도 나가고 자리도 빈다. 월급 8%는 그보다 싸다.
    if (i.scout) x = i.picks.promote.ok && !led ? 'promote' : spare(i.picks.bonus.cost, 1.2) ? 'bonus' : spare(i.picks.train.cost, 0.8) ? 'train' : 'keep'
    else if (i.picks.promote.ok && !led && !hr.items.some(q => q.scout && q.picks.promote.ok) && s.staff.length >= 3 && spare(0, 6)) x = 'promote'
    else if (spare(i.picks.train.cost, 5)) x = 'train'
    if (x === 'promote') led = true
    cash -= i.picks[x].cost
    out[i.id] = x
  }
  return out
}

/** 떠난 사람의 몫만큼 일감과 문서가 흔들린다. 문서가 좋을수록 덜 흔들린다. */
export function removePerson(s: GameState, p: Person, t: number, reason: string) {
  s.staff = s.staff.filter(x => x.id !== p.id)
  s.alumni.push({ id: p.id, alias: p.alias, left: t, reason })
  const k = (s.activeSynergies.includes('S18') ? 0.5 : 1) * (s.docs < 30 ? 1.5 : 1) * clamp(1.25 - s.docs / 80, 0.25, 1.25)
  for (const c of s.contracts) if (inWork(c)) { c.buildNeed *= 1 + 0.12 * k; c.deliverNeed *= 1 + 0.12 * k }
  s.clarity = clamp(s.clarity - 6 * k, 0, 100)
  s.docs = clamp(s.docs - 4 * k, 0, 100)
  s.product.debt = clamp(s.product.debt + 4 * k, 0, 100)
}

/** 지금 맡은 일의 역량이 이미 다 찼다면 그다음으로 잘하는 것을 배운다 */
const nextSkill = (p: Person) => (Object.keys(p.skills) as (keyof Person['skills'])[]).filter(x => p.skills[x] < 95).sort((a, b) => p.skills[b] - p.skills[a])[0]
/** 인사 발령을 반영한다. 팀장은 한 시즌에 한 사람만 세운다. 실제로 적용한 선택을 돌려준다. */
export function applyHr(s: GameState, plan: MonthPlan, t: number, hr: HrSeason, book: Book, holds: Partial<Record<Role | 'all', number>>, fall: (a: string, b: string) => void): Record<string, HrPick> {
  const k = COEF.hr, done: Record<string, HrPick> = {}
  let led = false
  for (const i of hr.items) {
    const p = s.staff.find(x => x.id === i.id)
    if (!p) continue
    let x: HrPick = plan.hr?.[i.id] ?? 'keep'
    if (x === 'promote' && (led || !i.picks.promote.ok)) { fall('인사 시즌 승진', led ? '팀장은 한 시즌에 한 사람만 세울 수 있음' : i.picks.promote.why!); x = 'keep' }
    const mood = (v: number) => { p.morale = clamp(p.morale + v, 0, 100) }, up = (q: 'PM' | 'DOC', v: number) => { p.skills[q] = Math.min(95, p.skills[q] + v) }
    if (x === 'promote') { led = true; p.salary = i.picks.promote.pay; p.lead = t; mood(k.promote.morale); up('PM', k.promote.pm); up('DOC', k.promote.doc); log(s, t, 'hrPromote', 'good', { who: p.alias, pay: p.salary }) }
    else if (x === 'bonus') { book.pay({ id: `hr:${p.id}:${t}`, category: 'event', label: `${p.alias} 성과급`, amount: i.picks.bonus.cost }, 12); mood(k.bonus.morale); p.fatigue = clamp(p.fatigue + k.bonus.fatigue, 0, 100) }
    else if (x === 'train') { book.pay({ id: `hr:${p.id}:${t}`, category: 'event', label: `${p.alias} 교육`, amount: k.train.cost }, 12); holds.all = (holds.all ?? 0) + k.train.effort; mood(k.train.morale); const q = mainSkill(p) ?? (isOld(s.config) ? undefined : nextSkill(p)); if (q) p.skills[q] = Math.min(95, p.skills[q] + k.train.grow) }
    else mood(i.scout ? k.keep.scouted : k.keep.morale)
    done[i.id] = x
  }
  const n = (x: HrPick) => Object.values(done).filter(v => v === x).length
  if (n('bonus')) log(s, t, 'hrBonus', 'info', { n: n('bonus'), cost: hr.items.reduce((a, i) => a + (done[i.id] === 'bonus' ? i.picks.bonus.cost : 0), 0) })
  if (n('train')) log(s, t, 'hrTrain', 'info', { n: n('train'), cost: n('train') * k.train.cost })
  return done
}

/** 스카우트 제의를 받은 사람의 대답은 달이 끝날 때 나온다. 떠날 확률은 고를 때 화면에 보인 그대로다. */
export function scoutAnswers(s: GameState, t: number, hr: HrSeason, done: Record<string, HrPick>, book: Book, raise: number): void {
  if (s.config.marketSeed === PREVIEW && !s.config.late) return // 예행 계산은 아무도 떠나지 않는 달과 모두 떠나는 달만 본다
  const seed = marketSeedOf(s.config)
  for (const i of hr.items) {
    const p = i.scout ? s.staff.find(x => x.id === i.id) : undefined
    if (!p) continue
    const x = done[i.id] ?? 'keep', risk = hookOf(s, 'stay') ? 0 : leaveOf(i, x, raise), pct = Math.round(risk * 100) // 이번 달에 고른 세단기도 바로 듣는다
    if (s.config.late ? risk > 0 : u(seed, 'hr', t, 'leave', p.id) < risk) {
      const cost = settleOf(p)
      if (cost > 0) book.pay({ id: `settle:${p.id}:${t}`, category: 'settlement', label: `${p.alias} 퇴직 정산`, amount: cost }, 29)
      removePerson(s, p, t, 'scout')
      log(s, t, 'scouted', 'bad', { id: p.id, role: i.role, who: p.alias, job: p.archetype, pay: i.scout, p: pct, cost, pick: x }, { cash: -cost })
    } else log(s, t, 'scoutStay', 'good', { id: p.id, role: i.role, who: p.alias, pay: i.scout, p: pct, pick: x })
  }
}
