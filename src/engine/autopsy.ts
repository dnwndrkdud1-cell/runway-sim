import { eventFor, eventOf } from './data'
import { dealDeck, resolveCandidate } from './candidates'
import { fixedCosts, runway } from './economy'
import { aheadOf } from './preview'
import { branch, divergence, replay, type Change, type Run } from './replay'
import { roleSkill, suggestAlloc } from './team'
import { resolveOfferName } from './names'
import { ROLE_NAMES } from './data'
import { DUELS, relicOf } from './relic'
import type { GameState, HrPick, LedgerCategory, MonthPlan, OfferDecision, Role } from './types'

/** 되감아 볼 수 있는 결정 하나와 그때 고를 수 있었던 다른 길 */
export interface DecisionPoint {
  id: string
  month: number
  kind: 'hire' | 'swap' | 'setup' | 'offer' | 'event' | 'staff' | 'fund' | 'mode' | 'pivot' | 'habit'
  title: string
  chosen: string
  alt: string
  change: Change
}
export interface Impact {
  point: DecisionPoint
  month: number
  ending: string
  survived: boolean
  finalCash: number
  minCash: number
  score: number
  /** +면 다른 길이 더 나았다 */
  gain: number
  diverge: number
  /** 두 판의 통장이 어디에서 달라졌는가 */
  why: Contrast
}
/** 같은 달까지 견준 돈의 차이. +는 바꾼 판에 돈이 더 남은 쪽이다. */
export interface CashGap { key: 'client' | 'people' | 'work' | 'office' | 'loan' | 'invest' | 'grant' | 'debt' | 'event' | 'rescue'; amount: number }
export interface Contrast {
  /** 두 판이 모두 살아 있던 마지막 달 */
  until: number
  gaps: CashGap[]
  /** 대출 심사 결과가 뒤집혔다면 그 달과 바꾼 판의 결과 */
  loan?: { month: number; got: boolean }
}
const GAP: Record<CashGap['key'], LedgerCategory[]> = {
  client: ['customer', 'advance', 'side', 'subscription', 'factoring', 'refund'], people: ['wage', 'founder', 'burden', 'onboarding', 'recruit', 'settlement'], work: ['direct', 'model'],
  office: ['rent', 'cloud', 'misc', 'ad'], loan: ['loan'], invest: ['invest'], grant: ['grant'], debt: ['interest', 'principal'], event: ['event', 'tax'], rescue: ['rescue'],
}
/** 결과가 왜 달라졌는지 장부에서 찾는다. 같은 달까지만 더해 견준다. */
export function contrast(a: GameState, b: GameState): Contrast {
  const until = Math.min(a.turn, b.turn), sum = (s: GameState) => {
    const o: Partial<Record<LedgerCategory, number>> = {}
    for (const r of s.ledger) { if (r.month > until) break; o[r.category] = (o[r.category] ?? 0) + r.in - r.out }
    return o
  }
  const x = sum(a), y = sum(b), add = (o: typeof x, k: CashGap['key']) => GAP[k].reduce((v, c) => v + (o[c] ?? 0), 0)
  const gaps = (Object.keys(GAP) as CashGap['key'][]).map(key => ({ key, amount: add(y, key) - add(x, key) })).filter(g => Math.abs(g.amount) >= 50).sort((p, q) => Math.abs(q.amount) - Math.abs(p.amount))
  const ok = (s: GameState) => s.log.find(l => l.kind === 'loanOk' && l.month <= until)?.month, m = ok(a), n = ok(b)
  return { until, gaps, ...((m === undefined) !== (n === undefined) ? { loan: { month: (n ?? m)!, got: n !== undefined } } : {}) }
}
export interface ChainStep { month: number; kind: string; p: Record<string, string | number> }
export interface Autopsy {
  worst: Impact[]
  best: Impact[]
  all: Impact[]
  chain: ChainStep[]
  luck: { runs: { month: number; survived: boolean; ending: string }[]; percentile: number; survive: number; median: number } | null
}

export const HR_LABEL: Record<HrPick, string> = { promote: '팀장으로 세웠다', bonus: '한 달 급여를 성과급으로 주었다', train: '배울 시간을 주었다', keep: '그대로 두었다' }
const OFFER_LABEL: Record<OfferDecision, string> = { sign: '제시한 조건에 서명한다', advance: '선금부터 이야기한다', descope: '범위를 줄여 서명한다', decline: '거절한다' }

export function decisionPoints(run: Run, end: GameState): DecisionPoint[] {
  const out: DecisionPoint[] = []
  const { setup, plans } = run
  for (const h of setup.hires) {
    const c = resolveCandidate(h.id)
    if (!c || !end.staff.concat().some(p => p.id === h.id) && !end.alumni.some(a => a.id === h.id)) continue
    const alloc = { ...setup.alloc }
    delete alloc[h.id]
    out.push({ id: `hire:${h.id}`, month: 0, kind: 'hire', title: `첫 팀의 ${c.archetypeName} 자리`, chosen: `월 ${c.salary}만원을 주고 처음부터 채웠다`, alt: '이 자리를 비우고 시작한다', change: { setup: { hires: setup.hires.filter(x => x.id !== h.id), alloc } } })
  }
  // 같은 책상 위에 있던 다른 이력서로 자리 하나만 바꿔 본다. 가장 비어 있던 역할을 채울 수 있는 사람부터.
  const avg = (r: Role) => end.months.reduce((a, m) => a + m.coverage[r], 0) / Math.max(1, end.months.length)
  const gaps = (['sell', 'deliver', 'secure', 'care', 'finance', 'build'] as Role[]).map(r => ({ r, v: avg(r) })).sort((a, b) => a.v - b.v).slice(0, 2)
  const used = new Set(setup.hires.map(h => h.id))
  const spare = dealDeck(run.config, setup.context).ids.filter(x => !used.has(x)).map(id => resolveCandidate(id)!)
    .map(c => ({ c, v: roleSkill(c.skills, setup.sector, gaps[0].r) + 0.5 * roleSkill(c.skills, setup.sector, gaps[1].r) - c.salary * 0.05 - c.setup * 4 })).sort((a, b) => b.v - a.v).slice(0, 3)
  for (const h of setup.hires) for (const { c } of spare) {
    const old = resolveCandidate(h.id)
    if (!old || old.archetypeId === c.archetypeId) continue // 같은 일을 하는 두 사람을 견주지 않는다
    const hires = setup.hires.map(x => (x.id === h.id ? { id: c.id, offer: 'standard' as const } : x))
    const people = [{ id: 'founder', founder: true, skills: end.founder.baseSkills }, ...hires.map(x => ({ id: x.id, founder: false, skills: resolveCandidate(x.id)!.skills }))]
    const alloc = { ...setup.alloc, [c.id]: suggestAlloc({ sector: setup.sector }, people)[c.id] }
    delete alloc[h.id]
    out.push({ id: `swap:${h.id}:${c.id}`, month: 0, kind: 'swap', title: '첫 팀의 자리 하나', chosen: `${old.archetypeName} 자리에 월 ${old.salary}만원을 썼다`, alt: `그 돈으로 ${c.archetypeName} ${c.alias}님을 뽑는다 (월 ${c.salary}만원)`, change: { setup: { hires, alloc } } })
  }
  if (end.turn >= 6) {
    if (!plans.slice(0, 5).every(p => p.focus === 'interview')) out.push({ id: 'habit:interview', month: 1, kind: 'habit', title: '첫 여섯 달의 집중', chosen: '여러 일에 나눠 썼다', alt: '고객 인터뷰에 집중한다', change: { habit: { type: 'focus', from: 1, to: 6, focus: 'interview' } } })
    const ds = plans.flatMap(p => Object.values(p.offers ?? {}))
    if (ds.filter(d => d === 'advance').length < ds.length * 0.6 && ds.length >= 2) out.push({ id: 'habit:advance', month: 1, kind: 'habit', title: '계약할 때의 습관', chosen: '제시된 지급 조건을 주로 받아들였다', alt: '모든 계약에서 선금부터 이야기한다', change: { habit: { type: 'offers', decision: 'advance' } } })
    if (end.log.some(l => l.kind === 'quit' || l.kind === 'quitWarn')) out.push({ id: 'habit:rest', month: 1, kind: 'habit', title: '쉬는 달', chosen: '따로 정하지 않았다', alt: '넉 달에 한 번 쉬는 달을 둔다', change: { habit: { type: 'rest', every: 4 } } })
    if (plans.some(p => (p.ad ?? 0) > 0) || setup.ad > 0) out.push({ id: 'habit:ad', month: 1, kind: 'habit', title: '홍보비', chosen: '여러 달 썼다', alt: '한 푼도 쓰지 않는다', change: { setup: { ad: 0 }, habit: { type: 'ad', value: 0 } } })
  }
  out.push({ id: 'loan0', month: 0, kind: 'fund', title: '시작할 때의 정책자금 신청', chosen: setup.applyLoan ? '신청했다' : '신청하지 않았다', alt: setup.applyLoan ? '신청하지 않는다' : '첫 달에 신청한다', change: { setup: { applyLoan: !setup.applyLoan } } })
  out.push({ id: 'side0', month: 0, kind: 'setup', title: '보조 상품', chosen: setup.side === 'none' ? '두지 않았다' : '처음부터 팔았다', alt: setup.side === 'none' ? '현장 진단을 함께 판다' : '본 제품에만 집중한다', change: { setup: { side: setup.side === 'none' ? 'diagnosis' : 'none' } } })
  if (setup.founderPay > 150) out.push({ id: 'pay0', month: 0, kind: 'setup', title: '대표 급여', chosen: `월 ${setup.founderPay}만원`, alt: '월 150만원으로 시작', change: { setup: { founderPay: 150 } } })
  for (const p of plans) {
    if (p.month > end.turn) break
    for (const id in p.offers ?? {}) {
      const d = p.offers![id]
      const name = resolveOfferName(end, id)
      if (!name) continue
      const alts: OfferDecision[] = d === 'decline' ? ['sign'] : d === 'sign' ? ['advance', 'decline'] : d === 'advance' ? ['decline'] : ['sign']
      for (const a of alts) out.push({ id: `offer:${p.month}:${id}:${a}`, month: p.month, kind: 'offer', title: `${name.client} 계약 ${name.amount.toLocaleString('ko-KR')}만원`, chosen: OFFER_LABEL[d], alt: OFFER_LABEL[a], change: { month: p.month, plan: { offers: { [id]: a } } } })
    }
    for (const id in p.events ?? {}) {
      const def = eventFor(id, end.sector)
      const cur = def?.choices.find(c => c.id === p.events![id])
      if (!def || !cur || !end.eventHistory.some(h => h.month === p.month && h.id === id && !h.noop)) continue
      for (const c of def.choices) if (c.id !== cur.id && c.id !== 'accept') out.push({ id: `event:${p.month}:${id}:${c.id}`, month: p.month, kind: 'event', title: def.name, chosen: p.auto ? `고르지 않아 기본값으로 넘겼다 (${cur.label})` : cur.label, alt: c.label, change: { month: p.month, plan: { events: { [id]: c.id } } } })
    }
    // 놓여 있던 다른 비법, 뒤집힌 맞대결, 부르지 않은 값
    const relic = end.log.find(l => l.month === p.month && l.kind === 'relic')
    if (relic) for (const id of String(relic.p.of ?? '').split(',')) if (id && id !== relic.p.id) out.push({ id: `relic:${p.month}:${id}`, month: p.month, kind: 'event', title: '비법 고르기', chosen: `${relic.p.name}`, alt: `${relicOf(id)!.name}`, change: { month: p.month, plan: { relic: id } } })
    for (const d of end.duels) if (d.month === p.month) out.push({ id: `duel:${p.month}`, month: p.month, kind: 'event', title: `맞대결: ${DUELS.find(x => x.id === d.id)!.name}`, chosen: d.won ? '이겼다' : '졌다', alt: d.won ? '졌다면' : '이겼다면', change: { month: p.month, plan: { play: { [d.id]: d.won ? 0 : 100 } } } })
    for (const l of end.log) if (l.month === p.month && l.kind === 'haggleLost' && l.ref) out.push({ id: `haggle:${p.month}:${l.ref}`, month: p.month, kind: 'offer', title: `${l.p.client} 계약 ${Number(l.p.amount).toLocaleString('ko-KR')}만원`, chosen: `값을 ${l.p.pct}% 더 부르다 놓쳤다`, alt: '제시한 값에 서명한다', change: { month: p.month, plan: { haggle: { [l.ref]: 0 } } } })
    for (const h of p.hires ?? []) {
      const c = resolveCandidate(h.id)
      if (c && end.log.some(l => l.month === p.month && l.kind === 'hired' && l.p.who === c.alias)) out.push({ id: `hire:${p.month}:${h.id}`, month: p.month, kind: 'staff', title: `${c.archetypeName} 추가 채용`, chosen: `월 ${c.salary}만원을 주고 뽑았다`, alt: '뽑지 않는다', change: { month: p.month, plan: { hires: [] } } })
    }
    // 스카우트 제의가 왔던 자리. 사람 이름이 아니라 맡은 일로 적는다.
    for (const id in p.hr ?? {}) {
      const l = end.log.find(x => x.month === p.month && (x.kind === 'scouted' || x.kind === 'scoutStay') && x.p.id === id)
      if (!l) continue
      const cur = p.hr![id], alt = cur === 'keep' || cur === 'train' ? 'bonus' as const : 'keep' as const
      out.push({ id: `hr:${p.month}:${id}`, month: p.month, kind: 'staff', title: `스카우트 제의를 받은 ${ROLE_NAMES[l.p.role as Role]} 자리`, chosen: HR_LABEL[cur], alt: HR_LABEL[alt], change: { month: p.month, plan: { hr: { ...p.hr, [id]: alt } } } })
    }
    // 인사이동으로 옮긴 자리도 사람이 아니라 맡은 일로 적는다
    const moved = end.log.filter(x => x.month === p.month && x.kind === 'moved')
    if (moved.length) out.push({ id: `move:${p.month}`, month: p.month, kind: 'staff', title: `${Math.ceil(p.month / 12)}년차 인사이동`, chosen: moved.map(l => `${ROLE_NAMES[l.p.from as Role]}에서 ${ROLE_NAMES[l.p.to as Role]}`).slice(0, 2).join(', ') + (moved.length > 2 ? ` 밖에 ${moved.length - 2}명` : '') + ' 자리로 옮겼다', alt: '모두 그대로 둔다', change: { month: p.month, plan: { move: {} } } })
    for (const id of p.letGo ?? []) out.push({ id: `letgo:${p.month}:${id}`, month: p.month, kind: 'staff', title: '팀원 계약 종료', chosen: '인원을 줄였다', alt: '함께 버틴다', change: { month: p.month, plan: { letGo: [] } } })
    if (p.term) out.push({ id: `term:${p.month}`, month: p.month, kind: 'fund', title: '투자 제안', chosen: p.term === 'accept' ? '받아들였다' : '거절했다', alt: p.term === 'accept' ? '거절한다' : '받아들인다', change: { month: p.month, plan: { term: p.term === 'accept' ? 'decline' : 'accept' } } })
    if (p.pivot) out.push({ id: `pivot:${p.month}`, month: p.month, kind: 'pivot', title: '사업 전환', chosen: '전환했다', alt: '하던 일을 지킨다', change: { month: p.month, plan: { pivot: undefined } } })
    if (p.workMode === 'crunch') out.push({ id: `crunch:${p.month}`, month: p.month, kind: 'mode', title: '집중 근무', chosen: '한 달 몰아서 일했다', alt: '평소대로 일한다', change: { month: p.month, plan: { workMode: 'normal' } } })
  }
  return out
}

const grade = (s: GameState) => {
  const o = s.outcome
  const dead = o?.ending === 'insolvent'
  return (o?.month ?? s.turn) * 10 + (dead ? 0 : 240) + Math.max(-150, Math.min(150, (o?.finalCash ?? 0) / 400)) + (o?.score ?? 0) * 0.12
}

/** 실제로 벌어진 일의 연결고리. 사람을 원인으로 적지 않고 돈과 일정의 흐름만 적는다. */
export function causalChain(end: GameState): ChainStep[] {
  const out: ChainStep[] = []
  const months = end.months
  const last = months[months.length - 1]
  if (!last) return out
  const crisis = end.log.find(l => l.kind === 'crisis')
  const hires = end.log.filter(l => l.kind === 'hired')
  out.push({ month: 1, kind: 'burn', p: { fixed: months[0].opOut, n: months[0].headcount } })
  const firstRev = months.find(m => m.revenue >= 200)
  const firstMain = end.log.find(l => l.kind === 'accepted' && Number(l.p.amount) >= 700)
  if (end.product.released) out.push({ month: end.product.releaseMonth, kind: end.log.some(l => l.kind === 'beta') ? 'beta' : 'release', p: {} })
  if (firstMain) {
    // 잔금이 실제로 언제, 어떻게 들어왔는지 통장에서 찾는다
    const row = end.ledger.find(r => r.id === `${firstMain.ref}:bal`), sold = row ? undefined : end.log.find(l => l.kind === 'factoring' && l.month >= firstMain.month)
    out.push({ month: firstMain.month, kind: 'firstWin', p: { client: firstMain.p.client, amount: firstMain.p.amount, how: !Number(firstMain.p.rest) ? 'pre' : row ? 'paid' : sold ? 'sold' : 'none', pay: row?.month ?? sold?.month ?? 0 } })
  }
  else if (firstRev) out.push({ month: firstRev.month, kind: 'firstRev', p: { amount: firstRev.revenue } })
  else out.push({ month: end.turn, kind: 'noRev', p: { ev: Math.round(end.evidence) } })
  for (const h of hires.slice(-2)) out.push({ month: h.month, kind: 'hire', p: h.p })
  // 벌어서가 아니라 빌리거나 투자받아 들어온 돈
  for (const kind of ['loanOk', 'bridge', 'factoring'] as const) for (const l of end.log.filter(x => x.kind === kind).slice(0, 2)) out.push({ month: l.month, kind: kind === 'loanOk' ? 'loan' : kind, p: l.p })
  for (const r of end.ledger.filter(x => x.category === 'invest' && x.month > 0).slice(0, 2)) out.push({ month: r.month, kind: 'invest', p: { amount: r.in } })
  // 매출은 났는데 현금은 줄어든 달 가운데 가장 큰 것
  const gap = months.filter(m => m.revenue > m.opOut && m.opNet < 0).sort((a, b) => b.revenue - b.opNet - (a.revenue - a.opNet))[0]
  if (gap) out.push({ month: gap.month, kind: 'gap', p: { rev: gap.revenue, net: gap.opNet, ar: gap.receivable } })
  const rework = end.log.filter(l => l.kind === 'rework')
  if (rework.length >= 2) out.push({ month: rework[0].month, kind: 'rework', p: { n: rework.length, why: String(rework[0].p.why) } })
  const broke = end.log.filter(l => l.kind === 'canceled' && Number(l.p.refund) > 0)
  if (broke.length) { const big = broke.reduce((a, l) => (Number(l.p.refund) > Number(a.p.refund) ? l : a)); out.push({ month: big.month, kind: 'broke', p: { client: big.p.client, refund: big.p.refund, n: broke.length } }) }
  for (const kind of ['betWon', 'betLost'] as const) { const l = end.log.find(x => x.kind === kind); if (l) out.push({ month: l.month, kind, p: { name: l.p.name, blow: eventOf(String(l.p.id)).flash === 'blow' ? 1 : 0 } }) }
  const scams = end.log.filter(l => l.kind === 'scammed')
  if (scams.length) { const big = scams.reduce((a, l) => (Number(l.p.loss) > Number(a.p.loss) ? l : a)); out.push({ month: big.month, kind: 'scammed', p: { name: big.p.name, loss: big.p.loss, n: scams.length, sum: scams.reduce((a, l) => a + Number(l.p.loss), 0) } }) }
  const gone = end.log.filter(l => l.kind === 'scouted')
  if (gone.length) out.push({ month: gone[0].month, kind: 'scouted', p: { n: gone.length } })
  // 살려 준 것들
  for (const l of end.log.filter(x => x.kind === 'rope').slice(0, 2)) out.push({ month: l.month, kind: 'rope', p: l.p })
  for (const l of end.log.filter(x => x.kind === 'stand')) out.push({ month: l.month, kind: 'stand', p: l.p })
  const quit = end.log.filter(l => l.kind === 'quit')
  if (quit.length) out.push({ month: quit[0].month, kind: 'quit', p: { n: quit.length, from: quit[0].month, to: quit[quit.length - 1].month, why: (['unpaid', 'fatigue', 'morale'] as const).map(w => [w, quit.filter(q => q.p.why === w).length] as const).sort((a, b) => b[1] - a[1])[0][0] } })
  // 정리하는 달에는 갚느라 통장이 얇아진다. 그것은 고비가 아니라 마무리다.
  const low = months.find(m => m.available < m.opOut * 2 && !(end.flags.windDown && m.month === end.turn))
  if (low && (!crisis || low.month < crisis.month)) out.push({ month: low.month, kind: 'low', p: { cash: low.available, burn: low.opOut } })
  if (crisis) out.push({ month: crisis.month, kind: 'crisis', p: { owed: crisis.p.owed, ar: months[crisis.month - 1]?.receivable ?? 0, next: nextReceipt(end, crisis.month) } })
  if (end.flags.insolvent) out.push({ month: end.turn, kind: 'insolvent', p: { owed: last.payable, ar: last.receivable, bk: last.backlog, lock: end.restricted } })
  else if (end.flags.windDown) out.push({ month: end.turn, kind: 'wind', p: { paid: end.ledger.reduce((a, r) => a + (r.id.startsWith('wind:') ? r.out : 0), 0), cash: last.closing } })
  else if (end.flags.acquired) out.push({ month: end.turn, kind: 'sold', p: { price: end.flags.acquired, cash: last.closing } })
  else out.push({ month: end.turn, kind: 'end', p: { cash: last.closing, rev: last.revenue } })
  return out.sort((a, b) => a.month - b.month)
}
function nextReceipt(s: GameState, month: number): number {
  const r = s.ledger.filter(x => x.month > month && x.in > 0 && ['customer', 'advance', 'subscription', 'side'].includes(x.category))[0]
  return r ? r.in : 0
}

/** 그 결정을 하던 달에 화면에 보이던 정보 */
export function knownThen(run: Run, month: number): { cash: number; fixed: number; runway: number | null; low: number; lowMonth: number } {
  const s = replay(run, Math.max(0, month - 1))
  const low = aheadOf(s, 6).reduce((a, p) => (p.base < a.base ? p : a))
  return { cash: s.cash - s.restricted, fixed: fixedCosts(s).total, runway: runway(s).months, low: low.base, lowMonth: low.month }
}

/**
 * 부검. 결정을 하나씩만 바꿔 같은 시장에서 실제로 다시 계산한다.
 * 화면이 멈추지 않도록 한 판씩 계산하고 양보하는 제너레이터로 만든다.
 */
export function* analyze(run: Run, end: GameState, opts: { max?: number; luck?: number } = {}): Generator<number, Autopsy, void> {
  const max = opts.max ?? 48, luckN = opts.luck ?? 20
  const base = grade(end)
  let points = decisionPoints(run, end)
  if (points.length > max) {
    // 시작 구성은 모두, 나머지는 금액이 크거나 끝에 가까운 결정부터
    const w = (p: DecisionPoint) => (p.month === 0 || p.kind === 'habit' ? 1000 : 0) + (p.kind === 'fund' || p.kind === 'pivot' ? 60 : p.kind === 'staff' ? 40 : p.kind === 'offer' ? 20 : 0) - Math.abs(end.turn - 8 - p.month) * (end.flags.insolvent ? 1.2 : 0.4)
    points = points.sort((a, b) => w(b) - w(a)).slice(0, max)
  }
  const total = points.length + luckN
  const all: Impact[] = []
  let done = 0
  for (const point of points) {
    const s = replay(branch(run, point.change))
    // 원래 판이 끝난 뒤로도 살아남았다면 같은 습관으로 이어 간다
    const o = finish(run, s)
    all.push({ point, month: o.turn, ending: o.outcome?.ending ?? 'running', survived: o.outcome?.ending !== 'insolvent', finalCash: o.cash, minCash: o.minCash, score: o.outcome?.score ?? 0, gain: grade(o) - base, diverge: divergence(end, o), why: contrast(end, o) })
    yield ++done / total
  }
  // 사람을 바꾸는 경우는 맨 뒤에 적는다. 한 사람을 첫째 원인으로 읽히게 하지 않는다.
  const onPeople = (i: Impact) => i.point.kind === 'hire' || i.point.kind === 'swap' || i.point.kind === 'staff'
  const byTitle = (list: Impact[]) => {
    const seen = new Set<string>()
    let staff = 0
    return list.filter(i => {
      const k = `${i.point.month}:${i.point.title}`
      if (seen.has(k) || (onPeople(i) && staff >= 1)) return false
      seen.add(k)
      if (onPeople(i)) staff++
      return true
    }).slice(0, 3).sort((a, b) => Number(onPeople(a)) - Number(onPeople(b)))
  }
  const worst = byTitle(all.filter(i => i.gain > 8 && i.diverge >= 0).sort((a, b) => b.gain - a.gain))
  const best = byTitle(all.filter(i => i.gain < -8 && i.diverge >= 0).sort((a, b) => a.gain - b.gain))
  let luck: Autopsy['luck'] = null
  if (luckN > 0) {
    const runs: { month: number; survived: boolean; ending: string }[] = []
    for (let i = 0; i < luckN; i++) {
      const r: Run = { ...run, config: { ...run.config, marketSeed: `${run.config.seed}~${i + 1}` } }
      const o = finish(r, replay(r))
      runs.push({ month: o.turn, survived: o.outcome?.ending !== 'insolvent', ending: o.outcome?.ending ?? 'running' })
      yield ++done / total
    }
    const mine = end.turn + (end.outcome?.ending !== 'insolvent' ? 100 : 0)
    const rank = runs.filter(r => r.month + (r.survived ? 100 : 0) < mine).length + runs.filter(r => r.month + (r.survived ? 100 : 0) === mine).length / 2
    luck = { runs, percentile: Math.round((100 * rank) / runs.length), survive: runs.filter(r => r.survived).length, median: runs.map(r => r.month).sort((a, b) => a - b)[runs.length >> 1] }
  }
  return { worst, best, all, chain: causalChain(end), luck }
}

/** 원래 판의 기록이 끝난 뒤에는 기본값으로 60개월까지 이어 간다. */
export function finish(run: Run, s: GameState): GameState {
  let x = s
  const lastPlan = run.plans[run.plans.length - 1]
  for (let guard = 0; x.phase !== 'ended' && guard < 60; guard++) x = tickDefault(x, lastPlan)
  return x
}

/** finish와 같지만 덧붙인 달의 계획도 남긴다. 되감기 결과를 기록으로 저장할 때 쓴다. */
export function finishFull(run: Run, s: GameState): { state: GameState; run: Run } {
  let x = s
  const plans = run.plans.slice(0, s.turn), last = run.plans[run.plans.length - 1]
  for (let guard = 0; x.phase !== 'ended' && guard < 60; guard++) { const p = autoPlan(x, last); plans.push(p); x = tick(x, p) }
  return { state: x, run: { ...run, plans } }
}

import { tick } from './tick'
import { autoPlan } from './auto'
function tickDefault(s: GameState, last?: MonthPlan): GameState {
  return tick(s, autoPlan(s, last))
}
