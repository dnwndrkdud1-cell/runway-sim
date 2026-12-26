import { K, Px } from './px'

/** 무대 안 글자. 도트 글꼴을 제 크기로 찍고 흐린 가장자리를 없애 다른 그림과 결을 맞춘다. */
export type Face = 'px' | 'dot' | 'mini'
const FONT: Record<Face, string> = { px: "700 12px 'RW Pixel'", dot: "15px 'RW Dot'", mini: "12px 'RW Mini'" }
const SIZE: Record<Face, number> = { px: 12, dot: 15, mini: 12 }
const cache = new Map<string, HTMLCanvasElement>()
let ready = false
if (typeof document !== 'undefined' && document.fonts) Promise.all(Object.values(FONT).map(f => document.fonts.load(f, '가'))).then(() => { ready = true; cache.clear() }).catch(() => {})

export function write(text: string, face: Face, col: string, line?: string): HTMLCanvasElement {
  const key = `${text}|${face}|${col}|${line ?? ''}`, hit = cache.get(key)
  if (hit) return hit
  if (cache.size > 160) cache.clear()
  const c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })
  if (!x) return c
  x.font = FONT[face]
  const w = Math.max(1, Math.ceil(x.measureText(text).width)), h = SIZE[face] + 4, p = line ? 1 : 0
  c.width = w + p * 2
  c.height = h + p * 2
  x.font = FONT[face]
  x.textBaseline = 'alphabetic'
  x.fillStyle = '#000'
  x.fillText(text, p, SIZE[face] + p)
  const d = x.getImageData(0, 0, c.width, c.height), on = (i: number, j: number) => i >= 0 && j >= 0 && i < c.width && j < c.height && d.data[(j * c.width + i) * 4 + 3] > 110
  const mark: [number, number, string][] = []
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    if (on(i, j)) mark.push([i, j, col])
    else if (line && (on(i - 1, j) || on(i + 1, j) || on(i, j - 1) || on(i, j + 1) || on(i - 1, j - 1) || on(i + 1, j - 1) || on(i - 1, j + 1) || on(i + 1, j + 1))) mark.push([i, j, line])
  }
  x.clearRect(0, 0, c.width, c.height)
  for (const [i, j, k] of mark) { x.fillStyle = k; x.fillRect(i, j, 1, 1) }
  if (ready) cache.set(key, c)
  return c
}
/** 가운데 맞춤 글자. 폭이 넘치면 줄인다. */
export function label(g: Px, text: string, cx: number, y: number, face: Face, col: string, o: { line?: string; max?: number; align?: 'left' | 'center' | 'right' } = {}) {
  let t = text, im = write(t, face, col, o.line)
  while (o.max && im.width > o.max && t.length > 1) { t = t.slice(0, -1); im = write(t + '…', face, col, o.line) }
  g.img(im, o.align === 'left' ? cx : o.align === 'right' ? cx - im.width : cx - Math.floor(im.width / 2), y)
  return im.width
}
/** 매단 간판 */
export function sign(g: Px, text: string, cx: number, y: number, max: number, sway = 0) {
  const im = write(text, 'px', '#1B1E33'), w = Math.min(max, Math.max(56, im.width + 16)), x = Math.round(cx - w / 2 + sway)
  g.r(x + 8, 0, 1, y, '#8E9BD6'); g.r(x + w - 9, 0, 1, y, '#8E9BD6')
  g.r(x + 1, y, w - 2, 21, K); g.r(x, y + 1, w, 19, K); g.r(x + 1, y + 1, w - 2, 19, '#C08552'); g.r(x + 2, y + 2, w - 4, 1, '#EBC08A'); g.r(x + 3, y + 4, w - 6, 13, '#FFF1CF'); g.r(x + 3, y + 4, w - 6, 1, '#FFFFFF')
  g.p(x + 5, y + 6, '#C08552'); g.p(x + w - 6, y + 6, '#C08552')
  label(g, text, x + Math.floor(w / 2), y + 4, 'px', '#1B1E33', { max: w - 12 })
}
