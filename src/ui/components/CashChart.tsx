import { useId, useLayoutEffect, useRef, useState } from 'react'
import { calendar } from '../../engine/data'
import { won, wonShort } from '../text'
import { cx } from './common'

export const C1 = '#3C4CA8', C2 = '#B5791A'
export interface Line { key: string; name: string; color: string; dash?: string; pts: { m: number; v: number }[] }

const nice = (span: number) => { const p = 10 ** Math.floor(Math.log10(Math.max(1, span))); return [1, 2, 2.5, 5, 10].map(k => k * p).find(k => span / k <= 4) ?? 10 * p }

/** 현금 선 그래프. 축은 하나, 실제는 실선, 가정은 점선. 표 보기가 늘 함께 있다. */
export function CashChart({ lines, marks = [], height = 200, zero = true, unit = '만원', table = true, label }: { lines: Line[]; marks?: { m: number; text: string; tone?: 'bad' }[]; height?: number; zero?: boolean; unit?: string; table?: boolean; label: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [hot, setHot] = useState<number | null>(null)
  const id = useId()
  const [W, setW] = useState(320)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setW(Math.max(240, Math.round(el.clientWidth)))
    fit()
    if (typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [lines.length === 0])
  const H = W > 520 ? Math.round(height * 1.2) : height, L = 4, R = 6, T = 16, B = 22
  const all = lines.flatMap(l => l.pts)
  if (all.length < 2) return <p className="sub">두 달이 지나면 그래프가 그려집니다.</p>
  const x0 = Math.min(...all.map(p => p.m)), x1 = Math.max(...all.map(p => p.m), x0 + 1)
  const lo0 = Math.min(...all.map(p => p.v), zero ? 0 : Infinity), hi0 = Math.max(...all.map(p => p.v), 1)
  const st = nice((hi0 - lo0) || 1)
  const lo = Math.floor(lo0 / st) * st, hi = Math.ceil(hi0 / st) * st
  const X = (m: number) => L + ((m - x0) / (x1 - x0)) * (W - L - R), Y = (v: number) => T + (1 - (v - lo) / (hi - lo || 1)) * (H - T - B)
  const ticks = Array.from({ length: Math.round((hi - lo) / st) + 1 }, (_, i) => lo + i * st)
  const months = [...new Set(all.map(p => p.m))].sort((a, b) => a - b)
  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const m = x0 + ((((e.clientX - r.left) / r.width) * W - L) / (W - L - R)) * (x1 - x0)
    setHot(months.reduce((a, b) => (Math.abs(b - m) < Math.abs(a - m) ? b : a), months[0]))
  }
  const key = (e: React.KeyboardEvent) => {
    const i = months.indexOf(hot ?? months[months.length - 1])
    if (e.key === 'ArrowLeft') { e.preventDefault(); setHot(months[Math.max(0, i - 1)]) }
    if (e.key === 'ArrowRight') { e.preventDefault(); setHot(months[Math.min(months.length - 1, i + 1)]) }
    if (e.key === 'Escape') setHot(null)
  }
  const xt = x1 - x0 <= 14 ? months.filter((_, i) => i % Math.max(1, Math.round((months.length - 1) / 3)) === 0) : Array.from({ length: 11 }, (_, i) => i * (x1 - x0 <= 30 ? 6 : 12)).filter(m => m >= x0 && m <= x1)
  const val = (l: Line, m: number) => l.pts.find(p => p.m === m)?.v
  const mk = hot !== null ? marks.filter(k => k.m === hot) : []
  return (
    <figure>
      {lines.length > 1 && (
        <figcaption className="row wrap" style={{ gap: '4px 14px', fontSize: 14, marginBottom: 6 }}>
          {lines.map(l => <span key={l.key} className="row" style={{ gap: 6 }}><svg width="22" height="8" aria-hidden="true"><line x1="0" x2="22" y1="4" y2="4" stroke={l.color} strokeWidth="2.5" strokeDasharray={l.dash} /></svg>{l.name}</span>)}
        </figcaption>
      )}
      <div className="chart" ref={box} tabIndex={0} role="img" aria-label={label} aria-describedby={hot !== null ? id : undefined} onPointerMove={at} onPointerDown={at} onPointerLeave={() => setHot(null)} onKeyDown={key} onBlur={() => setHot(null)} style={{ touchAction: 'pan-y' }}>
        <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
          {ticks.map(t => (
            <line key={t} x1={L} x2={W - R} y1={Y(t)} y2={Y(t)} stroke={t === 0 ? '#6E7383' : '#E3DFD3'} strokeWidth="1" />
          ))}
          {marks.map((k, i) => <g key={i}><line x1={X(k.m)} x2={X(k.m)} y1={T} y2={H - B} stroke={k.tone === 'bad' ? '#B4232A' : '#9A9DAA'} strokeWidth="1" strokeDasharray="1.5 3" /><path d={k.tone === 'bad' ? `M${X(k.m) - 4.5} ${T - 7}h9l-4.500 7z` : `M${X(k.m) - 2.5} ${T - 5}h5v5h-5z`} fill={k.tone === 'bad' ? '#B4232A' : '#8C8F9C'} /></g>)}
          {lines.map(l => (
            <g key={l.key}>
              <path d={l.pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.m).toFixed(1)} ${Y(p.v).toFixed(1)}`).join('')} fill="none" stroke={l.color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={l.dash ? '1.500 5' : undefined} />
              {l.pts.length > 0 && !l.dash && <circle cx={X(l.pts[l.pts.length - 1].m)} cy={Y(l.pts[l.pts.length - 1].v)} r="4" fill={l.color} stroke="#fff" strokeWidth="2" />}
            </g>
          ))}
          {ticks.map(t => <text key={t} x={L} y={Y(t) - 4} fontSize="12" fill="#666B7A" stroke="#fff" strokeWidth="4" paintOrder="stroke" strokeLinejoin="round">{t === 0 ? '0' : wonShort(t)}</text>)}
          {hot !== null && <><line x1={X(hot)} x2={X(hot)} y1={T} y2={H - B} stroke="#16181F" strokeWidth="1" />{lines.map(l => { const v = val(l, hot); return v === undefined ? null : <circle key={l.key} cx={X(hot)} cy={Y(v)} r="4.500" fill={l.color} stroke="#fff" strokeWidth="2" /> })}</>}
          {xt.map(m => <text key={m} x={Math.min(W - R - 4, Math.max(L + 4, X(m)))} y={H - 5} fontSize="12" fill="#666B7A" textAnchor={m === x1 ? 'end' : m === x0 ? 'start' : 'middle'}>{m}개월</text>)}
        </svg>
        {hot !== null && (
          <div className="tip num" id={id} style={{ top: 0, ...(X(hot) > W / 2 ? { right: `${100 - (X(hot) / W) * 100 + 2}%` } : { left: `${(X(hot) / W) * 100 + 2}%` }) }}>
            {hot}개월차 ({calendar(hot).year}.{calendar(hot).month})
            {lines.map(l => { const v = val(l, hot); return v === undefined ? null : <div key={l.key}>{l.name} {won(v)}</div> })}
            {mk.map((k, i) => <div key={i} style={{ whiteSpace: 'normal', maxWidth: 190 }}>{k.text}</div>)}
          </div>
        )}
      </div>
      {table && (
        <details>
          <summary>표로 보기</summary>
          <div className="scroll" tabIndex={0} role="region" aria-label="달마다의 값" style={{ maxHeight: 280, overflow: 'auto' }}>
            <table className="t num"><thead><tr><th>개월차</th>{lines.map(l => <th key={l.key}>{l.name} ({unit})</th>)}</tr></thead>
              <tbody>{months.map(m => <tr key={m}><td>{m}</td>{lines.map(l => { const v = val(l, m); return <td key={l.key} className={cx(v !== undefined && v < 0 && 'neg')}>{v === undefined ? '' : v.toLocaleString('ko-KR')}</td> })}</tr>)}</tbody></table>
          </div>
        </details>
      )}
    </figure>
  )
}

/** 작은 추세선. 옆의 숫자와 함께만 쓴다. */
export function Spark({ values, color = C1, w = 96, h = 28 }: { values: number[]; color?: string; w?: number; h?: number }) {
  if (values.length < 2) return <svg width={w} height={h} aria-hidden="true" />
  const lo = Math.min(...values), hi = Math.max(...values), s = hi - lo || 1
  const pt = (v: number, i: number) => `${(3 + (i / (values.length - 1)) * (w - 6)).toFixed(1)} ${(h - 4 - ((v - lo) / s) * (h - 8)).toFixed(1)}`
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true"><path d={'M' + values.map(pt).join('L')} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" /><circle cx={pt(values[values.length - 1], values.length - 1).split(' ')[0]} cy={pt(values[values.length - 1], values.length - 1).split(' ')[1]} r="3" fill={color} /></svg>
}
