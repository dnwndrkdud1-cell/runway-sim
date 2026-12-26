import copy from '../../data/copy.ko.json' with { type: 'json' }
import { COEF, ROLE_NAMES } from '../engine/data'
import { josa, particle, type Josa } from '../engine/candidates'
export { josa, particle }
import type { Contrast } from '../engine/autopsy'
import { payableOf, receivableOf, available } from '../engine/economy'
import { initialInvestmentOnly } from '../engine/outcome'
import { STORM } from '../engine/relic'
import { earned, rivalOf } from '../engine/rival'
import { isOld, isStormy } from '../engine/version'
import type { GameState, LogEntry, Role } from '../engine/types'

type P = Record<string, string | number>
export const COPY = copy

/** 만원 → 읽기 쉬운 금액. 12,480 → 1억 2,480만원 */
export function won(v: number, unit = true): string {
  const n = Math.round(v), a = Math.abs(n), sign = n < 0 ? '−' : ''
  const eok = Math.floor(a / 10000), man = a % 10000
  const s = eok ? (man ? `${eok.toLocaleString('ko-KR')}억 ${man.toLocaleString('ko-KR')}만` : `${eok.toLocaleString('ko-KR')}억`) : `${man.toLocaleString('ko-KR')}만`
  return sign + s + (unit ? '원' : '')
}
/** 줄이 바뀌어도 '1억'과 '3,466만원'이 떨어지지 않게 */
export const wonFit = (v: number) => won(v).replace(' ', '\u00a0')
/** 좁은 자리용: 1.2억 / 8,420만 */
export function wonShort(v: number): string {
  const n = Math.round(v), a = Math.abs(n), sign = n < 0 ? '−' : ''
  if (a >= 100000) return `${sign}${(a / 10000).toFixed(1).replace(/\.0$/, '')}억`
  if (a >= 10000) return `${sign}${(a / 10000).toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}억`
  return `${sign}${a.toLocaleString('ko-KR')}만`
}
export const num = (v: number) => Math.round(v).toLocaleString('ko-KR')

export function tpl(t: string, p: P = {}): string {
  return t.replace(/\{(\w+)(?:\|([^}]+))?\}/g, (_, k: string, f?: string) => {
    const v = p[k]
    if (v === undefined) return ''
    if (f === '만') return won(Number(v))
    if (f?.startsWith('+')) return particle(String(v), f.slice(1) as Josa)
    if (f) return josa(String(v), f as Josa)
    return typeof v === 'number' ? v.toLocaleString('ko-KR') : v
  }).replace(/%(?=[가-힣])/g, '%\u2060') // 숫자와 조사가 떨어지지 않게
}

const sub = (group: Record<string, string>, key: unknown, p: P) => tpl(group[String(key)] ?? '', p)
export function logText(e: LogEntry): string {
  if (e.kind === 'board') return String(e.p.text)
  const t = (copy.log as Record<string, string>)[e.kind]
  if (!t) return e.kind
  const p: P = { ...e.p }
  if (e.kind === 'signed' && e.p.title) return tpl(copy.log.job, p)
  if (e.kind === 'ult') p.ultText = sub(copy.ult, e.p.id, { ...e.p, v: Math.round(STORM.ult.effort * 100) })
  if (e.kind === 'canceled') p.backText = Number(e.p.refund) > 0 ? ` 선금 ${won(Number(e.p.refund))}을 돌려주었습니다.` : ''
  if (e.kind === 'raise') p.raiseText = Number(e.p.pct) ? `${e.p.pct}% 올렸습니다` : '동결했습니다'
  if (e.kind === 'netWon') p.howText = e.p.how === 'check' ? '확인해 보니 ' : ''
  if (e.kind === 'scammed') p.luckText = Number(e.p.p) >= 60 ? ' 조심해도 가끔은 당합니다.' : ''
  if (e.kind === 'rework') p.whyText = sub(copy.why, e.p.why, e.p)
  if (e.kind === 'maintainEnd') p.whyText = Number(e.p.care) < COEF.upkeep.careLine ? ` 고객 역할 충족률이 ${e.p.care}%였습니다.` : ''
  if (e.kind === 'incident') p.whyText = sub(copy.incidentWhy, e.p.why, e.p)
  if (e.kind === 'leadLost') p.whyText = sub(copy.leadWhy, e.p.why, e.p)
  if (e.kind === 'quitWarn') p.whyText = sub(copy.quitWarnWhy, e.p.why, e.p)
  if (e.kind === 'moved' || e.kind === 'moveBroken') { p.toName = ROLE_NAMES[e.p.to as Role]; p.wantText = Number(e.p.want) ? ' 본인이 가 보고 싶어 한 자리입니다.' : ' 회사가 부탁한 자리입니다.' }
  if (e.kind === 'scouted') p.costText = Number(e.p.cost) > 0 ? ` 퇴직 정산 ${won(Number(e.p.cost))}.` : ''
  if (e.kind === 'quit') { p.whyText = sub(copy.quitWhy, e.p.why, e.p); p.costText = Number(e.p.cost) > 0 ? ` 퇴직 정산 ${won(Number(e.p.cost))}.` : '' }
  return tpl(t, p)
}
export function chainText(kind: string, p: P): string {
  const q: P = { ...p }
  if (kind === 'rework') q.whyShort = (copy.chainWhy as Record<string, string>)[String(p.why)] ?? ''
  if (kind === 'gap') q.netAbs = Math.abs(Number(p.net))
  if (kind === 'firstWin') q.payText = sub(copy.chainPay, p.how, p)
  if (kind === 'crisis') q.arText = Number(p.ar) > 0 ? ` 받을 돈은 ${won(Number(p.ar))} 있었습니다.` : ' 받을 돈도 없었습니다.'
  if (kind === 'insolvent') { q.bkText = Number(p.bk) > 0 ? ` 끝내지 못한 계약이 ${won(Number(p.bk))} 남았습니다.` : ''; q.lockText = Number(p.lock) > 0 ? ` 통장의 ${won(Number(p.lock))}은 쓸 곳이 정해진 지원금이라 급여로 쓸 수 없었습니다.` : '' }
  if (kind === 'scammed') q.moreText = Number(p.n) > 1 ? ` 이 판에서 당한 사기는 모두 ${p.n}번, ${won(Number(p.sum))}입니다.` : ''
  if (kind === 'betWon' || kind === 'betLost') q.whatText = Number(p.blow) ? '악재' : '이번 달뿐인 기회'
  if (kind === 'broke') q.moreText = Number(p.n) > 1 ? ` 깨진 계약은 모두 ${p.n}건입니다.` : ''
  if (kind === 'quit') q.whyText = sub(copy.chainQuit, p.why, { ...p, until: Number(p.to) > Number(p.from) ? `${p.to}개월차까지 ` : '' })
  return tpl((copy.chain as Record<string, string>)[kind] ?? kind, q)
}
/** 모임에서 만난 사람들과 어떻게 됐는지 한 줄 */
export const metLine = (m: { met: number; real: number; scams: number; lost: number; dodged: number }): string =>
  `${m.met}명${m.real ? `, 진짜와 손잡음 ${m.real}` : ''}${m.dodged ? `, 사기 피함 ${m.dodged}` : ''}${m.scams ? `, 사기당함 ${m.scams}(${wonShort(m.lost)}원)` : ''}`
/** 예전 규칙으로 둔 판을 열었을 때 하는 말. was는 그때 적어 둔 기록이다. */
export const changedText = (r: { state: GameState; back?: { crisis: number; to: number } }, was?: { turn: number; score?: number }): string =>
  r.back ? `게임 규칙이 바뀌어 다시 계산하니 ${r.back.crisis}개월차에 위기가 옵니다. 그 전인 ${r.back.to + 1}개월차부터 이어 합니다`
    : r.state.phase === 'ended' ? `예전 규칙으로 둔 판입니다${was?.score ? `(그때 ${was.turn}개월, ${was.score}점)` : ''}. 지금 규칙으로 다시 계산해 보여 드립니다`
      : '게임 규칙이 바뀌어 같은 결정으로 다시 계산했습니다. 통장이 달라졌을 수 있습니다'
/** 새 판과 다른 규칙으로 이어지는 판이면 무엇이 나오지 않는지 알린다: 연습판, 1.6에서 시작한 판, 그보다 앞선 판 */
export const rulesNote = (c: { scenarioVersion?: string; tutorial?: boolean }): string =>
  c.tutorial ? '연습판에는 폭풍, 맞수, 비법, 더 부르기가 없습니다. 새 회사를 차리면 나옵니다.'
    : isOld(c) ? '예전 규칙으로 이어지는 판입니다. 모임, 인사이동, 폭풍, 맞수, 비법, 더 부르기는 새로 시작한 판에 나옵니다.'
      : c.scenarioVersion && !isStormy(c) ? '1.6 규칙으로 이어지는 판입니다. 폭풍, 맞수, 비법, 더 부르기는 새로 시작한 판에 나옵니다.' : ''
/** 기록 목록에 붙이는 짧은 이름표 */
export const rulesTag = (c: { scenarioVersion?: string; tutorial?: boolean }): string => (c.tutorial ? '연습판' : isOld(c) ? '예전 규칙' : c.scenarioVersion && !isStormy(c) ? '1.6 규칙' : '')
/** 미리 알리는 말 */
export const warnText = (w: { id: string; p: P }): string => tpl((copy.warn as Record<string, string>)[w.id], { ...w.p, refundText: Number(w.p.refund) > 0 ? ` 받은 ${won(Number(w.p.refund))}도 돌려줘야 합니다.` : '', costText: Number(w.p.cost) > 0 ? ` 떠나면 퇴직 정산 ${won(Number(w.p.cost))}이 나갑니다.` : '' })
/** 떠날지 모르는 사람이 여럿이면 한 장에 모아 알린다 */
export const quitText = (l: { p: P }[]): string => `${l.map(w => `${w.p.who}님`).join(', ')}이 떠날 수 있습니다. 모두 떠나면 퇴직 정산 ${won(l.reduce((a, w) => a + Number(w.p.cost), 0))}이 나갑니다.`
export function reviewText(key: string, ok: boolean, p: P): string {
  const q: P = { ...p }
  if (typeof q.role === 'string') q.role = ROLE_NAMES[q.role as Role]
  if (key === 'cash') q.arText = Number(p.ar) > 0 ? ` 아직 못 받은 돈이 ${won(Number(p.ar))} 있습니다.` : ''
  if (key === 'wave') q.goalText = Number(p.goal) > 0 ? won(Number(p.goal)) : '흑자'
  return tpl((copy.review as Record<string, string>)[`${key}.${ok ? 'ok' : 'no'}`], q)
}
/** 두 판의 결과가 갈린 이유. 장부에서 차이가 큰 것부터 두세 문장으로 적는다. */
export function whyText(c: Contrast): string {
  const g = copy.gap as Record<string, string>
  const flip = c.loan ? [tpl(g[c.loan.got ? 'loanYes' : 'loanNo'], { month: c.loan.month })] : []
  const list = c.gaps.filter(x => !(c.loan && x.key === 'loan')).slice(0, 2).map(x => tpl(g[x.key + (x.amount > 0 ? '+' : '-')], { v: Math.abs(x.amount) }))
  return [...flip, ...(list.length ? list : flip.length ? [] : [g.none])].join(' ')
}
export const INITIAL_ONLY_TITLE = '첫 투자로 버틴 5년'
/** 결말의 말. 같은 결말이라도 장부의 숫자와 어긋나지 않는 문장을 고른다. */
export function endingText(s: GameState): { title: string; line: string; lesson: string } {
  const o = s.outcome!, e = (copy.ending as Record<string, Record<string, string>>)[o.ending]
  const spent = s.months.reduce((a, m) => a + m.opOut, 0), last = s.months.slice(-12).reduce((a, m) => a + m.opNet, 0), end = s.months[s.months.length - 1], ar = receivableOf(s)
  const kind = o.ending === 'insolvent' ? (ar >= payableOf(s) && -o.netCash <= o.totalRevenue * 0.6 ? '' : o.netCash >= 0 ? 'Debt' : o.totalRevenue < spent * 0.25 ? 'Empty' : 'Loss')
    : o.ending === 'funded' ? (o.netCash >= 0 ? 'Earn' : '') : o.ending === 'bootstrap' ? (o.netCash < 0 ? 'Thin' : '') : o.ending === 'steady' ? (available(s) < (end?.opOut ?? 0) * 2 ? 'Thin' : '') : ''
  const foe = rivalOf(s)
  const p: P = { race: foe ? `번 돈은 맞수 ${foe.name}${earned(s) >= s.rival!.sum ? '보다 많았습니다' : '에 못 미쳤습니다'}.` : '', cash: s.cash, month: o.month, pre: s.product.released ? '제품은 나왔지만 ' : s.paidWins + s.sideDone > 0 ? '고객은 있었지만 ' : '', price: o.exitPrice, mrr: end?.mrr ?? 0, ar, spent, got: spent + o.netCash, loss: Math.abs(o.netCash), last: Math.abs(last) }
  // 오래 버텼어도 사람이 떠났다면 그 이야기를 빼놓지 않는다
  const gone = s.alumni.filter(a => a.reason !== 'plan').length, left = gone >= 2 && o.ending !== 'insolvent' ? ' ' + tpl(s.staff.length ? copy.endingLeft.some : copy.endingLeft.all, { n: gone, m: s.staff.length }) : ''
  // 신규 판에 시작 투자자가 있으면 이후의 추가 투자와 구분한다. 결말 판정과 점수는 그대로다.
  if (initialInvestmentOnly(s)) {
    const lesson = kind === 'Thin' ? tpl(e.lessonThin, p) : '운영으로 들어온 돈이 나간 돈 이상이었습니다.'
    return { title: INITIAL_ONLY_TITLE, line: `${o.month}개월. 시작할 때 받은 투자 이후 추가 투자 없이 버텼습니다.`, lesson: lesson + left }
  }
  return { title: e.title, line: tpl(e['line' + kind] ?? e.line, p), lesson: tpl(e['lesson' + kind] ?? e.lesson, p) + left }
}
