import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { Tag } from '../../engine/events'
import type { ArtId } from '../pixel/art'
import { Pix } from '../pixel/Scenes'
import type { Driver } from '../../engine/types'

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

const ICONS: Record<string, ArtId> = { back: 'left', people: 'paper', market: 'news', decide: 'stamp', ledger: 'bank', close: 'no', sound: 'sound', mute: 'mute' }
export const Icon = ({ n, s = 2 }: { n: string; s?: number }) => <Pix a={ICONS[n] ?? 'paper'} s={s} />

export function Btn({ main, warn, small, wide, red, onClick, disabled, children, ...rest }: { main?: boolean; warn?: boolean; small?: boolean; wide?: boolean; red?: boolean; onClick?: () => void; disabled?: boolean; children: ReactNode } & Record<`data-${string}` | `aria-${string}`, string | boolean | undefined>) {
  return <button type="button" className={cx('btn', main && 'main', red && 'red', warn && 'warn', small && 'small', wide && 'wide')} onClick={onClick} disabled={disabled} {...rest}>{children}</button>
}

/** 화면 맨 위 제목줄 */
export function Head({ title, onBack, right, step }: { title: string; onBack?: () => void; right?: ReactNode; step?: number }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { ref.current?.focus({ preventScroll: true }) }, [title])
  return (
    <header className="bar">
      {onBack && <button type="button" className="iconbtn" onClick={onBack} aria-label="뒤로"><Icon n="back" s={3} /></button>}
      <h1 ref={ref} tabIndex={-1}>{title}</h1>
      {right}
      {step !== undefined && <Steps now={step} of={6} />}
    </header>
  )
}
export const Steps = ({ now, of }: { now: number; of: number }) => (
  <div className="steps" role="img" aria-label={`준비 ${of}단계 중 ${now}단계`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < now ? 'on' : ''} />)}</div>
)
export const Dock = ({ children, note }: { children: ReactNode; note?: ReactNode }) => <div className="dock">{note && <p>{note}</p>}{children}</div>

/** 말하는 사람의 얼굴과 이름표가 달린 대사 창 */
export function Talk({ name, face, children, live }: { name: string; face?: ReactNode; children: ReactNode; live?: boolean }) {
  return <section className="talk" aria-label={`${name}의 말`} aria-live={live ? 'polite' : undefined} style={face ? undefined : { gridTemplateColumns: '1fr' }}><span className="who-name" style={face ? undefined : { left: 14 }}>{name}</span>{face && <span className="face">{face}</span>}<div>{children}</div></section>
}

export interface TabItem { id: string; name: string; icon?: ArtId; badge?: number; done?: boolean }
/** 서류철 색인표. 화살표 키로도 넘긴다. */
export function IndexTabs({ label, list, at, onPick, panel }: { label: string; list: TabItem[]; at: string; onPick: (id: string) => void; panel: string }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const b = box.current, t = b?.querySelector<HTMLElement>('[aria-selected=true]')
    if (b && t) b.scrollTo({ left: t.offsetLeft - b.clientWidth / 2 + t.clientWidth / 2, behavior: 'auto' })
  }, [at])
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = list.findIndex(x => x.id === at), n = list[(i + d + list.length) % list.length]
    onPick(n.id)
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-selected=true]')?.focus())
  }
  return (
    <div className="itabs" role="tablist" aria-label={label} ref={box} onKeyDown={key}>
      {list.map(x => (
        <button key={x.id} type="button" role="tab" id={`tab-${x.id}`} aria-controls={panel} aria-selected={x.id === at} tabIndex={x.id === at ? 0 : -1} className="itab" onClick={() => onPick(x.id)}>
          {x.icon && <Pix a={x.icon} s={1.5} />}{x.name}
          {x.done ? <span className="bdg ok" aria-label="답함">✓</span> : x.badge ? <span className="bdg" aria-label={`답할 일 ${x.badge}건`}>{x.badge}</span> : null}
        </button>
      ))}
    </div>
  )
}

/** 종이 한 장. 안쪽만 굴러가고, 키보드로도 굴릴 수 있다. 아래에 더 있으면 화살표가 까딱인다. */
export function Sheaf({ name, tab, k, children }: { name: string; tab?: boolean; k?: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null), [more, setMore] = useState(false)
  const look = () => { const b = box.current; if (b) setMore(b.scrollHeight - b.clientHeight - b.scrollTop > parseFloat(getComputedStyle(b).paddingBottom) + 8) }
  useEffect(look) // 내용이 바뀔 때마다 다시 잰다
  useEffect(() => { const b = box.current; if (!b) return; const o = new ResizeObserver(look); o.observe(b); if (b.firstElementChild) o.observe(b.firstElementChild); return () => o.disconnect() }, [k])
  return (
    <div className="paper">
      <div className="scroll" key={k} ref={box} onScroll={look} id="sheet" role={tab ? 'tabpanel' : 'region'} aria-label={name} tabIndex={0}>{children}</div>
      {more && <span className="more" aria-hidden="true" onClick={() => box.current?.scrollBy({ top: box.current.clientHeight * 0.7, behavior: 'smooth' })}><Pix a="left" s={2} /></span>}
    </div>
  )
}

/** 게임 화면 한 장: 제목줄, 무대, 대사, 색인표가 달린 서류, 아래 단추. 화면은 그대로 있고 서류 안쪽만 움직인다. */
export function Shell({ title, onBack, right, step, view, talk, over, tabs, children, dock, scrollKey, className }: { title: string; onBack?: () => void; right?: ReactNode; step?: number; view?: ReactNode; talk?: ReactNode; over?: ReactNode; tabs?: ReactNode; children: ReactNode; dock?: ReactNode; scrollKey?: string; className?: string }) {
  return (
    <main className={cx('game split', className)}>
      <Head title={title} onBack={onBack} right={right} step={step} />
      {view && <div className="view">{view}</div>}
      {talk}{over}
      <div className="panel">
        {tabs}
        <Sheaf name={title} tab={!!tabs} k={scrollKey}>{children}</Sheaf>
      </div>
      {dock}
    </main>
  )
}

export function Tags({ list }: { list: Tag[] }) {
  if (!list.length) return null
  return <span className="tags">{list.map((t, i) => <span key={i} className={cx('tag', t.tone !== 'flat' && t.tone)}>{t.text}</span>)}</span>
}

/** 하나만 고르는 카드 묶음. 화살표 키로 옮길 수 있다. */
export function Options<T extends string | number>({ label, value, list, onPick, quad, cols }: { quad?: boolean; /** 넓은 화면에서는 나란히 */ cols?: boolean; label: string; value: T | undefined; onPick: (v: T) => void; list: { id: T; title: ReactNode; desc?: ReactNode; tags?: Tag[]; off?: string; foot?: ReactNode }[] }) {
  const on = list.filter(o => !o.off)
  const move = (e: React.KeyboardEvent, id: T) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = on.findIndex(o => o.id === id), n = on[(i + d + on.length) % on.length]
    onPick(n.id)
    const box = (e.currentTarget as HTMLElement).parentElement
    requestAnimationFrame(() => (box?.querySelector('[aria-checked=true]') as HTMLElement | null)?.focus())
  }
  const first = value === undefined ? on[0]?.id : value
  return (
    <div className={quad ? 'quad' : cx('opts', cols && 'cols')} role="radiogroup" aria-label={label}>
      {list.map(o => (
        <button key={o.id} type="button" role="radio" className="opt" aria-checked={value === o.id} tabIndex={first === o.id ? 0 : -1} disabled={!!o.off} onClick={() => onPick(o.id)} onKeyDown={e => move(e, o.id)}>
          <b>{o.title}</b>
          {o.desc && <p>{o.desc}</p>}
          {o.off && <p className="tiny">{o.off}</p>}
          {o.tags && <Tags list={o.tags} />}
          {o.foot}
        </button>
      ))}
    </div>
  )
}

/** 그림이 있는 작은 타일에서 하나 고르기. 화살표 키로 옮긴다. */
export function RadioTiles<T extends string | number>({ label, value, list, onPick, className }: { label: string; value: T | undefined; list: { id: T; name: string; full?: string; pic: ReactNode }[]; onPick: (v: T) => void; className?: string }) {
  const box = useRef<HTMLDivElement>(null), has = list.some(o => o.id === value)
  const key = (e: React.KeyboardEvent) => {
    const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const i = Math.max(0, list.findIndex(o => o.id === value))
    onPick(list[(i + d + list.length) % list.length].id)
    requestAnimationFrame(() => box.current?.querySelector<HTMLElement>('[aria-checked=true]')?.focus())
  }
  return (
    <div ref={box} className={cx('heroes', className)} role="radiogroup" aria-label={label} onKeyDown={key}>
      {list.map((o, i) => <button key={o.id} type="button" role="radio" aria-checked={value === o.id} aria-label={o.full} tabIndex={value === o.id || (!has && !i) ? 0 : -1} className="tile" onClick={() => onPick(o.id)}>{o.pic}{o.name}</button>)}
    </div>
  )
}

export function Seg<T extends string | number>({ label, value, list, onPick }: { label: string; value: T | undefined; list: { id: T; name: string; off?: boolean }[]; onPick: (v: T) => void }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {list.map(o => <button key={o.id} type="button" aria-pressed={value === o.id} disabled={o.off} onClick={() => onPick(o.id)}>{o.name}</button>)}
    </div>
  )
}
export function Chips<T extends string | number>({ label, value, list, onPick }: { label: string; value: T | undefined; list: { id: T; name: string; off?: boolean }[]; onPick: (v: T) => void }) {
  return <div className="chips" role="group" aria-label={label}>{list.map(o => <button key={o.id} type="button" className="chip" aria-pressed={value === o.id} disabled={o.off} onClick={() => onPick(o.id)}>{o.name}</button>)}</div>
}
export function Switch({ on, onChange, title, desc, off, tag }: { on: boolean; onChange: (v: boolean) => void; title: string; desc?: ReactNode; off?: boolean; /** 제목 옆에 붙는 효과 */ tag?: Tag[] }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="switch" disabled={off} onClick={() => onChange(!on)}>
      <i /><span><span className="row wrap" style={{ gap: '0 8px' }}><b>{title}</b>{tag && <Tags list={tag} />}</span>{desc && <span className="sub" style={{ display: 'block' }}>{desc}</span>}</span>
    </button>
  )
}

export function Meter({ name, value, mark, text, ok }: { name: ReactNode; value: number; mark?: number; text?: string; /** 기준이 있는 값: 채웠는지로 색을 정한다 */ ok?: boolean }) {
  const v = Math.max(0, Math.min(100, value))
  return (
    <div className="meter">
      <span>{name}</span>
      <span className={cx('bar', ok !== undefined ? !ok && 'mid' : v < 40 ? 'low' : v < 65 && 'mid')} aria-hidden="true"><i style={{ width: `${v}%` }} />{mark !== undefined && <span style={{ position: 'absolute', left: `calc(${mark}% - 1px)`, top: 0, bottom: 0, width: 2, background: 'var(--ink)' }} />}</span>
      <span className="v num">{text ?? Math.floor(v + 1e-9)}</span>
    </div>
  )
}

/** 아래에서 올라오는 설명 창. Esc로 닫히고 초점이 밖으로 나가지 않는다. */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const id = useId()
  useLayoutEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    box.current?.focus()
    const over = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); onClose() }
      if (e.key !== 'Tab' || !box.current) return
      const f = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,select,summary')]
      if (!f.length) return
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === box.current)) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
    }
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('keydown', key); document.documentElement.style.overflow = over; prev?.focus?.() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return createPortal(
    <div className="sheetup" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} style={{ outline: 'none' }}>
        <div className="ttl"><h2 id={id}>{title}</h2><button type="button" className="iconbtn" onClick={onClose} aria-label="닫기"><Icon n="close" /></button></div>
        <div className="in">{children}</div>
      </div>
    </div>, document.body)
}

/** 변화 이유: 엔진이 계산에 실제로 쓴 항만 보여준다. */
export function DriverList({ list, unit = '' }: { list: Driver[]; unit?: string }) {
  if (!list.length) return <p className="sub">아직 계산된 달이 없습니다. 한 달을 진행하면 이유가 기록됩니다.</p>
  const max = Math.max(...list.map(d => Math.abs(d.value)), 0.1)
  return (
    <ul className="stack sm">
      {list.map((d, i) => (
        <li key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 92px 4.6em', gap: 10, alignItems: 'center' }}>
          <span>{d.label}</span>
          <span aria-hidden="true" style={{ position: 'relative', height: 10, background: 'linear-gradient(90deg,transparent calc(50% - 1px),var(--ink3) 0,var(--ink3) calc(50% + 1px),transparent 0)' }}>
            <span style={{ position: 'absolute', top: 1, bottom: 1, background: d.value >= 0 ? 'var(--navy)' : 'var(--stamp)', ...(d.value >= 0 ? { left: '50%' } : { right: '50%' }), width: `${(46 * Math.abs(d.value)) / max}%` }} />
          </span>
          <span className="num" style={{ textAlign: 'right' }}>{d.value > 0 ? '+' : '−'}{Math.abs(d.value).toLocaleString('ko-KR')}{d.unit ?? unit}</span>
        </li>
      ))}
    </ul>
  )
}
/** 아직 아무것도 없는 자리 */
export const Blank = ({ art, title, children }: { art: ArtId; title: string; children?: ReactNode }) => <div className="blank"><span aria-hidden="true"><Pix a={art} s={4} /></span><p><b>{title}</b></p>{children && <p className="sub">{children}</p>}</div>
