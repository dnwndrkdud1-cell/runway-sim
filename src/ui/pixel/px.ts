/** 도트 그림 도구. 모든 그림은 이 파일의 점 찍기로만 만들고, 외부 이미지는 쓰지 않는다. */
export type Ctx = CanvasRenderingContext2D
export const PAL: Record<string, string> = {
  k: '#1B1E33', w: '#FFFFFF', l: '#DCE0EE', g: '#9AA2BD', d: '#565E7D', i: '#384063', x: '#10142E',
  n: '#2B3A8C', b: '#4F6BD6', c: '#8CC7F2', t: '#2C9C95', m: '#9CE0C0', e: '#3E9B5F', f: '#256B45',
  y: '#FFD25E', o: '#F08A3C', r: '#D8434B', q: '#9C2733', p: '#F7A6B0', v: '#80508F',
  u: '#6E4430', a: '#C08552', s: '#EBC08A', h: '#FFF1CF',
}
export const K = PAL.k

/** 정수 좌표로만 찍는 붓 */
export class Px {
  constructor(public c: Ctx, public ox = 0, public oy = 0, public flip = 0) {}
  r(x: number, y: number, w: number, h: number, col: string) {
    this.c.fillStyle = col
    this.c.fillRect(Math.round(this.ox + (this.flip ? this.flip - x - w : x)), Math.round(this.oy + y), w, h)
  }
  p(x: number, y: number, col: string) { this.r(x, y, 1, 1, col) }
  /** 글자 한 칸이 점 하나인 그림. '.'은 비운다. */
  art(rows: string[], x: number, y: number, swap?: Record<string, string>) {
    for (let j = 0; j < rows.length; j++) {
      const s = rows[j]
      for (let i = 0; i < s.length;) {
        const ch = s[i]
        let n = 1
        while (i + n < s.length && s[i + n] === ch) n++
        if (ch !== '.') this.r(x + i, y + j, n, 1, swap?.[ch] ?? PAL[ch] ?? '#f0f')
        i += n
      }
    }
  }
  /** 테두리 있는 상자 */
  box(x: number, y: number, w: number, h: number, fill: string, line = K) { this.r(x, y, w, h, line); this.r(x + 1, y + 1, w - 2, h - 2, fill) }
  /** 모서리를 한 점 깎은 상자 */
  soft(x: number, y: number, w: number, h: number, fill: string, line = K) { this.r(x + 1, y, w - 2, h, line); this.r(x, y + 1, w, h - 2, line); this.r(x + 1, y + 1, w - 2, h - 2, fill) }
  /** 두 색을 점무늬로 섞는다 (단계 0~4) */
  dither(x: number, y: number, w: number, h: number, a: string, b: string, step: number) {
    this.r(x, y, w, h, a)
    if (step <= 0) return
    if (step >= 4) { this.r(x, y, w, h, b); return }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const on = step === 1 ? (i % 4 === 0 && j % 2 === 0) || (i % 4 === 2 && j % 2 === 1) : step === 2 ? (i + j) % 2 === 0 : !((i % 4 === 0 && j % 2 === 0) || (i % 4 === 2 && j % 2 === 1))
      if (on) this.p(x + i, y + j, b)
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, col: string) {
    let x = Math.round(x0), y = Math.round(y0)
    const X = Math.round(x1), Y = Math.round(y1), dx = Math.abs(X - x), dy = -Math.abs(Y - y), sx = x < X ? 1 : -1, sy = y < Y ? 1 : -1
    let e = dx + dy
    for (let n = 0; n < 900; n++) {
      this.p(x, y, col)
      if (x === X && y === Y) return
      const e2 = 2 * e
      if (e2 >= dy) { e += dy; x += sx }
      if (e2 <= dx) { e += dx; y += sy }
    }
  }
  img(b: HTMLCanvasElement, x: number, y: number) { if (b.width && b.height) this.c.drawImage(b, Math.round(this.ox + x), Math.round(this.oy + y)) }
}

const cache = new Map<string, HTMLCanvasElement>()
/** 한 번 그린 그림은 다시 그리지 않는다. */
export function sprite(key: string, w: number, h: number, draw: (g: Px) => void, flip = false): HTMLCanvasElement {
  const k = flip ? key + '<' : key
  const hit = cache.get(k)
  if (hit) return hit
  if (cache.size > 900) cache.clear()
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')
  if (x) draw(new Px(x, 0, 0, flip ? w : 0))
  cache.set(k, c)
  return c
}

/** 두 색 사이 */
export function mix(a: string, b: string, t: number): string {
  const p = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16)
  return '#' + [0, 1, 2].map(i => Math.round(p(a, i) + (p(b, i) - p(a, i)) * t).toString(16).padStart(2, '0')).join('')
}
