import { ART, type ArtId } from './art'
import { CAT } from './office'
import { NPC, PH, PW, founder, person, type Expr, type Look } from './people'
import { conveyor, disc, twinkle } from './prep'
import { K, PAL, Px, sprite } from './px'
import { calendar, city, clock, coins, desk, digits, plane, plant, sky } from './scenery'
import type { Frame } from './Stage'
import { label } from './text'

const star = (n: number) => { const v = Math.sin(n * 91.7 + 3.1) * 9973.1; return v - Math.floor(v) }
const stand = (g: Px, im: HTMLCanvasElement, x: number, foot: number) => g.img(im, x - Math.floor(PW / 2), foot - PH + 1)
const blinkAt = (t: number, k: number): Expr => ((t + k * 1.7) % 4.1 < 0.14 ? 'blink' : 'ok')
const ease = (p: number) => { const q = Math.max(0, Math.min(1, p)); return q * q * (3 - 2 * q) }

/* ───────── 도감과 기록: 진열장 ───────── */
export interface Show { id: string; art?: ArtId; look?: Look; on: boolean }
const SHADE = Object.fromEntries(Object.keys(PAL).map(k => [k, '#59402F'])) as Record<string, string>
const bust = (L: Look, on: boolean) => sprite(`bust|${L.id}|${on}`, 21, 21, q => { q.img(person(L, 'stand', on ? 'happy' : 'ok'), -3, -3); if (!on) { q.c.globalCompositeOperation = 'source-atop'; q.r(0, 0, 21, 21, '#59402F'); q.c.globalCompositeOperation = 'source-over' } })
/** 칸이 가장 반듯해지는 줄 수를 고른다 */
function grid(n: number, w: number, h: number, pw: number, ph: number) {
  let best = { rows: 1, cols: Math.min(n, Math.floor(w / pw)), cw: pw, ch: ph, bad: 99 }
  for (let rows = 1; rows <= Math.max(1, Math.floor(h / ph)); rows++) {
    const cols = Math.ceil(n / rows)
    if (cols * pw > w) continue
    const cw = Math.min(30, Math.floor(w / cols)), ch = Math.min(38, Math.floor(h / rows)), bad = (cols * rows - n) * 0.25 + Math.abs(Math.log(cw / ch))
    if (bad < best.bad) best = { rows, cols, cw, ch, bad }
  }
  return best
}
export function drawCabinet(g: Px, f: Frame, all: Show[]) {
  const { W, H, t, still } = f, F = H - 9, top = H > 84 ? 16 : 7, faces = all.some(x => x.look), pw = faces ? 21 : 17, ph = faces ? 25 : 20
  const cap = Math.max(1, Math.floor((W - 20) / pw)) * Math.max(1, Math.floor((F - top - 8) / ph)), list = all.length > cap ? [...all.filter(x => x.on), ...all.filter(x => !x.on)].slice(0, cap) : all
  const { rows, cols, cw, ch } = grid(list.length, W - 20, F - top - 8, pw, ph), bw = cols * cw + 7, bh = rows * ch + 6, bx = Math.round((W - bw) / 2), by = F - bh
  g.img(sprite(`den|${W}|${H}`, W, H, q => {
    q.r(0, 0, W, F, '#2F3670')
    for (let y = 4, j = 0; y < F - 14; y += 8, j++) for (let x = j % 2 ? 2 : 10; x < W; x += 16) { q.p(x, y - 1, '#3C4589'); q.r(x - 1, y, 3, 1, '#3C4589'); q.p(x, y + 1, '#3C4589') }
    q.r(0, F - 14, W, 14, '#262C5C'); q.r(0, F - 15, W, 1, '#4A559C'); for (let x = 4; x < W; x += 20) q.r(x, F - 11, 15, 8, '#2D3469')
    q.r(0, F - 1, W, 1, K); q.r(0, F, W, H - F, '#8B5B3F'); q.r(0, F, W, 1, '#A66B40'); q.r(0, F + 5, W, 1, '#7A4E35')
  }), 0, 0)
  // 장식장 틀
  g.r(bx - 3, by - 6, bw + 6, 7, K); g.r(bx - 2, by - 5, bw + 4, 5, '#A66B40'); g.r(bx - 2, by - 5, bw + 4, 1, '#E0AC70'); g.r(bx - 2, by - 1, bw + 4, 1, '#7A4E35')
  g.r(bx - 1, by, bw + 2, bh + 3, K); g.r(bx, by, bw, bh + 2, '#8A5636'); g.r(bx, by, 1, bh + 2, '#C98A55'); g.r(bx + 3, by + 3, bw - 6, bh - 3, '#231712')
  g.r(bx + 2, F + 3, 9, 3, K); g.r(bx + bw - 11, F + 3, 9, 3, K)
  Array.from({ length: rows * cols }, (_, i): Show => list[i] ?? { id: '', on: false }).forEach((x, i) => {
    const c = i % cols, r = Math.floor(i / cols), X = bx + 3 + c * cw, Y = by + 3 + r * ch, mid = X + Math.floor((cw - 1) / 2), foot = Y + ch - 4
    g.r(X, Y, cw - 1, ch - 3, x.on ? '#4B3226' : '#33231B')
    if (x.on) { g.c.globalAlpha = 0.2; for (let j = 1; j < ch - 4; j++) { const w = Math.min(cw - 1, 5 + Math.floor(j * 0.6)); g.r(mid - Math.floor(w / 2), Y + j, w, 1, '#FFE0A0') } g.c.globalAlpha = 1; g.r(mid - 2, Y, 5, 1, '#FFF3C4') }
    g.r(X - 1, Y + ch - 3, cw + 1, 2, '#A66B40'); g.r(X - 1, Y + ch - 3, cw + 1, 1, '#D59A60'); g.r(X - 1, Y + ch - 1, cw + 1, 1, '#5B3A28')
    if (x.look) g.img(bust(x.look, x.on), mid - 10, foot - 20)
    else if (x.art) { const m = ART[x.art]; g.art(m, mid - Math.floor(m[0].length / 2), foot - m.length + 1, x.on ? undefined : SHADE) }
    if (x.on && !still && (i * 7 + Math.floor(t)) % 5 === 0) twinkle(g, mid + 4, Y + 5, t, i)
  })
  // 유리에 비친 빛
  g.c.globalAlpha = 0.06; for (let j = 0; j < bh - 4; j++) { const x = bx + bw * 0.72 - j * 0.5; g.r(Math.max(bx + 3, x), by + 3 + j, Math.min(11, bx + bw - 4 - x), 1, '#fff'); g.r(Math.max(bx + 3, x - 17), by + 3 + j, 4, 1, '#fff') } g.c.globalAlpha = 1
  // 위에서 자는 고양이
  if (by > 14) { const x = bx + bw - 30; g.art([...CAT.nap], x, by - 11); if (!still) g.art(ART.zzz, x + 14, by - 17 - (Math.floor(t * 2) % 3)) }
  if (bx > 26) { stand(g, person(founder(), Math.floor(t / 3) % 3 === 1 ? 'wave' : 'hold', list.some(x => x.on) ? 'happy' : blinkAt(t, 1)), Math.round(bx / 2), H - 3); plant(g, Math.round(W - bx / 2) - 7, H - 3, true) }
}

/* ───────── 규칙: 계약이 통장에 닿기까지 ───────── */
const STOP = ['계약', '매출', '받을 돈', '통장'], ARRIVE = [0, 2.5, 4.7, 8.2], STAY = [1.6, 1.4, 2.7, 1.8]
const sheet = (g: Px, x: number, y: number, signed: boolean, ok: boolean) => { g.r(x, y, 11, 13, K); g.r(x + 1, y + 1, 9, 11, '#fff'); for (let i = 0; i < 3; i++) g.r(x + 2, y + 3 + i * 2, i === 2 ? 4 : 7, 1, '#B8C0DA'); if (signed) { g.r(x + 2, y + 10, 3, 1, '#2F49B8'); g.p(x + 5, y + 9, '#2F49B8') } if (ok) { g.r(x + 6, y + 7, 4, 4, '#D8343C'); g.r(x + 7, y + 8, 2, 2, '#FFB3A9') } }
export function drawMoney(g: Px, f: Frame) {
  const { W, H, t, still } = f, F = H - 16, X = (i: number) => Math.round((W * (i + 0.5)) / 4), q = still ? 9.6 : t % 10.4, y = F - 11
  const at = q < ARRIVE[1] ? 0 : q < ARRIVE[2] ? 1 : q < ARRIVE[3] ? 2 : 3, left = q - ARRIVE[at] - STAY[at], moving = at < 3 && left > 0, go = moving ? ease(left / (ARRIVE[at + 1] - ARRIVE[at] - STAY[at])) : 0
  const ix = X(at) + (moving ? (X(at + 1) - X(at)) * go : 0), wait = at === 2 && !moving ? q - ARRIVE[2] : at > 2 ? 9 : 0
  g.img(sprite(`hall|${W}|${H}`, W, H, z => {
    z.r(0, 0, W, F, '#D5E9DF'); for (let x = 0; x < W; x += 12) z.r(x, 26, 1, F - 26, '#C6DED2'); z.r(0, 0, W, 25, '#2C7A60'); z.r(0, 24, W, 2, '#1D5B46'); z.r(0, 0, W, 1, '#5FB592')
    z.r(0, F - 5, W, 5, '#8FB8A6'); z.r(0, F - 1, W, 1, K); z.r(0, F, W, H - F, '#B98A5A'); for (let i = F + 6; i < H; i += 7) z.r(0, i, W, 1, '#A87A4C')
    for (let i = 1; i < 4; i++) { const x = Math.round((W * i) / 4); z.r(x - 3, 26, 6, F - 27, '#EEF7F2'); z.r(x + 1, 26, 2, F - 27, '#B7D3C6'); z.r(x - 5, 26, 10, 3, '#F9FDFB'); z.r(x - 5, F - 5, 10, 4, '#F9FDFB') }
  }), 0, 0)
  STOP.forEach((s, i) => {
    const on = i === at && !moving, w = Math.min(58, Math.floor(W / 4) - 3), x = X(i) - Math.floor(w / 2), past = i < at || (i === at && moving)
    g.r(x, 4, w, 17, K); g.r(x + 1, 5, w - 2, 15, on ? '#FFD25E' : past ? '#BDEBD0' : '#F6FBF8'); g.r(x + 1, 5, w - 2, 1, '#fff'); label(g, s, X(i), 5, 'px', K)
    if (i < 3) { const a = Math.round((W * (i + 1)) / 4); g.r(a - 1, 10, 1, 5, '#FFF1C4'); g.r(a, 11, 1, 3, '#FFF1C4'); g.p(a + 1, 12, '#FFF1C4') }
  })
  const low = H < 78, foot = y + 4
  if (!low) {
    const pen = at === 0 && q < 1.4
    stand(g, person(NPC.client, pen ? (Math.floor(t * 5) % 2 ? 'write' : 'write2') : 'stand', pen ? 'focus' : 'happy'), X(0) - 11, foot); stand(g, person(founder(), pen ? 'stand' : 'cheer', pen ? blinkAt(t, 2) : 'happy'), X(0) + 12, foot)
    stand(g, person(NPC.inspect, at === 1 && !moving ? 'hold' : 'stand', at > 1 ? 'happy' : 'focus'), X(1) + 11, foot)
  }
  // 검수 도장
  const s = q - ARRIVE[1], hit = at === 1 && s > 0.45 && s < 0.72, dy = at === 1 && !moving ? (s < 0.45 ? 0 : hit ? y - 44 : Math.max(0, y - 44 - (s - 0.72) * 90)) : 0
  g.r(X(1) - (low ? 1 : 9), 26, 2, 8 + dy, K); g.art(ART.stamp, X(1) - (low ? 5 : 13), 32 + dy)
  // 달력이 넘어가는 동안 기다린다
  const m = 3 + Math.min(2, Math.floor(wait / 0.95)); calendar(g, X(2) - 19, 31, m, wait > 0 && wait < 2.7 ? Math.max(0.01, (wait / 0.95) % 1) : 0); clock(g, X(2) + 5, 33, 10.17 + (wait < 2.7 ? wait * 3 : 0))
  // 통장
  const got = at === 3 && q > ARRIVE[3] + 0.2
  coins(g, X(3) + 9, foot + 1, got ? 5 : 2, t); stand(g, person(NPC.bank, got ? 'cheer' : 'stand', got ? 'happy' : at === 2 ? 'worry' : blinkAt(t, 4)), X(3) - 5, foot + (got && !still ? -Math.abs(Math.round(Math.sin(t * 9) * 3)) : 0))
  conveyor(g, 0, y + 2, W, still ? 0 : moving ? t * 1.6 : 0)
  if (at < 2 || (at === 2 && wait < 0.4 && !moving)) sheet(g, ix - 5, y - 11 + (hit ? 1 : 0), q > 1, at > 1 || (at === 1 && s > 0.5))
  else if (at === 2) g.art(ART.mail, ix - 5, y - 5)
  if (at === 3 && !still) { const p = Math.min(1, (q - ARRIVE[3]) / 0.45); if (p < 1) g.art(ART.coin, X(3) - 30 + p * 26, y - 14 - Math.sin(p * Math.PI) * 24) }
  if (hit) for (const d of [-1, 1]) { g.r(X(1) - 8 + d * 11, y - 5, 4, 1, '#D8343C'); g.r(X(1) - 8 + d * 9, y - 9, 3, 1, '#D8343C') }
}

/* ───────── 부검: 붉은 실로 잇는 사건판 ───────── */
export function drawCase(g: Px, f: Frame, nodes: { m: number; bad: boolean }[]) {
  const { W, H, t, still } = f, F = H - 14, bw = Math.min(W - 14, 236), bh = Math.min(F - 12, 92), bx = Math.round((W - bw) / 2), by = 5, n = nodes.length
  g.img(sprite(`case|${W}|${H}`, W, H, q => {
    q.r(0, 0, W, F, '#232954'); for (let x = 6; x < W; x += 26) { q.r(x, 0, 20, F - 9, '#272E5E'); q.r(x, 0, 1, F - 9, '#303870') } q.r(0, F - 6, W, 6, '#1B2046'); q.r(0, F - 1, W, 1, K); q.r(0, F, W, H - F, '#5B3E34'); q.r(0, F + 6, W, 1, '#4B322B')
    q.r(bx - 1, by - 1, bw + 2, bh + 2, K); q.r(bx, by, bw, bh, '#8A5636'); q.r(bx, by, bw, 1, '#C98A55'); q.r(bx + 3, by + 3, bw - 6, bh - 6, '#C08A52')
    for (let i = 0; i < bw * bh * 0.05; i++) q.p(bx + 4 + Math.floor(star(i) * (bw - 8)), by + 4 + Math.floor(star(i + 777) * (bh - 8)), i % 3 ? '#A87342' : '#D6A469')
  }), 0, 0)
  // 스탠드 불빛
  g.c.globalAlpha = 0.12; for (let j = 0; j < bh - 6; j++) { const w = bw * (0.4 + 0.5 * (j / bh)); g.r(bx + bw / 2 - w / 2, by + 3 + j, Math.round(w), 1, '#FFF0B8') } g.c.globalAlpha = 1
  const at = (i: number): [number, number] => [Math.round(n < 2 ? W / 2 : bx + 17 + (i * (bw - 34)) / (n - 1)), Math.round(by + (i % 2 ? bh * 0.6 : bh * 0.26) + (star(i + 5) - 0.5) * bh * 0.1)]
  const seen = still ? n : Math.min(n, 1 + t * 1.9)
  for (let i = 0; i + 1 < n && i + 1 < seen + 1; i++) {
    const p = Math.max(0, Math.min(1, seen - i - 1)), [a, b] = at(i), [c, d] = at(i + 1)
    if (p > 0) for (const o of [0, 1]) g.line(a, b - 6 + o, a + (c - a) * p, b - 6 + (d - b) * p + o, o ? '#9C2733' : '#F05A5A')
  }
  nodes.forEach((x, i) => {
    if (i > seen - 0.05) return
    const [cx, cy] = at(i), pop = still ? 0 : Math.max(0, 1 - (seen - i) * 3) * 6, X = cx - 10, Y = cy - 6 - pop
    g.c.globalAlpha = 0.25; g.r(X + 1, Y + 2, 21, 23, '#3A2417'); g.c.globalAlpha = 1
    g.r(X, Y, 21, 23, K); g.r(X + 1, Y + 1, 19, 21, x.bad ? '#FFD9D2' : '#F4F6FF'); g.r(X + 1, Y + 1, 19, 6, x.bad ? '#D8434B' : '#3E57CB')
    const w = String(x.m).length * 4 - 1; digits(g, x.m, cx - Math.floor(w / 2), Y + 1, '#fff')
    const a = x.bad ? ART.warn : ART.ok; g.art(a, cx - 5, Y + 9)
    g.r(cx - 1, Y - 2, 3, 3, K); g.p(cx, Y - 1, '#FFD25E')
  })
  // 돋보기가 하나씩 훑는다
  if (n) {
    const k = still ? n - 1 : seen < n ? Math.floor(seen) - 1 : Math.floor((t - n / 1.9) / 1.8) % n, p = still || seen < n ? 1 : ease((((t - n / 1.9) / 1.8) % 1) * 3), i = Math.max(0, k), from = at(Math.max(0, seen < n ? i : (i + n - 1) % n)), to = at(i), cx = from[0] + (to[0] - from[0]) * p + 1, cy = from[1] + (to[1] - from[1]) * p + 5
    const L = cx > W * 0.72
    g.img(sprite(`lens|${L}`, 52, 52, q => {
      for (let j = 0; j < 14; j++) { q.r(29 + j, 29 + j, 6, 5, K) } for (let j = 0; j < 13; j++) { q.r(30 + j, 30 + j, 4, 3, '#A8623E'); q.r(30 + j, 30 + j, 2, 1, '#E0A070') }
      for (let y = 0; y < 38; y++) for (let x = 0; x < 38; x++) { const d = Math.hypot(x - 18, y - 18); if (d < 14.4) { q.c.globalAlpha = 0.13; q.p(x, y, '#DDF0FF'); q.c.globalAlpha = 1; if (d > 9.6 && d < 11 && x < 15 && y < 15) { q.c.globalAlpha = 0.75; q.p(x, y, '#fff'); q.c.globalAlpha = 1 } } else if (d < 17.4) q.p(x, y, d < 15.2 || d > 16.6 ? K : x + y < 30 ? '#FFFFFF' : '#AEB9DE') }
    }, L), L ? cx - 33 : cx - 18, cy - 18)
  }
  if (H > 92) { desk(g, W - 30, F - 6, true); g.art(ART.docs, W - 42, F - 15); stand(g, person(founder(), 'hold', blinkAt(t, 1)), 22, H - 2) }
}

/* ───────── 되감기: 두 비행기의 달리기 ───────── */
export interface Race { a: number; b: number; crashA: boolean; crashB: boolean; since: number; /** 판의 길이 */ len?: number }
export function drawRace(g: Px, f: Frame, o: Race | null) {
  const { W, H, t, still } = f, F = H - 5
  sky(g, 'night', 0, 0, W, H)
  for (let i = 0; i < W / 4; i++) if (Math.floor(t * 1.5 + i) % 6) g.p(star(i) * W, star(i + 40) * H * 0.7, i % 4 ? '#7F88C4' : '#fff')
  city(g, 0, F, W, Math.round(H * 0.62), 17, true); g.r(0, F, W, H - F, '#12163A')
  const s = o ? (still ? 9 : t - o.since) : 0, x0 = 20, span = W - 44, back = s < 0.9, p = still ? 1 : Math.max(0, Math.min(1, (s - 0.9) / 2.6)), last = o ? Math.max(o.a, o.b) : 60, len = o?.len ?? 60, each = len > 12 ? 3 : 1
  // 시계가 거꾸로 돈다
  clock(g, Math.round(W / 2) - 7, 4, o ? 10.17 - (back ? s * 9 : 8.1) : 10.17 - t * 2)
  if (o && back && Math.floor(t * 8) % 2) g.art([...ART.ff].map(r => [...r].reverse().join('')), Math.round(W / 2) - 24, 8)
  const lanes: [string, number, boolean, string, number][] = [['원래 판', o?.a ?? 0, !!o?.crashA, '#F2B33C', Math.round(H * 0.36)], ['바꾼 판', o?.b ?? 0, !!o?.crashB, '#8CC7F2', Math.round(H * 0.76)]]
  lanes.forEach(([name, end, crash, col, y], k) => {
    g.r(0, y - 6, W, 21, K); g.r(0, y - 5, W, 11, '#2A3260'); g.r(0, y - 5, W, 1, '#7E8BCB'); g.r(0, y + 5, W, 1, '#7E8BCB'); g.r(0, y + 6, W, 8, '#171C42')
    const mm = back ? end * (1 - ease(s / 0.8)) : Math.min(end, p * last), X = (m: number) => x0 + (m / len) * span
    for (let i = 0; i <= len; i += each) { const lit = o && i <= mm; g.r(X(i), y - 3, 2, 1, lit ? col : '#4A578F'); g.r(X(i), y + 3, 2, 1, lit ? col : '#4A578F') }
    for (const i of len > 12 ? [12, 24, 36, 48, 60] : [3, 6, 9, 12]) { g.r(X(i), y - 5, 1, 11, '#7E8BCB'); digits(g, i, X(i) - 3, y + 8, '#AEB9EE') }
    g.r(X(0), y - 2, 2, 5, '#fff')
    const right = end <= len / 2; label(g, o && !back && mm >= end ? `${name} ${end}개월` : name, right ? W - 5 : 5, y - 23, 'mini', col, { align: right ? 'right' : 'left', line: '#12163A' })
    if (!o) { plane(g, X(0) - 6, y - 5); return }
    const done = !back && mm >= end, x = X(mm) - 6
    if (done && crash) {
      for (let i = 0; i < 4; i++) { const q = ((still ? 0.4 : t * 0.7) + i * 0.25) % 1; g.r(x + 5 + Math.sin(i * 2 + t) * 3, y - 6 - q * 16, 3 + Math.round(q * 3), 3 + Math.round(q * 2), i % 2 ? '#8E96B8' : '#5A6388') }
      g.art(ART.no, x + 2, y - 5)
    } else {
      const lift = done ? 6 + Math.sin(t * 3) * 2 : 0
      for (let i = 1; i < 6 && !still && !done && !back; i++) g.r(x - i * 4, y - 1 + (i % 2), 3, 1, i < 3 ? '#fff' : '#8E9BD6')
      plane(g, x, y - 6 - lift); if (done) { g.art(ART.star, x + 1, y - 24 - lift); twinkle(g, x + 12, y - 20 - lift, t, k) }
    }
  })
}
