import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Px } from './px'

export interface Frame { t: number; dt: number; W: number; H: number; still: boolean }
export interface StageProps {
  /** 세로 점 수. 비우면 담긴 상자를 가득 채운다. */
  h?: number | ((cssWidth: number) => number)
  label: string
  draw: (g: Px, f: Frame) => void
  still: boolean
  className?: string
  style?: CSSProperties
  /** 점 하나의 크기(px). 기본은 상자가 클수록 크게 잡아 장면의 짜임을 휴대폰과 같게 둔다 */
  unit?: (cssWidth: number, cssHeight: number) => number
  /** 초당 그림 수. 손으로 겨루는 장면만 높인다. */
  fps?: number
  children?: (size: { W: number; H: number; u: number }) => ReactNode
}
const FPS = 24

/** 도트 무대. 보일 때만 움직이고, 움직임을 줄인 기기에서는 바뀔 때 한 장만 그린다. */
export function Stage({ h, label, draw, still, className, style, unit, fps = FPS, children }: StageProps) {
  const wrap = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null)
  const [size, setSize] = useState({ W: 0, H: 0, u: 2 })
  const fn = useRef(draw)
  fn.current = draw
  useLayoutEffect(() => {
    const el = wrap.current
    if (!el) return
    const fit = () => {
      const w = el.clientWidth, b = el.clientHeight
      if (!w || (h === undefined && !b)) return
      const u = unit ? unit(w, b) : h === undefined ? Math.max(2, Math.min(6, Math.floor(Math.min(w / 186, b / 96)))) : w < 560 ? 2 : 3, W = Math.ceil(w / u), H = h === undefined ? Math.ceil(b / u) : typeof h === 'function' ? h(w) : h
      setSize(s => (s.W === W && s.H === H && s.u === u ? s : { W, H, u }))
    }
    fit()
    if (typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [h, unit])

  useEffect(() => {
    const c = cv.current, x = c?.getContext('2d')
    if (!c || !x || !size.W) return
    x.imageSmoothingEnabled = false
    const g = new Px(x), t0 = performance.now()
    const paint = (now: number, dt: number) => { x.clearRect(0, 0, size.W, size.H); fn.current(g, { t: still ? 4 : (now - t0) / 1000, dt, W: size.W, H: size.H, still }) }
    if (still) { paint(t0, 0); return }
    let raf = 0, last = 0, seen = true
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop)
      if (!seen || document.hidden || now - last < 1000 / fps - 2) return
      const dt = last ? Math.min(0.12, (now - last) / 1000) : 0
      last = now
      paint(now, dt)
    }
    raf = requestAnimationFrame(loop)
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting }) : null
    io?.observe(c)
    return () => { cancelAnimationFrame(raf); io?.disconnect() }
  }, [size, still, fps])
  // 멈춘 화면은 상태가 바뀔 때마다 다시 그린다
  useEffect(() => {
    const c = cv.current, x = c?.getContext('2d')
    if (!still || !c || !x || !size.W) return
    x.imageSmoothingEnabled = false
    x.clearRect(0, 0, size.W, size.H)
    draw(new Px(x), { t: 4, dt: 0, W: size.W, H: size.H, still })
  })
  return (
    <div ref={wrap} className={className ? `stage ${className}` : 'stage'} style={{ height: h !== undefined && size.H ? size.H * size.u : undefined, ...style }}>
      <canvas ref={cv} width={size.W || 1} height={size.H || 1} role="img" aria-label={label} style={{ width: size.W * size.u, height: size.H * size.u }} />
      {size.W > 0 && children?.(size)}
    </div>
  )
}
