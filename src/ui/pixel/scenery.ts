import { ART } from './art'
import { K, Px, mix, sprite } from './px'

/* ───────── 하늘과 도시 ───────── */
export const SKY = {
  night: ['#10142E', '#151B3E', '#1C2454', '#28346F', '#3A4887'], dawn: ['#1B2150', '#3B3472', '#7F4A7E', '#D0676A', '#F7A65C', '#FFDD92'], sunset: ['#2E3068', '#6F447C', '#C95F69', '#F2955A', '#FFD07A'],
  spring: ['#86C3F0', '#A5D5F3', '#C6E5F3', '#E7F1E8', '#FBE9DF'], summer: ['#4B9FE6', '#70B8ED', '#99CFF3', '#C0E3F6', '#E2F3F6'], autumn: ['#78ACDC', '#A3C7E1', '#D4DBD3', '#F3DBB0', '#F6C485'], winter: ['#9DB2CF', '#B6C6DB', '#CCD7E5', '#DFE6EE', '#EEF1F4'], storm: ['#0F1322', '#1B2136', '#2A3249', '#3D4760', '#566178'],
} as const
export type SkyId = keyof typeof SKY
export const seasonOf = (month: number): SkyId => (month <= 2 || month === 12 ? 'winter' : month <= 5 ? 'spring' : month <= 8 ? 'summer' : 'autumn')

export function sky(g: Px, id: SkyId, x: number, y: number, w: number, h: number) {
  g.img(sprite(`sky|${id}|${w}|${h}`, w, h, q => {
    const c = SKY[id], n = c.length, b = h / n
    for (let i = 0; i < n; i++) q.r(0, Math.floor(i * b), w, Math.ceil(b) + 1, c[i])
    for (let i = 0; i + 1 < n; i++) {
      const at = Math.floor((i + 1) * b), d = Math.max(1, Math.min(4, Math.floor(b / 4)))
      q.dither(0, at - d * 2, w, d, c[i], c[i + 1], 1); q.dither(0, at - d, w, d, c[i], c[i + 1], 2); q.dither(0, at, w, d, c[i], c[i + 1], 3)
    }
  }), x, y)
}
const rnd = (n: number) => { const v = Math.sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }
/** 도시 한 줄. 낮과 밤의 색만 다르고 건물은 같다. */
export function city(g: Px, x: number, base: number, w: number, tall: number, seed: number, night: boolean, near = false) {
  g.img(sprite(`city|${w}|${tall}|${seed}|${night}|${near}`, w, tall, q => {
    const body = night ? (near ? '#141939' : '#1E2650') : near ? '#8296BC' : '#A7B9D6', lit = night ? '#FFD25E' : near ? '#B9C7DF' : '#C3D0E4'
    for (let i = -4, k = 0; i < w; k++) {
      const bw = 7 + Math.floor(rnd(seed + k) * 10), bh = Math.floor(tall * (0.35 + 0.65 * rnd(seed + k * 3 + 1))), top = tall - bh
      q.r(i, top, bw, bh, body)
      if (rnd(seed + k * 5) > 0.6) q.r(i + Math.floor(bw / 2), top - 3, 1, 3, body)
      for (let yy = top + 3; yy < tall - 2; yy += 4) for (let xx = i + 2; xx < i + bw - 2; xx += 3) if (rnd(seed + xx * 13 + yy * 7) > (night ? 0.55 : 0.4)) q.r(xx, yy, 1, 2, lit)
      i += bw + (rnd(seed + k * 9) > 0.7 ? 2 : 0)
    }
  }), x, base - tall)
}
/** 계절마다 다른 것이 날린다 */
export function weather(g: Px, id: SkyId, x: number, y: number, w: number, h: number, t: number) {
  if (id === 'summer') { const q = (t * 3) % (w + 24) - 14; cloud(g, x + q, y + 4, x, w); return }
  if (id === 'storm') {
    // 비스듬히 긋는 비
    for (let i = 0; i < Math.round(w / 5); i++) { const s = 60 + rnd(i) * 40, yy = (t * s + rnd(i + 3) * h) % h, xx = (rnd(i + 7) * w + (h - yy) * 0.35) % w; g.r(x + xx, y + yy, 1, Math.min(3, h - yy), '#A9B8DC') }
    return
  }
  const n = id === 'winter' ? 9 : id === 'spring' || id === 'autumn' ? 5 : 0
  for (let i = 0; i < n; i++) {
    const s = 5 + rnd(i) * 6, yy = (t * s + rnd(i + 3) * h) % h, xx = (rnd(i + 7) * w + Math.sin(t + i) * 3 + yy * 0.4) % w
    g.p(x + Math.max(0, xx), y + yy, id === 'winter' ? '#fff' : id === 'spring' ? '#F7A6B0' : '#D9692B')
  }
}
function cloud(g: Px, x: number, y: number, cx: number, cw: number) {
  for (const [dx, dy, w] of [[3, 0, 6], [1, 1, 11], [0, 2, 14]]) { const a = Math.max(cx, x + dx), b = Math.min(cx + cw, x + dx + w); if (b > a) g.r(a, y + dy, Math.round(b - a), 1, '#fff') }
}

/** flash: 번개가 치는 순간이면 하늘이 하얗게 뒤집힌다 */
export function pane(g: Px, x: number, y: number, w: number, h: number, id: SkyId, t: number, still = false, flash = false) {
  if (h < 6) return // 벽이 너무 낮으면 창을 내지 않는다
  const night = id === 'night' || id === 'sunset' || id === 'dawn' || id === 'storm'
  g.r(x - 2, y - 2, w + 4, h + 4, K); g.r(x - 1, y - 1, w + 2, h + 2, '#F5EDDC')
  sky(g, id, x, y, w, h)
  city(g, x, y + h, w, Math.floor(h * 0.62), 3, night); city(g, x, y + h, w, Math.floor(h * 0.4), 41, night, true)
  if (!still) weather(g, id, x, y, w, h, t)
  if (flash) {
    g.c.globalAlpha = 0.72; g.r(x, y, w, h, '#EAF0FF'); g.c.globalAlpha = 1
    let X = x + Math.floor(w * (0.3 + 0.4 * rnd(Math.floor(t)))), Y = y
    while (Y < y + h) { const s = 2 + Math.floor(rnd(Y + X) * 4), n = X + Math.round((rnd(X * 3 + Y) - 0.5) * 8); g.line(Math.max(x, Math.min(x + w - 1, X)), Y, Math.max(x, Math.min(x + w - 1, n)), Math.min(y + h - 1, Y + s), '#FFD25E'); X = n; Y += s }
  }
  for (let i = 1; i < Math.round(w / 26) + 1; i++) { const q = Math.round((i * w) / (Math.round(w / 26) + 1)); if (w > 30) g.r(x + q, y, 2, h, '#F5EDDC') }
  if (w <= 30) g.r(x + Math.floor(w / 2) - 1, y, 2, h, '#F5EDDC')
  g.r(x, y + Math.floor(h * 0.42), w, 1, '#F5EDDC')
  g.r(x - 3, y + h + 2, w + 6, 2, K); g.r(x - 2, y + h + 1, w + 4, 2, '#DCC7A0')
}

/* ───────── 숫자 (3×5) ───────── */
const D35 = [[7, 5, 5, 5, 7], [2, 6, 2, 2, 7], [7, 1, 7, 4, 7], [7, 1, 3, 1, 7], [5, 5, 7, 1, 1], [7, 4, 7, 1, 7], [7, 4, 7, 5, 7], [7, 1, 1, 2, 2], [7, 5, 7, 5, 7], [7, 5, 7, 1, 7]]
export function digits(g: Px, v: number | string, x: number, y: number, col: string) {
  let X = x
  for (const ch of String(v)) { const d = D35[Number(ch)]; if (d) for (let j = 0; j < 5; j++) for (let i = 0; i < 3; i++) if (d[j] & (4 >> i)) g.p(X + i, y + j, col); X += 4 }
  return X - x - 1
}

/* ───────── 가구 ───────── */
export function desk(g: Px, cx: number, y: number, boss = false) {
  const a = boss ? '#A8623E' : '#DDAA6C', b = boss ? '#7A4028' : '#BD8147', c = boss ? '#C98255' : '#F0CB95', x = cx - 16
  g.r(x, y, 32, 5, K); g.r(x + 1, y + 1, 30, 1, c); g.r(x + 1, y + 2, 30, 2, a)
  g.r(x + 1, y + 5, 30, 10, K); g.r(x + 2, y + 5, 28, 9, b); g.r(x + 2, y + 5, 28, 1, mix(b, '#1B1E33', 0.3))
  g.r(x + 20, y + 7, 9, 3, mix(b, '#1B1E33', 0.18)); g.r(x + 20, y + 11, 9, 3, mix(b, '#1B1E33', 0.18)); g.r(x + 24, y + 8, 1, 1, c); g.r(x + 24, y + 12, 1, 1, c)
  if (boss) { g.r(x + 5, y + 8, 11, 4, '#FFD25E'); g.r(x + 7, y + 9, 7, 1, '#9C6B1E'); g.r(x + 7, y + 11, 4, 1, '#C98A2B') }
}
export function laptop(g: Px, cx: number, y: number, on: boolean, blink: boolean) {
  g.r(cx - 6, y - 7, 12, 8, K); g.r(cx - 5, y - 6, 10, 6, '#7B84A6'); g.r(cx - 5, y - 6, 10, 1, '#A3ABC4'); g.r(cx - 1, y - 4, 2, 2, on ? (blink ? '#9CE0C0' : '#8CC7F2') : '#565E7D')
}
export function mug(g: Px, x: number, y: number, t: number, steam = true) {
  g.r(x, y - 4, 5, 5, K); g.r(x + 1, y - 3, 3, 3, '#D8434B'); g.p(x + 5, y - 2, K)
  if (steam) { const s = Math.floor(t * 3) % 3; g.p(x + 1 + (s % 2), y - 6, '#fff'); g.p(x + 2 - (s % 2), y - 8, '#E8EBF4') }
}
export function plant(g: Px, x: number, y: number, big = false) {
  const h = big ? 8 : 4
  for (let j = 0; j < h + 4; j++) g.r(x + 6, y - 8 - j, 1, 1, '#1F4F38')
  for (const [dx, dy, s] of big ? ([[6, 21, 4], [2, 16, 4], [10, 15, 4], [6, 13, 4]] as const) : ([[6, 15, 4], [3, 12, 3], [9, 11, 3]] as const)) { g.soft(x + dx - s, y - dy - s + 1, s * 2 + 1, s * 2, '#3E9B5F', '#1F4F38'); g.r(x + dx - 2, y - dy - s + 3, 2, 1, '#9CE0C0') }
  g.r(x + 1, y - 8, 11, 2, K); g.r(x + 2, y - 7, 9, 8, K); g.r(x + 2, y - 7, 9, 1, '#E58A5C'); g.r(x + 3, y - 5, 7, 5, '#C9643C')
}
export function safe(g: Px, x: number, y: number, open: boolean) {
  g.box(x, y - 19, 20, 19, '#7B84A6'); g.r(x + 1, y - 18, 18, 1, '#A3ABC4'); g.box(x + 3, y - 16, 14, 13, open ? '#1B1E33' : '#9AA2BD')
  if (open) { g.r(x + 5, y - 7, 10, 3, '#FFD25E'); g.r(x + 6, y - 9, 7, 2, '#F2B33C') } else { g.box(x + 7, y - 12, 6, 6, '#DCE0EE'); g.p(x + 9, y - 10, K); g.p(x + 10, y - 9, K) }
  g.r(x + 2, y, 3, 1, K); g.r(x + 15, y, 3, 1, K)
}
/** 동전 기둥: 버틸 수 있는 달수만큼 쌓인다 */
export function coins(g: Px, x: number, y: number, months: number, t: number) {
  const n = Math.max(0, Math.min(18, Math.round(months * 2)))
  for (let i = 0; i < n; i++) { const c = Math.floor(i / 6), j = i % 6, X = x + c * 8 + (j % 2), Y = y - 3 - j * 2; g.r(X, Y, 7, 3, K); g.r(X + 1, Y + 1, 5, 1, j % 3 === 0 ? '#FFE59A' : '#FFD25E') }
  if (n > 0 && Math.floor(t * 2) % 5 === 0) { const j = (n - 1) % 6, X = x + Math.floor((n - 1) / 6) * 8 + 5, Y = y - 5 - j * 2; g.p(X, Y - 1, '#fff'); g.p(X - 1, Y, '#fff'); g.p(X + 1, Y, '#fff'); g.p(X, Y + 1, '#fff') }
}
export function door(g: Px, x: number, y: number, open: number) {
  g.r(x, y - 36, 20, 36, K); g.r(x + 1, y - 35, 18, 35, '#8A5636'); g.r(x + 3, y - 33, 14, 33, open > 0 ? '#2B2F4F' : '#B57A4B')
  if (open > 0) { g.r(x + 3, y - 33, 14, 33, '#FFE7B0'); g.dither(x + 3, y - 12, 14, 12, '#FFE7B0', '#F3C97C', 2); g.r(x + 3, y - 33, 4, 33, '#9C6238'); g.r(x + 7, y - 33, 1, 33, K) }
  else { g.r(x + 5, y - 30, 10, 11, '#CFE2FA'); g.r(x + 5, y - 30, 10, 11, K); g.r(x + 6, y - 29, 8, 9, '#BFD8F5'); g.r(x + 7, y - 28, 2, 4, '#fff'); g.r(x + 14, y - 15, 2, 3, '#FFD25E'); g.r(x + 5, y - 14, 8, 11, '#A66B40') }
}
export function rack(g: Px, x: number, y: number, pct: number, released: boolean, t: number, bad: boolean) {
  g.box(x, y - 34, 18, 34, '#2E3558'); g.r(x + 1, y - 33, 16, 1, '#565E7D')
  for (let j = 0; j < 4; j++) {
    const Y = y - 30 + j * 7
    g.r(x + 2, Y, 14, 5, '#1B1E33'); g.r(x + 3, Y + 1, 7, 1, '#384063'); g.r(x + 3, Y + 3, 5, 1, '#384063')
    for (let i = 0; i < 2; i++) { const on = Math.sin(t * (5 + i * 3) + j * 2.1 + i) > 0; g.r(x + 11 + i * 3, Y + 1, 2, 2, bad ? (on ? '#FF6B5E' : '#7A2A33') : released ? (on ? '#7CF0A6' : '#2F7D5B') : on ? '#FFD25E' : '#7A6430') }
  }
  g.r(x + 2, y - 3, 14, 2, '#1B1E33'); g.r(x + 2, y - 3, Math.round(14 * Math.min(1, pct)), 2, released ? '#7CF0A6' : '#8CC7F2')
}
export interface Note { c: 'y' | 'g' | 'r' }
export function board(g: Px, x: number, y: number, w: number, notes: Note[], t: number) {
  g.box(x, y, w, 24, '#FBFCFF'); g.r(x + 1, y + 22, w - 2, 1, '#C9D0E2'); g.r(x + 3, y + 24, w - 6, 2, '#7B84A6')
  notes.slice(0, Math.floor((w - 6) / 7) * 3).forEach((n, i) => {
    const per = Math.floor((w - 6) / 7), X = x + 4 + (i % per) * 7, Y = y + 3 + Math.floor(i / per) * 6 + (n.c === 'r' && Math.floor(t * 6) % 2 ? -1 : 0)
    g.r(X, Y, 5, 5, n.c === 'y' ? '#FFD25E' : n.c === 'g' ? '#9CE0C0' : '#F08A8A'); g.r(X + 1, Y + 2, 3, 1, 'rgba(27,30,51,.35)')
  })
  if (!notes.length) { g.line(x + 5, y + 17, x + 12, y + 12, '#C9D0E2'); g.line(x + 12, y + 12, x + 18, y + 14, '#C9D0E2'); g.line(x + 18, y + 14, x + w - 6, y + 6, '#C9D0E2') }
}
export function calendar(g: Px, x: number, y: number, month: number, flip: number) {
  g.box(x, y, 17, 18, '#fff'); g.r(x + 1, y + 1, 15, 5, '#D8434B'); g.r(x + 4, y - 2, 1, 4, K); g.r(x + 12, y - 2, 1, 4, K)
  const w = month >= 10 ? 7 : 3
  digits(g, month, x + Math.floor((17 - w) / 2) + 1, y + 9, K)
  if (flip > 0) { const h = Math.round(11 * (1 - Math.abs(flip * 2 - 1))) + 1; g.r(x + 1, y + 6, 15, h, '#F2F4FB'); g.r(x + 1, y + 6 + h, 15, 1, K) }
}
export function clock(g: Px, x: number, y: number, turn: number) {
  g.soft(x, y, 13, 13, '#fff'); g.r(x + 6, y + 2, 1, 1, '#9AA2BD'); g.r(x + 6, y + 10, 1, 1, '#9AA2BD'); g.r(x + 2, y + 6, 1, 1, '#9AA2BD'); g.r(x + 10, y + 6, 1, 1, '#9AA2BD')
  const a = turn * Math.PI * 2, b = a / 12
  g.line(x + 6, y + 6, x + 6 + Math.sin(a) * 4, y + 6 - Math.cos(a) * 4, '#565E7D'); g.line(x + 6, y + 6, x + 6 + Math.sin(b) * 2.6, y + 6 - Math.cos(b) * 2.6, K); g.p(x + 6, y + 6, '#D8434B')
}
export function cooler(g: Px, x: number, y: number) { g.soft(x + 1, y - 27, 9, 11, '#8CC7F2'); g.r(x + 3, y - 25, 2, 6, '#D5EDFB'); g.box(x, y - 17, 11, 17, '#fff'); g.r(x + 3, y - 13, 2, 2, '#D8434B'); g.r(x + 6, y - 13, 2, 2, '#4F6BD6') }
export function shelf(g: Px, x: number, y: number, items: (keyof typeof ART)[]) { g.r(x, y, items.length * 13 + 3, 3, K); g.r(x + 1, y + 1, items.length * 13 + 1, 1, '#C08552'); items.forEach((k, i) => g.art(ART[k], x + 2 + i * 13, y - ART[k].length)) }

/** 말풍선 표시 */
export function emote(g: Px, cx: number, y: number, art: keyof typeof ART, pop: number) {
  const a = ART[art], w = a[0].length + 4, h = a.length + 4, lift = Math.round((1 - pop) * 4)
  if (pop <= 0) return
  g.soft(cx - Math.floor(w / 2), y - h - 3 + lift, w, h, '#fff'); g.r(cx - 1, y - 4 + lift, 3, 1, '#fff'); g.r(cx - 2, y - 4 + lift, 1, 1, K); g.r(cx + 2, y - 4 + lift, 1, 1, K); g.r(cx - 1, y - 3 + lift, 1, 1, K); g.r(cx + 1, y - 3 + lift, 1, 1, K); g.p(cx, y - 3 + lift, '#fff'); g.p(cx, y - 2 + lift, K)
  g.art(a, cx - Math.floor(w / 2) + 2, y - h - 1 + lift)
}

/** 큰 종이비행기 */
const PLANE = ['.....................kk', '.................kkkkwk', '.............kkkkwwwwk.', '.........kkkkwwwwwwlk..', '.....kkkkwwwwwwwwllk...', 'kkkkkwwwwwwwwwwlldk....', 'kwwwwwwwwwwkkkkldk.....', '.kkkwwwkkkkllllkk......', '....kkkkdllllkk........', '......kddllkk..........', '.......kkkk............']
export const plane = (g: Px, x: number, y: number) => g.art(PLANE, x - 11, y - 6)
export const PLANE_W = 23
