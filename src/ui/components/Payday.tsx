import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { calendar, type GameState } from '../../engine'
import { Pix } from '../pixel/Scenes'
import { buzz, sfx } from '../sfx'
import { num, wonShort } from '../text'
import { cx } from './common'

/** 급여일의 봉투 하나: 들어온 돈이거나, 이번 달에 오지 않은 돈 */
export interface Slip { who: string; v: number; late?: boolean }
export interface PaydayData { month: number; open: number; need: number; slips: Slip[]; end: number; short: number }
/** 장부에서 급여일의 장면을 꾸민다. 빠듯했던 달에만 보여 준다. risk는 결재하기 전에 모자랄 수 있다고 알렸는가. */
export function paydayOf(s: GameState, risk: boolean): PaydayData | null {
  const t = s.turn, m = s.months[t - 1]
  if (!m || s.phase === 'ended') return null
  const rows = s.ledger.filter(r => r.month === t), ins = rows.filter(r => r.in > 0), out = rows.reduce((a, r) => a + r.out, 0), short = s.crisisSince === t && s.phase === 'crisis' ? m.payable : 0
  const late = s.log.filter(l => l.month === t && l.kind === 'payDelay').map((l): Slip => ({ who: String(l.p.client), v: Number(l.p.amount), late: true }))
  if ((!ins.length && !late.length) || !(short > 0 || risk || m.closing < out * 0.2)) return null
  // 작은 돈은 한 봉투에 모은다. 큰돈과 늦은 돈이 마지막에 뒤집힌다.
  const by = new Map<string, number>()
  for (const r of ins) by.set(r.label, (by.get(r.label) ?? 0) + r.in)
  const all = [...by].map(([who, v]): Slip => ({ who, v })).sort((a, b) => a.v - b.v), small = all.slice(0, Math.max(0, all.length + late.length - 5))
  const big = all.slice(small.length), slips = [...(small.length > 1 ? [{ who: `그 밖의 입금 ${small.length}건`, v: small.reduce((a, x) => a + x.v, 0) }] : small), ...big]
  // 늦은 봉투를 끝에서 두 번째에 끼워 마지막까지 모르게 한다
  slips.splice(Math.max(0, slips.length - 1), 0, ...late.slice(0, 2))
  return { month: t, open: m.opening, need: out + short, slips, end: m.closing, short }
}
const STEP = 460
/** 봉투가 하나씩 뒤집히며 급여일 줄까지 돈이 차오른다. 어디든 누르면 바로 넘어간다. */
export function Payday({ p, onDone }: { p: PaydayData; onDone: () => void }) {
  const [n, setN] = useState(0), last = p.slips.length + 1, done = useRef(onDone), gone = useRef(false)
  done.current = onDone
  const close = () => { if (!gone.current) { gone.current = true; done.current() } }
  useEffect(() => {
    if (n > last) { const t = setTimeout(close, 1050); return () => clearTimeout(t) }
    const t = setTimeout(() => {
      const x = p.slips[n]
      if (x) { if (x.late) { sfx.bad(); buzz(50) } else sfx.coin() } else if (n === last) { if (p.short) { sfx.over(); buzz([120, 60, 200]) } else sfx.fanfare() } else sfx.drum()
      setN(v => v + 1)
    }, n ? (n >= p.slips.length ? 380 : STEP) : 420)
    return () => clearTimeout(t)
  }, [n]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(() => { document.addEventListener('pointerdown', close); document.addEventListener('keydown', close) }, 250)
    return () => { clearTimeout(t); document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const have = p.open + p.slips.slice(0, n).reduce((a, x) => a + (x.late ? 0 : x.v), 0), top = Math.max(p.need * 1.18, p.open + p.slips.reduce((a, x) => a + x.v, 0)), end = n > last
  return createPortal(
    <div className={cx('payday', end && (p.short ? 'fail' : 'pass'))} aria-hidden="true">
      <div className="box">
        <h2><Pix a="bag" s={2} />{calendar(p.month).month}월의 급여일</h2>
        <ul>{p.slips.map((x, i) => <li key={i} className={cx(i < n && 'open', x.late && 'late')}><span className="env"><Pix a="mail" s={2} /></span><span className="in"><b>{x.late ? '안 옴' : `+${num(x.v)}`}</b><small>{x.who}</small></span></li>)}</ul>
        <div className="well"><i style={{ width: `${Math.max(0, Math.min(100, (have / top) * 100))}%` }} /><em style={{ left: `${(p.need / top) * 100}%` }}><small>나갈 돈 {wonShort(p.need)}</small></em></div>
        <p className="num">{end ? (p.short ? <b className="bad">{wonShort(p.short)} 모자랐다</b> : <b className="good">넘겼다! 남은 돈 {wonShort(p.end)}</b>) : <b>{wonShort(have)}</b>}</p>
      </div>
    </div>, document.body)
}
