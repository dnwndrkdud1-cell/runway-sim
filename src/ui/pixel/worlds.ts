import { ART } from './art'
import { OfficeWorld, type Snapshot } from './office'
import { NPC, PH, PW, founder, person, type Expr, type Look } from './people'
import { K, Px, sprite } from './px'
import { city, desk, emote, pane, sky, type SkyId } from './scenery'
import type { Frame } from './Stage'
import { write } from './text'
import { takeoff } from './title'

const star = (n: number) => { const v = Math.sin(n * 91.7 + 3.1) * 9973.1; return v - Math.floor(v) }
const stand = (g: Px, im: HTMLCanvasElement, x: number, foot: number) => g.img(im, x - 13, foot - PH + 1)
/** 불빛 밖에 선 사람 */
const shaded = (L: Look, e: Expr) => sprite(`dim|${L.id}|${e}`, PW, PH, q => { q.img(person(L, 'stand', e), 0, 0); q.c.globalCompositeOperation = 'source-atop'; q.c.globalAlpha = 0.55; q.r(0, 0, PW, PH, '#1F2A5C'); q.c.globalAlpha = 1; q.c.globalCompositeOperation = 'source-over' })
const blinkAt = (t: number, k: number): Expr => ((t + k * 1.7) % 4.1 < 0.14 ? 'blink' : 'ok')

/* ───────── 옥상 활주로: 시작과 60개월의 끝 ───────── */
function roof(g: Px, f: Frame, id: SkyId, sun: number) {
  const { W, H, t } = f, base = H - 38
  sky(g, id, 0, 0, W, base)
  if (id === 'dawn' || id === 'night') for (let i = 0; i < 34; i++) { const x = star(i) * W, y = star(i + 40) * base * 0.5; if (Math.floor(t * 1.5 + i) % 6) g.p(x, y, i % 4 ? '#8F96C9' : '#fff') }
  if (sun > 0) { const r = 17, cx = Math.round(W * 0.62), cy = Math.round(base - 6 - sun * 20); for (let y = -r; y <= r; y++) { const w = Math.floor(Math.sqrt(r * r - y * y)); if (cy + y < base) g.r(cx - w, cy + y, w * 2 + 1, 1, y > 4 && y % 4 < 1 ? '#FFC46B' : '#FFE9A8') } }
  city(g, 0, base, W, 40, 17, id !== 'summer' && id !== 'spring'); city(g, 0, base + 2, W, 24, 88, id !== 'summer' && id !== 'spring', true)
  // 옥상 바닥과 활주로
  g.r(0, base, W, 4, K); g.r(0, base + 1, W, 2, '#565E8C'); g.r(0, base + 4, W, 34, '#2E3560')
  g.r(0, base + 14, W, 15, '#1D2145'); g.r(0, base + 14, W, 1, '#6A73A8'); g.r(0, base + 28, W, 1, '#6A73A8')
  for (let x = -Math.floor(0) + 4; x < W; x += 16) g.r(x, base + 21, 8, 1, '#C9D0F0')
  for (let x = 6, i = 0; x < W; x += 14, i++) { const on = (Math.floor(t * 9) - i) % 9 === 0 || (Math.floor(t * 9) - i) % 9 === 0; for (const y of [base + 12, base + 30]) { g.r(x, y, 2, 2, on ? '#FFF3C4' : '#F0A63C'); if (on) { g.p(x - 1, y, '#FFD25E'); g.p(x + 2, y, '#FFD25E') } } }
}
/** at: 사람들이 설 자리(기본은 한가운데). 공유 그림은 글자를 피해 오른쪽에 세운다. */
export function drawFly(g: Px, f: Frame, crew: Look[], at?: number) {
  const { W, H, t, still } = f, base = H - 38, rise = still ? 1 : Math.min(1, t / 3)
  roof(g, f, t < 1 && !still ? 'dawn' : 'sunset', rise)
  const all = [founder(), ...crew].slice(0, Math.floor((W - 14) / 19)), gap = Math.min(24, (W - 14) / all.length), x0 = (at ?? W / 2) - (gap * (all.length - 1)) / 2
  all.forEach((L, i) => { const hop = still ? 0 : -Math.abs(Math.round(Math.sin(t * 8 + i * 1.3) * 4)); stand(g, person(L, 'cheer', 'happy', { hat: i % 2 ? 'party' : undefined }), x0 + i * gap, base + 13 + hop) })
  takeoff(g, W, base + 18, still ? 0.76 : ((t * 1.1) % 8) / 7, still)
  const C = ['#FFD25E', '#D8434B', '#8CC7F2', '#9CE0C0', '#F7A6B0', '#fff']
  for (let i = 0; i < 40; i++) { const y = (star(i) * H + (still ? 0 : t * (14 + star(i + 9) * 18))) % (H + 8) - 4, x = (star(i + 20) * W + Math.sin((still ? 0 : t) * 2 + i) * 4 + W) % W; g.r(x, y, 2, (Math.floor(t * 6) + i) % 2 ? 1 : 2, C[i % 6]) }
  for (let k = 0; k < 3; k++) { const q = ((still ? 0.45 : t * 0.5) + k * 0.36) % 1, cx = W * (0.18 + 0.32 * k), cy = 20 + 12 * star(k + Math.floor(t * 0.5 + k * 0.36)); if (q > 0.12) for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, r = 3 + q * 15; if (q < 0.85) g.p(cx + Math.cos(a) * r, cy + Math.sin(a) * r + q * q * 6, C[(k + i) % 3]) } }
}

/** 한 해의 마지막 밤. 눈 내리는 옥상에 별이 하나씩 켜진다. */
export function drawYear(g: Px, f: Frame, o: { crew: Look[]; good: number; year: number }) {
  const { W, H, t, still } = f, base = H - 26, k = still ? 9 : t
  sky(g, 'night', 0, 0, W, base)
  for (let i = 0; i < 26; i++) { const x = star(i) * W, y = star(i + 40) * base * 0.6; if (Math.floor(t * 1.5 + i) % 6) g.p(x, y, i % 4 ? '#8F96C9' : '#fff') }
  city(g, 0, base, W, Math.min(46, base - 14), 17, true); city(g, 0, base + 2, W, Math.min(26, base - 24), 88, true, true)
  // 전구 줄
  for (let i = 0; i < 2; i++) for (let x = 0; x <= W / 2; x += 1) { const q = x / (W / 2), y = 6 + Math.sin(q * Math.PI) * 11; g.p(i * (W / 2) + x, y, '#2A3260'); if (x % 13 === 6) { const on = (Math.floor(t * 3) + x + i) % 3 !== 0; g.r(i * (W / 2) + x - 1, y + 1, 3, 3, on ? ['#FFD25E', '#FF7A70', '#8CF0B0'][Math.floor(x / 13) % 3] : '#4A5274') } }
  // 간판
  const im = write(`${o.year}년`, 'px', '#FFD25E', '#1B1E33'), z = H > 118 ? 3 : 2, bw = im.width * z + 14, bx = Math.round(W / 2 - bw / 2), by = Math.round(base - 40 - im.height * z)
  if (by > 14) { g.r(bx, by, bw, im.height * z, K); g.r(bx + 1, by + 1, bw - 2, im.height * z - 2, '#1F2A64'); g.r(bx + 1, by + 1, bw - 2, 1, '#5B6CB8'); g.c.drawImage(im, bx + 7, by, im.width * z, im.height * z) }
  g.r(0, base, W, 2, '#E9EEFA'); g.r(0, base + 2, W, 1, '#B5C1E4'); g.r(0, base + 3, W, H - base, '#3A4579'); for (let x = 0; x < W; x += 24) g.r(x, base + 4, 1, H - base, '#333D6E')
  const all = [founder(), ...o.crew].slice(0, Math.floor((W - 14) / 19)), gap = Math.min(25, (W - 14) / all.length), x0 = W / 2 - (gap * (all.length - 1)) / 2, joy = o.good >= 3
  all.forEach((L, i) => stand(g, person(L, joy ? 'cheer' : o.good >= 2 && Math.floor(t * 2 + i) % 5 === 0 ? 'wave' : 'stand', joy ? 'happy' : o.good >= 2 ? blinkAt(t, i) : 'worry', { hat: joy && i % 2 ? 'party' : undefined }), x0 + i * gap, H - 5 + (joy && !still ? -Math.abs(Math.round(Math.sin(t * 8 + i * 1.3) * 3)) : 0)))
  for (let i = 0; i < 40; i++) { const y = (star(i + 3) * H + (still ? 0 : t * (9 + star(i) * 12))) % H, x = (star(i + 21) * W + Math.sin((still ? 0 : t) + i) * 5 + W) % W; g.r(x, y, i % 5 ? 1 : 2, i % 5 ? 1 : 2, '#fff') }
  if (joy) for (let n = 0; n < 3; n++) { const q = ((still ? 0.45 : k * 0.5) + n * 0.36) % 1, cx = W * (0.16 + 0.34 * n), cy = 18 + 14 * star(n + Math.floor(k * 0.5 + n * 0.36)); if (q > 0.12 && q < 0.85) for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, r = 3 + q * 16; g.p(cx + Math.cos(a) * r, cy + Math.sin(a) * r + q * q * 6, ['#FFD25E', '#FF7A70', '#8CC7F2'][(n + i) % 3]) } }
}

/* ───────── 면접 ───────── */
export class InterviewWorld {
  now = 0; at = 0; from: string | null = null; dir = 1; swap = 9; talk = 0; joy = 0; sad = 0; stamp = 0
  look: Look | null = null; prev: Look | null = null; wait: Look[] = []; hired = false; answered = false
  go(look: Look, dir: number, still: boolean) { if (this.look?.id === look.id) return; this.prev = this.look; this.look = look; this.dir = dir; this.swap = still || !this.prev ? 9 : 0; this.talk = still ? 0 : 1.6; this.joy = this.sad = this.stamp = 0 }
  step(dt: number) { this.now += dt; this.swap += dt; this.talk = Math.max(0, this.talk - dt); this.joy = Math.max(0, this.joy - dt); this.sad = Math.max(0, this.sad - dt); this.stamp = Math.max(0, this.stamp - dt) }
  draw(g: Px, f: Frame) {
    const { W, H, t } = f, F = H - 22, cx = Math.round(W * 0.6)
    g.img(sprite(`room|${W}|${H}`, W, H, q => {
      q.r(0, 0, W, F, '#33407A'); for (let x = 5; x < W; x += 22) { q.r(x, 6, 18, F - 14, '#2C376B'); q.r(x, 6, 18, 1, '#48579A') }
      q.r(0, F - 5, W, 5, '#222B57'); q.r(0, F - 1, W, 1, K); q.r(0, F, W, H - F, '#8B5B3F'); for (let y = F + 5; y < H; y += 7) q.r(0, y, W, 1, '#7A4E35')
      // 조명
      for (let y = 0; y < H - 6; y++) { const w = 7 + y * 0.42; for (let x = Math.round(cx - w); x <= cx + w; x++) if ((x + y) % 2 === 0 || Math.abs(x - cx) < w * 0.72) { q.c.globalAlpha = 0.16; q.p(x, y, '#FFE9A8'); q.c.globalAlpha = 1 } }
      for (let i = 0; i < 5; i++) { q.c.globalAlpha = 0.2; q.r(cx - 24 + i, H - 9 + i, 48 - i * 2, 1, '#FFE9A8'); q.r(cx - 24 + i, H - 9 - i, 48 - i * 2, 1, '#FFE9A8'); q.c.globalAlpha = 1 }
      q.r(cx - 5, 0, 10, 3, K); q.r(cx - 4, 3, 8, 1, '#FFF3C4')
    }), 0, 0)
    if (H > 58) {
      pane(g, 9, 9, 34, Math.min(22, H - 48), 'night', t, f.still)
      // 면접 중 표시등
      const lx = Math.min(W - 24, cx + 26), on = this.talk > 0 ? Math.floor(t * 4) % 2 === 0 : true
      g.r(lx, 8, 22, 12, K); g.r(lx + 1, 9, 20, 10, on ? '#D8343C' : '#7E161E'); g.r(lx + 1, 9, 20, 1, on ? '#FF9B8E' : '#98202A')
      g.r(lx + 4, 12, 3, 3, '#fff'); g.r(lx + 9, 12, 8, 1, '#fff'); g.r(lx + 9, 14, 6, 1, '#fff')
    }
    // 기다리는 사람들
    this.wait.slice(0, 2).reverse().forEach((L, i) => g.img(shaded(L, blinkAt(t, i + 4)), W - 17 + (1 - i) * 12 - 13, H - 7 - PH))
    // 대표 책상
    const nod = this.talk > 0 && Math.floor(t * 3) % 4 === 0 ? 1 : 0
    g.img(person(founder(), this.talk > 0 ? (Math.floor(t * 4) % 2 ? 'write' : 'write2') : 'stand', this.stamp > 0 ? 'happy' : blinkAt(t, 0), { sit: true }), 20 - 13, H - 18 - 27 + nod)
    desk(g, 20, H - 18, true)
    g.r(28, H - 22, 7, 4, K); g.r(29, H - 21, 5, 2, '#fff')
    const k = Math.min(1, this.swap / 0.5), off = Math.round((1 - k) * (W * 0.5)), walk = k < 1, fr = Math.floor(t * 10) % 2
    if (this.prev && this.swap < 0.42) { const q = this.swap / 0.42; g.c.globalAlpha = 1 - q; stand(g, person(this.prev, fr ? 'walk1' : 'walk2', 'ok', { flip: this.dir > 0 }), cx - this.dir * q * W * 0.4, H - 5); g.c.globalAlpha = 1 }
    if (this.look) {
      const L = this.look, hop = this.joy > 0 ? -Math.abs(Math.round(Math.sin(t * 11) * 5)) : 0
      const im = walk ? person(L, fr ? 'walk1' : 'walk2', 'ok', { flip: this.dir > 0 }) : this.joy > 0 ? person(L, 'cheer', 'happy') : this.sad > 0 ? person(L, 'bow', 'sad') : this.talk > 0 ? person(L, Math.floor(t * 3) % 4 === 0 ? 'wave' : 'hold', Math.floor(t * 7) % 2 ? 'talk' : 'talk2') : person(L, 'hold', this.hired ? 'happy' : blinkAt(t, 3))
      stand(g, im, cx + this.dir * off, H - 5 + hop)
      if (this.hired && !walk) g.art(ART.star, cx + 13, H - 45 + (Math.floor(t * 2) % 2))
      if (this.joy > 0) { const C = ['#FFD25E', '#D8434B', '#8CC7F2', '#9CE0C0', '#fff'], q = 1.8 - this.joy; for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2, v = 18 + star(i) * 26; g.r(cx + Math.cos(a) * v * q * 1.3, H - 34 + Math.sin(a) * v * q - 16 * q + 34 * q * q, 2, i % 2 ? 1 : 2, C[i % 5]) } }
      if (this.talk > 0 && !walk && Math.floor(t * 2.5) % 3) emote(g, cx + 14, H - 38, 'music', 0)
    }
  }
}

/* ───────── 문 닫는 날, 넘기는 날 ───────── */
export class EndWorld {
  o = new OfficeWorld()
  constructor(public kind: 'dark' | 'close' | 'sold', snap: Snapshot) { this.o.sync({ ...snap, crew: [], crisis: false, mode: 'normal', notes: kind === 'dark' ? snap.notes.map(() => ({ c: 'r' as const })) : [], months: kind === 'sold' ? 9 : kind === 'close' ? 2 : 0, ad: false }, true); this.crew = snap.crew.filter(c => c.id !== 'founder').map(c => c.look) }
  crew: Look[] = []
  /** 주인공이 설 자리. 비워 두면 한가운데 */
  at?: number
  draw(g: Px, f: Frame) {
    const { W, H, t, still } = f, o = this.o
    o.size(W, H); o.now = t
    const F = o.floor, foot = F + 40, k = still ? 99 : t, cx = this.at ?? Math.round(W / 2)
    if (this.kind === 'sold') {
      o.room(g, 'spring', t, still, false)
      const joy = Math.floor(t * 2) % 5 === 0
      this.crew.slice(0, 5).forEach((L, i) => stand(g, person(L, i % 2 ? 'cheer' : 'wave', 'happy'), cx + [-42, 44, -60, 62, -76][i], foot - 9 - (joy && i % 2 ? 2 : 0)))
      stand(g, person(founder(), 'stand', 'happy'), cx - 13, foot); stand(g, person(NPC.buyer, 'stand', Math.floor(t * 4) % 3 ? 'talk2' : 'talk'), cx + 15, foot)
      const y = foot - 11 + (Math.floor(t * 4) % 2); g.r(cx - 5, y, 12, 4, K); g.r(cx - 4, y + 1, 5, 2, '#1F2A64'); g.r(cx + 1, y + 1, 5, 2, '#fff')
      for (let i = 0; i < 12; i++) { const q = (star(i) + t * 0.4) % 1; g.art(i % 2 ? ART.coin2 : ART.coin, star(i + 5) * (W - 10), q * (H + 12) - 12) }
      return
    }
    const out = this.kind === 'dark', dim = out ? Math.min(1, Math.max(0, (k - 1.6) / 0.2)) : 0
    const flick = out && k > 1.4 && k < 1.9 && Math.floor(k * 22) % 2 === 0
    o.room(g, out ? (dim ? 'night' : 'sunset') : 'sunset', t, still, false)
    desk(g, cx - 44, H - 21); desk(g, cx + 44, H - 21); desk(g, cx + 6, F + 8, true)
    if (!out) { g.art(ART.box, cx - 50, H - 28); g.art(ART.box, cx + 38, H - 28); g.art(ART.docs, cx, F - 1) }
    // 팀원들은 인사하고 먼저 나간다
    this.crew.slice(0, 5).forEach((L, i) => {
      const start = 0.3 + i * 0.35, q = still ? (out ? 9 : 0) : Math.max(0, k - start - (out ? 0 : 2.6)), x0 = cx + (out ? -12 : 20) + i * 17, x = x0 + q * 34
      if (x > W - 12) return
      const fr = Math.floor(t * 8) % 2
      stand(g, q > 0 ? person(L, fr ? 'carry1' : 'carry2', out ? 'sad' : 'ok') : person(L, out ? 'bow' : Math.floor(t * 3 + i) % 2 ? 'wave' : 'wave2', out ? 'sad' : 'happy'), x, foot)
    })
    if (dim || flick) { g.c.globalAlpha = out ? 0.66 : 0.3; g.r(0, 0, W, H, '#0B0F26'); g.c.globalAlpha = 1; if (dim && !flick) { g.c.globalAlpha = 0.13; for (let i = 0; i < 40; i++) g.r(cx - 22 + i * 0.5, F - 18 + i * 1.5, 34 + i * 0.3, 2, '#BFD0FF'); g.c.globalAlpha = 1 } }
    const walk = out && !still && k > 2.2 && k < 4.4, x = out ? (still ? cx + 4 : Math.min(cx + 4, cx - 34 + Math.max(0, k - 2.2) * 20)) : cx - 4
    stand(g, out ? person(founder(), walk ? (Math.floor(t * 6) % 2 ? 'carry1' : 'carry2') : 'carry1', (t % 5) < 0.3 && !walk ? 'sleep' : 'sad') : person(founder(), k > 3 && k < 4.4 ? 'bow' : 'stand', 'ok'), x, foot + 4)
    if (out && dim) { const sx = W - 19, sy = F - 24; g.box(sx, sy, 13, 9, '#fff'); g.r(sx + 2, sy + 2, 9, 1, '#D8434B'); g.r(sx + 2, sy + 4, 7, 1, '#9AA2BD'); g.r(sx + 2, sy + 6, 5, 1, '#9AA2BD') }
  }
}
