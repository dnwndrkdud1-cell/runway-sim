import { ART } from './art'
import { PH, PW, founder, person, type Expr, type Look } from './people'
import { K, Px, sprite } from './px'
import { city, desk, plane, sky } from './scenery'
import type { Frame } from './Stage'

/* ───────── 제목 글자 ─────────
 * RUNWAY의 A는 이륙하는 종이비행기다. 글자마다 20×24칸 안에 사각형으로 짠다. */
type R = [number, number, number, number]
const GLYPH: Record<string, { w: number; r: R[] }> = {
  R: { w: 20, r: [[0, 1, 6, 23], [1, 0, 17, 6], [14, 1, 6, 13], [18, 2, 2, 10], [1, 10, 17, 5], [9, 14, 6, 4], [12, 17, 7, 7], [11, 16, 6, 4]] },
  U: { w: 20, r: [[0, 0, 6, 21], [14, 0, 6, 21], [2, 18, 16, 6], [1, 19, 18, 4]] },
  N: { w: 21, r: [[0, 0, 6, 24], [15, 0, 6, 24], [5, 3, 4, 8], [8, 7, 4, 8], [11, 11, 5, 8]] },
  W: { w: 27, r: [[0, 0, 6, 21], [21, 0, 6, 21], [10, 7, 7, 14], [2, 18, 10, 6], [15, 18, 10, 6], [1, 19, 12, 4], [14, 19, 12, 4]] },
  Y: { w: 20, r: [[0, 0, 6, 10], [14, 0, 6, 10], [1, 7, 18, 5], [3, 10, 14, 4], [7, 13, 6, 11]] },
}
const inR = (r: R[], x: number, y: number) => r.some(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)
const PAD = 3, DEEP = 4
/** 0 밖, 1 얼굴, 2 두께, 3 테두리 */
function solid(w: number, face: (x: number, y: number) => boolean) {
  const W = w + PAD * 2, H = 24 + PAD * 2 + DEEP, at = (x: number, y: number) => face(x - PAD, y - PAD)
  const body = (x: number, y: number) => { for (let d = 0; d <= DEEP; d++) if (at(x, y - d)) return true; return false }
  return { W, H, kind: (x: number, y: number) => { if (at(x, y)) return 1; if (body(x, y)) return 2; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) if (i * i + j * j <= 5 && body(x + i, y + j)) return 3; return 0 } }
}
function letter(ch: string): HTMLCanvasElement {
  if (ch === 'A') {
    const half = (y: number) => 1 + y * 0.5
    const face = (x: number, y: number) => { if (y < 0 || y > 23) return false; const d = Math.abs(x - 12); return d <= half(y) && !(y > 19 && d < (y - 19) * 1.5) }
    const m = solid(25, face)
    return sprite('logo|A', m.W, m.H, g => {
      for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
        const k = m.kind(x, y), X = x - PAD, Y = y - PAD
        if (k === 3) g.p(x, y, '#12163A')
        else if (k === 2) g.p(x, y, face(X, Y - DEEP + 1) ? '#9C2733' : '#D8434B')
        else if (k === 1) g.p(x, y, X === 12 ? '#5B6CB8' : X < 12 ? (X > 12 - Y * 0.16 ? '#C6D2F4' : '#FFFFFF') : X < 12 + Y * 0.16 ? '#8FA2DC' : '#DCE5FB')
      }
    })
  }
  const q = GLYPH[ch], m = solid(q.w, (x, y) => inR(q.r, x, y))
  return sprite(`logo|${ch}`, m.W, m.H, g => {
    for (let y = 0; y < m.H; y++) for (let x = 0; x < m.W; x++) {
      const k = m.kind(x, y), X = x - PAD, Y = y - PAD
      if (k === 3) g.p(x, y, '#12163A')
      else if (k === 2) g.p(x, y, inR(q.r, X, Y - DEEP + 1) ? '#9C2733' : '#D8434B')
      else if (k === 1) g.p(x, y, Y >= 21 ? '#F2A93B' : Y >= 17 ? '#FFD25E' : Y >= 13 ? ((X + Y) % 2 ? '#FFD25E' : '#FFF1C4') : Y >= 9 ? ((X + Y) % 2 ? '#FFF1C4' : '#FFFFFF') : '#FFFFFF')
    }
  })
}
const WORD = [...'RUNWAY']
const width = (ch: string) => (ch === 'A' ? 25 : GLYPH[ch].w)
export const LOGO_W = WORD.reduce((a, c) => a + width(c) + 2, -2), LOGO_H = 24 + DEEP + PAD
/** 글자가 하나씩 떨어져 자리를 잡고, 가끔 빛이 지나간다 */
export function drawLogo(g: Px, cx: number, y: number, t: number, still: boolean) {
  let x = Math.round(cx - LOGO_W / 2)
  WORD.forEach((ch, i) => {
    const s = still ? 9 : t - 0.15 - i * 0.09, k = Math.min(1, Math.max(0, s / 0.34))
    if (k > 0) {
      const fall = k < 1 ? -Math.round((1 - k) * (1 - k) * (y + 46)) : s < 0.44 ? 2 : s < 0.52 ? -1 : 0
      const im = letter(ch), X = x - PAD, Y = y - PAD + fall
      g.img(im, X, Y)
      const sweep = still ? -99 : ((t - 1.4) % 6) * 150 - (x - (cx - LOGO_W / 2))
      if (t > 1.4 && sweep > -14 && sweep < width(ch) + 26) {
        const q = GLYPH[ch]
        for (let j = 0; j < 24; j++) for (let w = 0; w < 4; w++) { const a = Math.round(sweep - j * 0.5) + w; if (ch === 'A' ? Math.abs(a - 12) <= 1 + j * 0.5 && !(j > 19 && Math.abs(a - 12) < (j - 19) * 1.5) : inR(q.r, a, j)) g.p(x + a, y + j + fall, '#FFFFFF') }
      }
    }
    x += width(ch) + 2
  })
}

/* ───────── 옥상 활주로의 새벽 ───────── */
const star = (n: number) => { const v = Math.sin(n * 91.7 + 3.1) * 9973.1; return v - Math.floor(v) }
const stand = (g: Px, im: HTMLCanvasElement, x: number, foot: number) => g.img(im, x - Math.floor(PW / 2), foot - PH + 1)
const blinkAt = (t: number, k: number): Expr => ((t + k * 1.7) % 4.1 < 0.14 ? 'blink' : 'ok')

/** 건물 앞벽. 차림표 뒤에 깔린다. */
function facade(g: Px, W: number, y: number, h: number, t: number, still: boolean) {
  g.img(sprite(`facade|${W}|${h}`, W, h, q => {
    q.r(0, 0, W, h, '#1C2350')
    for (let j = 9; j < h; j += 6) for (let i = (Math.floor(j / 6) % 2) * 7 - 3; i < W; i += 14) { q.r(i, j, 13, 1, '#222A5E'); q.r(i + 13, j - 5, 1, 5, '#222A5E') }
    q.r(0, 0, W, 2, '#6A78B8'); q.r(0, 2, W, 5, '#38447F'); q.r(0, 7, W, 2, '#12163A')
    for (let i = 2; i < W; i += 10) q.r(i, 3, 5, 3, '#445193')
  }), 0, y)
  const n = Math.max(2, Math.floor((W - 6) / 34)), gap = W / n
  for (let r = 0, yy = y + 16; yy < y + h - 6; r++, yy += 34) for (let i = 0; i < n; i++) {
    const x = Math.round(gap * (i + 0.5)) - 9, k = star(i * 7 + r * 13 + 2), on = k > 0.42
    g.r(x - 1, yy - 1, 20, 22, '#12163A'); g.r(x, yy, 18, 20, on ? '#F4B95A' : '#2A3368')
    if (on) {
      g.r(x, yy, 18, 6, '#FFDC8C'); g.dither(x, yy + 6, 18, 3, '#F4B95A', '#FFDC8C', 2)
      const p = still ? 6 : ((t * (3 + k * 4) + k * 40) % 34) - 8
      if (k > 0.7) { const a = Math.max(0, Math.round(p)), b = Math.min(18, Math.round(p) + 7); if (b > a) { g.r(x + a, yy + 9, b - a, 6, '#8A5A32'); g.r(x + Math.min(17, a + 1), yy + 15, Math.max(0, b - a - 2), 5, '#8A5A32') } }
    } else g.r(x, yy, 18, 1, '#38447F')
    g.r(x + 8, yy, 2, 20, '#12163A'); g.r(x, yy + 10, 18, 1, '#12163A'); g.r(x - 2, yy + 21, 22, 2, '#445193')
  }
}

export interface TitleSpot { roof: number; logo: number }
/** 차림표가 들어갈 자리를 남기고 옥상 높이를 정한다 */
export function titleSpot(W: number, H: number, menu: number): TitleSpot {
  const roof = Math.round(Math.max(H * 0.36, Math.min(H * 0.6, H - menu)))
  return { roof, logo: Math.max(9, Math.round((roof - 72 - LOGO_H) * 0.42) + 4) }
}
export function drawTitle(g: Px, f: Frame, crew: Look[], spot: TitleSpot) {
  const { W, H, t, still } = f, { roof, logo } = spot, back = roof - 33
  sky(g, 'dawn', 0, 0, W, back + 2)
  for (let i = 0; i < Math.round(W / 5); i++) { const x = star(i) * W, y = star(i + 40) * back * 0.55; if (Math.floor(t * 1.5 + i) % 6) g.p(x, y, i % 4 ? '#8F96C9' : '#fff') }
  // 달
  const mx = Math.round(W * 0.84), my = Math.round(Math.max(logo + LOGO_H + 16, back * 0.62))
  for (let y = -8; y <= 8; y++) { const w = Math.floor(Math.sqrt(64 - y * y)); g.r(mx - w, my + y, w * 2 + 1, 1, '#FFF1CF') }
  g.r(mx - 3, my - 4, 4, 3, '#E9D7A8'); g.r(mx + 2, my + 1, 3, 2, '#E9D7A8'); g.r(mx - 4, my + 3, 2, 2, '#E9D7A8')
  // 구름
  for (let i = 0; i < 3; i++) { const y = Math.round(back * (0.5 + i * 0.13)), x = Math.round(((star(i + 60) * W + (still ? 0 : t * (1.6 + i))) % (W + 60)) - 40), c = ['#A8657E', '#D9826E', '#F2B27A'][i]; g.r(x + 6, y - 2, 14, 2, c); g.r(x, y, 34, 2, c); g.r(x + 10, y + 2, 30, 1, c) }
  const tall = Math.min(64, Math.round(back * 0.42))
  city(g, 0, back, W, tall, 17, true); city(g, 0, back + 2, W, Math.round(tall * 0.58), 88, true, true)
  for (let i = 0; i < 3; i++) if (Math.floor(t * 1.2 + i) % 3 === 0) g.r(Math.round(W * (0.2 + i * 0.31)), back - Math.round(tall * (0.86 - i * 0.12)), 1, 1, '#FF6A60')
  // 옥상
  g.r(0, back, W, 2, '#8E9BD6'); g.r(0, back + 2, W, 3, '#4A578F'); g.r(0, back + 5, W, 1, K); g.r(0, back + 6, W, 28, '#343E74')
  for (let x = 0; x < W; x += 24) g.r(x, back + 6, 1, 28, '#2E3768')
  g.r(0, back + 15, W, 15, '#1D2145'); g.r(0, back + 15, W, 1, '#7382C2'); g.r(0, back + 29, W, 1, '#7382C2')
  for (let x = 5; x < W; x += 16) g.r(x, back + 22, 8, 1, '#D7DEFA')
  for (let x = 7, i = 0; x < W; x += 14, i++) { const on = !still && (((Math.floor(t * 11) - i) % 12) + 12) % 12 < 2; for (const y of [back + 13, back + 31]) { g.r(x, y, 2, 2, on ? '#FFF6D2' : '#F0A63C'); if (on) { g.r(x - 1, y, 4, 1, '#FFD25E'); g.p(x, y - 1, '#FFD25E'); g.p(x, y + 2, '#FFD25E') } } }
  // 책상, 스탠드, 이력서 더미
  const n = Math.min(3, crew.length), span = 58 + n * 23, x0 = Math.max(4, Math.round(W * 0.44 - span / 2))
  g.c.globalAlpha = 0.2; for (let i = 0; i < 13; i++) g.r(x0 + 12 - i, back - 11 + i * 2, 18 + i * 2, 2, '#FFE9A8'); g.c.globalAlpha = 1
  desk(g, x0 + 20, back + 6, true)
  g.r(x0 + 8, back - 13, 2, 19, '#7B84A6'); g.r(x0 + 9, back - 15, 9, 2, '#7B84A6'); g.r(x0 + 15, back - 14, 8, 4, '#FFD25E'); g.r(x0 + 14, back - 10, 10, 1, '#FFF3C4')
  for (let i = 0; i < 10; i++) { const x = x0 + 19 + ((i * 7) % 3), k = still || t > 0.5 + i * 0.07 ? 0 : 99; if (k) continue; g.r(x, back + 5 - i, 14, 1, K); g.r(x + 1, back + 5 - i, 12, 1, i % 2 ? '#fff' : '#C9D0E6') }
  const p = still ? 0.74 : ((t + 5.2) % 8.5) / 7, up = p > 0.42 && p < 1
  stand(g, person(founder(), up ? 'cheer' : 'stand', up ? 'happy' : blinkAt(t, 1)), x0 + 52, back + 21)
  crew.slice(0, n).forEach((L, i) => { const x = x0 + 76 + i * 23, hop = up && !still ? -Math.abs(Math.round(Math.sin(t * 9 + i) * 3)) : 0; if (x < W - 6) stand(g, person(L, up ? 'cheer' : Math.floor(t * 2 + i) % 7 === 0 ? 'wave' : 'stand', up ? 'happy' : blinkAt(t, i + 2)), x, back + 21 + hop) })
  if (!still) for (let i = 0; i < 4; i++) { const q = (t * 0.09 + i * 0.27) % 1, x = x0 + 26 + q * W * 0.8, y = back - 4 - Math.sin(q * 6 + i) * 13 - q * back * 0.5; g.art(Math.floor(t * 4 + i) % 2 ? ['.wwww', 'wwwl.', 'llll.'] : ['.ww..', 'wwwl.', '..ll.'], x, y) }
  facade(g, W, roof, H - roof, t, still)
  takeoff(g, W, back + 22, p, still)
  drawLogo(g, W / 2, logo, t, still)
}
/** 활주로를 달려 떠오르는 종이비행기 */
export function takeoff(g: Px, W: number, y0: number, p: number, still = false) {
  if (p < 0 || p > 1) return
  const run = 0.42, at = (q: number): [number, number] => { if (q < run) { const k = q / run; return [-14 + k * k * W * 0.62, y0] } const k = (q - run) / (1 - run); return [W * 0.62 - 14 + k * W * 0.72, y0 - k * k * (y0 + 30) - k * 6] }
  const [x, y] = at(p)
  if (!still) for (let i = 1; i < 16; i++) { const q = p - i * 0.016; if (q < 0) break; const [a, b] = at(q); if (i % 2) g.r(a - 10, b + 3, 2, 1, i < 7 ? '#fff' : '#AEB6E6') }
  plane(g, x, y)
}
export { ART }
