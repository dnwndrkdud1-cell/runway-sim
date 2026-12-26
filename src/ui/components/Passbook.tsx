import type { LedgerRow, MonthSummary } from '../../engine/types'
import { calendar } from '../../engine/data'
import { num } from '../text'
import { cx } from './common'

export interface BankLine { id: string; day: string; label: string; in: number; out: number; balance: number; detail?: number }

/** 급여와 자잘한 고정비를 묶어 한 화면에 들어오는 통장으로 만든다. 금액 합계는 원장과 같다. */
export function summarizeRows(rows: LedgerRow[]): BankLine[] {
  const out: (BankLine & { key: string })[] = []
  const keyOf = (r: LedgerRow) =>
    r.out > 0 && ['wage', 'founder', 'burden'].includes(r.category) ? 'pay'
      : r.out > 0 && ['rent', 'cloud', 'misc', 'ad'].includes(r.category) ? 'fixed'
        : r.out > 0 && ['interest', 'principal'].includes(r.category) ? 'loan'
          : r.out > 0 && r.category === 'direct' ? 'direct' : r.id
  const name: Record<string, string> = { pay: '급여와 사업주 부담', fixed: '임대·도구·고정비', loan: '대출 이자·원금', direct: '납품 직접비' }
  for (const r of rows) {
    const key = keyOf(r), last = out.find(o => o.key === key)
    if (last && name[key]) { last.in += r.in; last.out += r.out; last.balance = r.balance; last.detail = (last.detail ?? 1) + 1; last.label = name[key] } else out.push({ key, id: r.id, day: String(r.day).padStart(2, '0'), label: r.label, in: r.in, out: r.out, balance: r.balance })
  }
  // 묶은 줄은 마지막 거래 자리에 둔다
  return out.sort((a, b) => rows.findIndex(r => r.id === a.id) - rows.findIndex(r => r.id === b.id))
}

export function Passbook({ rows, sum, print, full, title }: { rows: LedgerRow[]; sum?: MonthSummary; print?: boolean; full?: boolean; title?: string }) {
  const lines: BankLine[] = full ? rows.map(r => ({ id: r.id, day: String(r.day).padStart(2, '0'), label: r.label, in: r.in, out: r.out, balance: r.balance })) : summarizeRows(rows)
  // 묶은 줄의 잔액은 순서가 섞여 보일 수 있어 다시 이어서 계산한다
  if (!full && sum) { let b = sum.opening; for (const l of lines) { b += l.in - l.out; l.balance = b } }
  return (
    <div className={cx('bank', print && 'print')} role="table" aria-label={title ?? '통장'}>
      <div className="hd" role="row"><span role="columnheader">날짜</span><span role="columnheader">내용</span><span role="columnheader" className="n">입출금</span><span role="columnheader" className="w">찾은 돈</span><span role="columnheader" className="w">맡긴 돈</span><span role="columnheader">잔액</span></div>
      {lines.length === 0 && <div className="ln" role="row"><span role="cell" /><span role="cell">거래 없음</span><span role="cell" /><span role="cell" /></div>}
      {lines.map((l, i) => (
        <div key={l.id} className={cx('ln', l.balance < 0 && 'neg')} role="row" style={{ '--i': i } as React.CSSProperties}>
          <span role="cell">{sum ? `${calendar(sum.month).month}.${l.day}` : l.day}</span>
          <span role="cell" title={l.label}>{l.label}</span>
          <span role="cell" className="n">{l.in ? `+${num(l.in - l.out)}` : `−${num(l.out)}`}</span>
          <span role="cell" className="w">{l.out ? num(l.out) : ''}</span>
          <span role="cell" className="w">{l.in ? num(l.in) : ''}</span>
          <span role="cell">{num(l.balance)}</span>
        </div>
      ))}
      {sum && (
        <div className="ln tot" role="row" style={{ '--i': lines.length } as React.CSSProperties}>
          <span role="cell" /><span role="cell">합계(만원)</span><span role="cell" className="n">{sum.closing < sum.opening ? '−' : sum.closing > sum.opening ? '+' : ''}{num(Math.abs(sum.closing - sum.opening))}</span><span role="cell" className="w">{num(sum.outflow)}</span><span role="cell" className="w">{num(sum.inflow)}</span><span role="cell">{num(sum.closing)}</span>
        </div>
      )}
    </div>
  )
}
