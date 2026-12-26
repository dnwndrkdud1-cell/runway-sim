import type { MonthPreview } from '../../engine'
import { num, won, wonShort } from '../text'
import { cx } from './common'

/** 이번 달 계산. 지금 쓸 수 있는 돈에서 월말까지, 결재 단추에 적힌 수가 어떻게 나왔는지 한 줄씩 보여 준다. */
export function MonthSum({ p, limit = 9 }: { p: MonthPreview; limit?: number }) {
  const big = p.outs.slice().sort((a, b) => b.amount - a.amount).slice(0, limit), outs = p.outs.filter(x => big.includes(x)), rest = p.outs.filter(x => !big.includes(x)).reduce((a, x) => a + x.amount, 0)
  const Ln = ({ name, v, tone, tot }: { name: string; v: string; tone?: string; tot?: boolean }) => <div className={cx('ln', tone, tot && 'tot')} role="row"><span role="cell">{name}</span><span role="cell">{v}</span></div>
  return (
    <div className="bank report" role="table" aria-label={`${p.month}개월차 예상 계산`}>
      <div className="hd" role="row"><span role="columnheader">{p.month}개월차 예상</span><span role="columnheader">만원</span></div>
      <Ln name="지금 쓸 수 있는 돈" v={num(p.open)} />
      {p.ins.map(x => <Ln key={x.key} name={x.name} v={`+${num(x.amount)}`} tone="in" />)}
      {outs.map(x => <Ln key={x.key} name={x.name} v={`−${num(x.amount)}`} tone="out" />)}
      {rest > 0 && <Ln name="그 밖에 나갈 돈" v={`−${num(rest)}`} tone="out" />}
      <Ln name={p.end < 0 ? '모자라는 돈' : '월말에 남는 돈'} v={num(Math.abs(p.end))} tone={p.end < 0 ? 'neg' : undefined} tot />
    </div>
  )
}
/** 어긋날 수 있는 일을 한 마디로: 늦어질 수 있는 잔금, 깨질 수 있는 계약, 떠날 수 있는 사람. "…면"으로 끝난다. */
export const riskOf = (p: MonthPreview): string => {
  const w = p.worst, who = w?.quit?.who ?? [], bad: [string, string, string][] = []
  if (p.mayLate > 0) bad.push([`고객 잔금 ${won(p.mayLate)}이 모두 늦`, '고', '으면'])
  if (w?.refund) bad.push([`납기가 지난 계약이 깨져 받은 돈 ${won(w.refund)}을 돌려주`, '고', '면'])
  if (w?.quit?.cost) bad.push([`${who.length > 2 ? `팀원 ${who.length}명` : who.map(x => `${x}님`).join('과 ')}이 떠나 퇴직 정산 ${won(w.quit.cost)}을 주`, '고', '면'])
  return bad.map((x, i) => x[0] + x[i < bad.length - 1 ? 1 : 2]).join(', ')
}
/** 늦게 받는 것 말고도 나쁜 일이 걸려 있는가 */
export const shakyOf = (p: MonthPreview): boolean => !!(p.worst?.refund || p.worst?.quit?.cost)
/** 예상에 깔린 가정. 늦어질 수 있는 돈과 심사 결과는 숫자로 따로 적는다. */
export const MonthNote = ({ p }: { p: MonthPreview }) => (
  <p className="tiny" style={{ marginTop: 6 }}>
    지금 고른 결정을 넣고, 고객이 제때 준다고 본 값입니다.{p.asks > 0 && ` 아직 답하지 않은 서류 ${p.asks}장의 값은 넣지 않았습니다.`}{p.worst ? ` ${riskOf(p)} 월말에 ${p.worst.end < 0 ? `${won(-p.worst.end)}이 모자랍니다` : `${won(p.worst.end)}이 남습니다`}.` : ''}{p.waiting.map(w => ` ${w.name}는 이번 달에 나옵니다${w.amount ? `. 되면 ${won(w.amount)}이 더해집니다` : ''}.`).join('')}{p.waiting.some(w => w.key.startsWith('bet:')) ? ' 걸어 둔 기회는 빗나간 것으로 보았습니다.' : ''} 장애는 넣지 않았습니다.
  </p>
)
/** 나쁘게 풀리는 까닭을 한 낱말로 */
export const ifOf = (p: MonthPreview): string => { const l = [p.mayLate > 0 && '늦으면', p.worst?.refund && '깨지면', p.worst?.quit?.cost && '떠나면'].filter(Boolean) as string[]; return l.length === 1 ? l[0] : '어긋나면' }
/** 결재 단추 아래의 말. 고객이 늦거나 계약이 깨지거나 사람이 떠나면 모자라는 달에는 그것까지 두 줄로 적는다. 석 달을 가는 단추에는 이번 달 값임을 밝힌다. */
export const sealNote = (p: MonthPreview, fast = false): { text: string; risk?: boolean; two?: boolean } => {
  if (p.fate === 'sold') return { text: '회사 매각' }
  if (p.fate === 'wound') return { text: `정리 뒤 ${wonShort(p.end)}` }
  const end = fast ? '이달 말' : '월말'
  // 모자라는 것은 언제나 이번 달이다. 좁은 단추 밖으로 나가지 않게 짧게 적는다.
  if (p.end < 0) return shakyOf(p) ? { text: `${wonShort(-p.end)} 모자람\n${ifOf(p)} ${wonShort(-p.worst!.end)}`, risk: true } : { text: `${wonShort(-p.end)} 모자람` }
  if (p.worst && p.worst.end < 0) return { text: `${end} ${wonShort(p.end)}\n${ifOf(p)} 모자람`, risk: true }
  // 늦을 수 있는 돈이 크면 모자라지 않아도 함께 적는다
  if (p.worst && p.end - p.worst.end >= Math.max(500, p.end * 0.12)) return { text: `${end} ${wonShort(p.end)}\n${ifOf(p)} ${wonShort(p.worst.end)}`, two: true }
  return { text: `${end} ${wonShort(p.end)}` }
}
