import { ART, type ArtId } from './art'
import { NPC, PH, PW, person, type Expr, type FounderKind, type Look } from './people'
import { K, Px, sprite } from './px'
import { city, clock, desk, emote, pane, plant, rack, sky } from './scenery'
import type { Frame } from './Stage'
import { label, sign } from './text'

const rnd = (n: number) => { const v = Math.sin(n * 91.7 + 3.1) * 9973.1; return v - Math.floor(v) }
const stand = (g: Px, im: HTMLCanvasElement, x: number, foot: number) => g.img(im, x - Math.floor(PW / 2), foot - PH + 1)
const blinkAt = (t: number, k: number): Expr => ((t + k * 1.7) % 4.1 < 0.14 ? 'blink' : 'ok')
export const disc = (g: Px, cx: number, cy: number, r: number, col: string, ry = r) => { for (let y = -ry; y <= ry; y++) { const w = Math.floor(r * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.01)))); g.r(cx - w, cy + y, w * 2 + 1, 1, col) } }
export const twinkle = (g: Px, x: number, y: number, t: number, k: number) => { const p = (t * 1.4 + k * 0.7) % 3; if (p < 0.5) { g.p(x, y, '#fff'); if (p > 0.12 && p < 0.4) { g.r(x - 2, y, 5, 1, '#FFF6D2'); g.r(x, y - 2, 1, 5, '#FFF6D2') } } }
/** 확대한 그림 */
const big = (g: Px, im: HTMLCanvasElement, x: number, y: number, k: number) => g.c.drawImage(im, Math.round(g.ox + x), Math.round(g.oy + y), im.width * k, im.height * k)

/* ───────── 판 정하기: 회사 금고 ───────── */
export interface VaultIn { capital: number; label: string; mood: 'story' | 'normal' | 'hard' | 'nightmare'; pace: string; look: Look }
export function drawVault(g: Px, f: Frame, v: VaultIn) {
  const { W, H, t, still } = f, F = H - 24, cx = Math.round(W * 0.27), cy = F - 33
  g.img(sprite(`vault|${W}|${H}`, W, H, q => {
    q.r(0, 0, W, F, '#39457C')
    for (let y = 0; y < F; y += 18) for (let x = (Math.floor(y / 18) % 2) * -14; x < W; x += 28) { q.r(x, y, 27, 17, '#414E8A'); q.r(x, y, 27, 1, '#5463A6'); q.p(x + 2, y + 2, '#7A89C8'); q.p(x + 24, y + 2, '#2C3668') }
    q.r(0, F - 4, W, 4, '#2A3464'); q.r(0, F - 1, W, 1, K)
    q.r(0, F, W, H - F, '#59638F'); for (let y = F + 6; y < H; y += 8) q.r(0, y, W, 1, '#4C567F'); for (let x = 10; x < W; x += 26) q.r(x, F, 1, H - F, '#4C567F')
  }), 0, 0)
  // 둥근 금고
  disc(g, cx, cy, 33, K); disc(g, cx, cy, 32, '#8992B4'); disc(g, cx, cy, 30, '#C9D0E6'); disc(g, cx, cy, 27, '#7B84A6'); disc(g, cx, cy, 25, K); disc(g, cx, cy, 24, '#2A1E12')
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.r(cx + Math.cos(a) * 28.5 - 1, cy + Math.sin(a) * 28.5 - 1, 2, 2, '#4A5274') }
  disc(g, cx, cy, 22, '#5A3E16'); g.c.globalAlpha = 0.5; disc(g, cx, cy + 4, 18, '#B9802A'); g.c.globalAlpha = 1
  const n = v.capital >= 100000 ? 4 : v.capital >= 30000 ? 3 : v.capital >= 10000 ? 2 : v.capital >= 1500 ? 1 : 0
  // 금고 안 금괴
  if (!n) { g.line(cx - 16, cy - 14, cx - 6, cy - 4, '#8C7A5A'); g.line(cx - 18, cy - 4, cx - 8, cy - 14, '#8C7A5A'); g.line(cx - 12, cy - 18, cx - 12, cy - 2, '#8C7A5A') }
  for (let r = 0; n && r < n + 1; r++) for (let i = 0; i < 4 - r; i++) { const x = cx - 18 + r * 5 + i * 10, y = cy + 14 - r * 6; g.r(x, y, 9, 6, K); g.r(x + 1, y + 1, 7, 4, '#FFD25E'); g.r(x + 1, y + 1, 7, 1, '#FFF1C4'); g.r(x + 1, y + 4, 7, 1, '#DB8E27') }
  // 열린 문짝
  g.r(cx + 33, cy - 30, 4, 60, K); g.r(cx + 37, cy - 27, 9, 54, K); g.r(cx + 37, cy - 26, 8, 52, '#A5AECB'); g.r(cx + 37, cy - 26, 2, 52, '#E4E8F5'); g.r(cx + 34, cy - 20, 3, 6, '#5A6388'); g.r(cx + 34, cy + 14, 3, 6, '#5A6388')
  // 바닥에 쌓은 돈
  const heaps = [[0, n ? 3 : 1]], X0 = cx + 6
  if (n >= 2) heaps.push([10, 5], [20, 4]); if (n >= 3) heaps.push([-10, 6], [30, 6], [15, 8]); if (n >= 4) heaps.push([-20, 8], [40, 7], [25, 11], [5, 12], [-5, 9])
  heaps.sort((a, b) => a[1] % 3 - (b[1] % 3)).forEach(([dx, h], i) => { const y0 = F + 7 + (i % 3) * 4; for (let j = 0; j < h; j++) { const x = X0 + dx + (j % 2), y = y0 - j * 3; g.r(x, y, 9, 4, K); g.r(x + 1, y + 1, 7, 2, j % 3 ? '#FFD25E' : '#FFE59A'); g.r(x + 1, y + 2, 7, 1, '#E0A03C') } })
  for (let i = 0; n && i < n + 1; i++) twinkle(g, cx - 14 + i * 9, cy + 2 - (i % 2) * 8, still ? 0.2 : t, i)
  // 창밖 날씨 = 난이도
  const px = Math.round(W * 0.6), pw = Math.min(64, W - px - 14), ph = 30, storm = v.mood === 'hard' || v.mood === 'nightmare', zap = v.mood === 'nightmare' && !still && t % 3.4 < 0.16
  pane(g, px, 12, pw, ph, v.mood === 'story' ? 'summer' : v.mood === 'nightmare' ? 'storm' : storm ? 'night' : 'sunset', t, still, zap)
  if (storm) { const bolt = !still && t % 4.6 < 0.16; if (bolt) { g.c.globalAlpha = 0.7; g.r(px, 12, pw, ph, '#DCE5FB'); g.c.globalAlpha = 1 } for (let i = 0; i < 16; i++) { const x = px + ((rnd(i) * pw + t * 18) % pw), y = 12 + ((rnd(i + 9) * ph + t * 60) % (ph - 3)); g.r(x, y, 1, 3, '#9FB4EE') } }
  const clk = px - 22
  if (clk > cx + 48) clock(g, clk, 20, 10.17 + (still ? 0 : t * (v.pace === 'fast' ? 0.5 : v.pace === 'hardcore' ? 0.04 : 0.14)))
  // 금액 간판
  const im = label(g, v.label, -999, 0, 'px', '#000'), bw = im + 26, bx = Math.round(W * 0.6 + pw / 2 - bw / 2), by = 48
  if (by + 18 <= H - 41) { g.r(bx, by, bw, 18, K); g.r(bx + 1, by + 1, bw - 2, 16, '#12163A'); g.art(ART.coin, bx + 5, by + 5); label(g, v.label, bx + 18, by + 2, 'px', '#FFD25E', { align: 'left' }) }
  const x = Math.round(W * 0.68), e: Expr = v.mood === 'story' ? 'happy' : storm ? 'worry' : blinkAt(t, 1)
  stand(g, person(v.look, v.mood === 'story' && Math.floor(t * 2) % 3 === 0 ? 'wave' : 'stand', e), x, H - 6)
  if (storm && Math.floor(t * 2) % 3) g.art(ART.sweat, x + 10, H - 42 + (Math.floor(t * 4) % 3))
  plant(g, W - 20, H - 6, H > 90)
}

/* ───────── 대표 고르기 ───────── */
const TONE: Record<FounderKind, [string, string, string]> = { maker: ['#263A96', '#2F49B8', '#7E9BFF'], seller: ['#8E2230', '#A92E3A', '#FF9B8E'], field: ['#9A5517', '#B4691F', '#FFD08A'], cfo: ['#1F6B47', '#2A8157', '#A9EBC5'] }
const PROPS: Record<FounderKind, ArtId[]> = { maker: ['gear', 'chip', 'wrench', 'bolt'], seller: ['mail', 'horn', 'bag', 'star'], field: ['note', 'flag', 'docs', 'shield'], cfo: ['coin', 'bank', 'cal', 'calc'] }
export function drawFounder(g: Px, f: Frame, v: { look: Look; kind: FounderKind; name: string; since: number }) {
  const { W, H, t, still } = f, [a, b, c] = TONE[v.kind], cx = Math.round(W / 2), cy = Math.round(H * 0.56)
  g.r(0, 0, W, H, a)
  // 돌아가는 햇살
  const spin = still ? 0.2 : t * 0.12, N = 14
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const an = Math.atan2(y - cy, x - cx) + spin, k = (((an / (Math.PI * 2)) * N) % 1 + 1) % 1; if (k < 0.5) g.r(x, y, 2, 2, b) }
  const k = H > 130 ? 3 : 2, foot = H - 13, w = PW * k
  disc(g, cx, foot - 2, 34 + k * 6, K, 9); disc(g, cx, foot - 3, 33 + k * 6, '#171D49', 8); disc(g, cx, foot - 5, 33 + k * 6, c, 8); disc(g, cx, foot - 5, 30 + k * 6, '#FFF6E0', 7)
  for (let i = 0; i < 10; i++) { const q = (i / 10) * Math.PI * 2 + (still ? 0 : t); g.r(cx + Math.cos(q) * (33 + k * 6), foot - 1 + Math.sin(q) * 7, 2, 1, Math.sin(q) > -0.3 ? '#FFD25E' : a) }
  PROPS[v.kind].forEach((p, i) => { const m = ART[p], s = [-1, 1, -1, 1][i], up = i < 2 ? 0.3 : 0.62, x = cx + s * (w * 0.5 + 18 + (i % 2) * 5 + (i < 2 ? 0 : 7)), y = H * up + (still ? 0 : Math.sin(t * 2 + i * 1.7) * 3), z = H > 130 ? 2 : 1; const im = sprite(`prop|${p}`, m[0].length, m.length, q => q.art(m, 0, 0)); big(g, im, x - (im.width * z) / 2, y - (im.height * z) / 2, z) })
  const s = still ? 9 : t - v.since, pop = s < 0.12 ? 6 : s < 0.22 ? -3 : 0, cheer = s < 0.9
  big(g, person(v.look, cheer ? 'cheer' : Math.floor(t / 3) % 3 === 1 ? 'wave' : 'hold', cheer ? 'happy' : blinkAt(t, 2)), cx - w / 2, foot - PH * k + pop - 1, k)
  sign(g, v.name, cx, 5, Math.min(W - 12, 176), still ? 0 : Math.round(Math.sin(t * 1.3)))
}

/* ───────── 사업 고르기: 돈을 내는 곳의 풍경 ───────── */
export const conveyor = (g: Px, x: number, y: number, w: number, t: number) => { g.r(x, y, w, 7, K); g.r(x + 1, y + 1, w - 2, 5, '#4A5274'); for (let i = ((Math.floor(t * 10) % 8) + 8) % 8; i < w - 3; i += 8) g.r(x + 1 + i, y + 1, 2, 5, '#7B84A6'); for (let i = 4; i < w; i += 14) { g.r(x + i, y + 7, 3, 6, K) } }
export function drawSector(g: Px, f: Frame, id: string, look: Look, crew: Look[]) {
  const { W, H, t, still } = f, F = H - 20, m = Math.round(W / 2)
  if (id === 'consumer') {
    sky(g, 'summer', 0, 0, W, F); city(g, 0, F, W, Math.min(50, F - 20), 23, false); city(g, 0, F, W, Math.min(30, F - 34), 7, false, true)
    g.r(0, F, W, H - F, '#C9CDDA'); g.r(0, F, W, 1, K); g.r(0, F + 1, W, 2, '#E9ECF4'); g.r(0, H - 5, W, 5, '#565E7D'); for (let x = 4; x < W; x += 18) g.r(x, H - 3, 9, 1, '#FFD25E')
    // 찻집
    g.r(4, F - 36, 46, 36, K); g.r(5, F - 35, 44, 35, '#F0CB95'); for (let i = 0; i < 6; i++) g.r(3 + i * 8, F - 38, 8, 8, i % 2 ? '#fff' : '#D8434B'); g.r(3, F - 30, 48, 1, K); g.r(9, F - 25, 20, 15, K); g.r(10, F - 24, 18, 13, '#BFE0F5'); g.r(34, F - 26, 11, 26, K); g.r(35, F - 25, 9, 25, '#8A5636'); g.p(42, F - 12, '#FFD25E')
    // 건물만 한 휴대폰
    const ph = Math.min(74, F - 8), px = m - 21, py = F - ph
    g.r(px + 3, py, 38, ph, K); g.r(px, py + 3, 44, ph - 3, K); g.r(px + 2, py + 3, 40, ph - 4, '#2E3558'); g.r(px + 4, py + 7, 36, ph - 15, '#F4F6FF'); g.r(px + 17, py + 4, 10, 1, '#7B84A6'); g.r(px + 19, F - 5, 6, 2, '#7B84A6')
    g.r(px + 4, py + 7, 36, 14, '#2F49B8'); label(g, 'AI', px + 8, py + 7, 'px', '#fff', { align: 'left' })
    for (let i = 0; i < 4; i++) { const y = py + 19 + ((i * 11 - (still ? 0 : (t * 5) % 11) + 44) % 44); if (y < F - 14 && y > py + 18) { const l = i % 2 ? 0 : 12; g.r(px + 7 + l, y, 18, 7, i % 2 ? '#DDE6FF' : '#FFE9A8'); g.r(px + 9 + l, y + 2, 13, 1, '#7B84A6'); g.r(px + 9 + l, y + 4, 9, 1, '#A9B4D8') } }
    for (let i = 0; i < 4; i++) { const q = ((still ? 0.4 : t * 0.35) + i * 0.27) % 1, x = m + 30 + i * 9 - q * 18, y = F - 30 - q * 34; if (q < 0.9) g.art(i % 2 ? ART.heart : ART.coin, x, y) }
    ;[...crew, look].slice(0, W > 210 ? 4 : 3).forEach((L, i) => { const s = i % 2 ? -1 : 1, x = still ? m + 34 + i * 24 : ((rnd(i + 3) * (W + 60) + s * t * (9 + i * 2)) % (W + 60) + W + 60) % (W + 60) - 30; if (Math.abs(x - m) < 24 && i === 0) return; stand(g, person(L, Math.floor(t * 6 + i) % 2 ? 'walk1' : 'walk2', i % 2 ? 'happy' : 'talk', { flip: s < 0 }), x, H - 4) })
    return
  }
  if (id === 'gov') {
    sky(g, 'spring', 0, 0, W, F); city(g, 0, F, W, 34, 51, false)
    const bw = Math.min(150, W - 34), bh = Math.min(66, F - 16), bx = m - Math.floor(bw / 2), by = F - bh
    g.r(m, by - 12, 1, 8, K); g.r(m + 1, by - 12, 10, 6, '#2F49B8'); g.r(m + 1, by - 12, 10 - (Math.floor(t * 4) % 2), 2, '#7E9BFF')
    for (let i = 0; i < 9; i++) g.r(bx + 6 + i * 6, by + 8 - i, bw - 12 - i * 12, 1, i === 8 ? K : '#D9DEEC'); g.r(m - 7, by + 2, 14, 5, '#8E9BC6')
    g.r(bx, by + 9, bw, bh - 9, K); g.r(bx + 1, by + 10, bw - 2, bh - 10, '#B9C2DB'); g.r(bx - 2, by + 7, bw + 4, 15, K); g.r(bx - 1, by + 8, bw + 2, 13, '#EEF1F9'); g.r(bx - 1, by + 19, bw + 2, 2, '#CDD5EA')
    const n = Math.floor(bw / 22); for (let i = 0; i < n; i++) { const x = bx + 6 + Math.round((i * (bw - 20)) / (n - 1)); g.r(x, by + 22, 8, bh - 26, K); g.r(x + 1, by + 22, 6, bh - 26, '#F7F9FF'); g.r(x + 5, by + 22, 2, bh - 26, '#CDD5EA'); g.r(x - 1, by + 22, 10, 2, '#EEF1F9'); g.r(x - 1, F - 6, 10, 2, '#EEF1F9') }
    const dh = Math.min(30, bh - 24) // 문이 간판을 가리지 않게
    if (dh > 8) { g.r(m - 11, F - dh, 22, dh, K); g.r(m - 10, F - dh + 1, 20, dh - 1, '#3E4A7C'); g.r(m - 1, F - dh + 1, 2, dh - 1, K); g.r(m - 4, F - Math.round(dh / 2), 2, 3, '#FFD25E'); g.r(m + 2, F - Math.round(dh / 2), 2, 3, '#FFD25E') }
    for (let i = 0; i < 3; i++) { g.r(bx - 6 - i * 5, F - 4 + i * 2, bw + 12 + i * 10, 2, K); g.r(bx - 5 - i * 5, F - 4 + i * 2, bw + 10 + i * 10, 1, '#EEF1F9') }
    g.r(0, F + 2, W, H - F, '#D6CDB4'); g.r(0, F + 2, W, 1, '#B8AD8E')
    label(g, '전산 민원실', m, by + 9, 'mini', '#1B1E33')
    const slam = still ? 0 : (t % 2.4), y = slam < 0.12 ? 6 : slam < 0.2 ? 8 : 0
    stand(g, person(NPC.gov, 'hold', Math.floor(t * 4) % 3 ? 'talk2' : 'talk'), m + 40, H - 5); stand(g, person(look, 'hold', 'focus'), m - 34, H - 5)
    desk(g, m + 4, H - 18); g.art(ART.docs, m - 2, H - 28); g.art(ART.stamp, m - 1, H - 44 + y); if (y) { g.r(m - 7, H - 30, 3, 1, '#D8434B'); g.r(m + 11, H - 30, 3, 1, '#D8434B') }
    return
  }
  if (id === 'mfg') {
    g.r(0, 0, W, F, '#7E8AA8'); for (let x = 0; x < W; x += 12) g.r(x, 0, 1, F, '#738099'); g.r(0, 0, W, 8, '#5A6484'); for (let x = 6; x < W; x += 34) { g.r(x, 8, 18, 4, K); g.r(x + 1, 8, 16, 3, '#FFF3C4'); g.c.globalAlpha = 0.1; for (let i = 0; i < F - 14; i += 2) g.r(x - i * 0.18, 12 + i, 18 + i * 0.36, 2, '#FFF3C4'); g.c.globalAlpha = 1 }
    pane(g, 12, 20, 34, 24, 'autumn', t, still); g.r(20, 26, 5, 18, '#9C5B45'); g.r(31, 22, 5, 22, '#9C5B45'); for (let i = 0; i < 3; i++) { const q = ((still ? 0.4 : t * 0.4) + i * 0.33) % 1; g.r(32 + q * 8, 22 - 0 + (1 - q) * 3 - 2, 3, 2, '#E8EBF4') }
    g.r(0, F - 5, W, 5, '#5A6484'); g.r(0, F - 1, W, 1, K); g.r(0, F, W, H - F, '#A9AFC0'); for (let x = -6; x < W; x += 14) for (let i = 0; i < 5; i++) g.r(x + i, F + 2 + i, 7, 1, '#FFD25E')
    const y = F - 10, step = still ? 0 : t * 10
    conveyor(g, 0, y, W, still ? 0 : t)
    for (let i = 0; i < 5; i++) { const x = ((i * 48 + step) % (W + 48)) - 24, ok = x > m; g.art(ART.box, x, y - 8); if (ok) { g.r(x + 3, y - 5, 7, 4, '#3E9B5F'); g.p(x + 5, y - 3, '#fff'); g.p(x + 6, y - 2, '#fff'); g.p(x + 7, y - 3, '#fff'); g.p(x + 8, y - 4, '#fff') } }
    // 검사 로봇 팔
    const sw = still ? 0.3 : Math.sin(t * 1.9), jx = m + 4 + sw * 12, jy = 30, hx = m + sw * 6, hy = y - 16 + Math.abs(sw) * 6
    g.r(m - 9, 8, 26, 7, K); g.r(m - 8, 9, 24, 5, '#F2B33C'); for (let i = 0; i < 4; i++) g.r(m - 6 + i * 6, 10, 3, 3, '#1B1E33')
    for (const [w, c] of [[5, K], [3, '#F08A3C']] as const) { for (let i = 0; i <= 20; i++) { const q = i / 20; g.r(m + 4 + (jx - m - 4) * q - w / 2, 14 + (jy - 14) * q, w, w, c) } for (let i = 0; i <= 20; i++) { const q = i / 20; g.r(jx + (hx - jx) * q - w / 2, jy + (hy - jy) * q, w, w, c) } }
    disc(g, Math.round(jx), jy + 1, 4, K); disc(g, Math.round(jx), jy + 1, 3, '#FFD25E'); g.r(hx - 5, hy, 11, 5, K); g.r(hx - 4, hy + 1, 9, 3, '#8CC7F2'); g.c.globalAlpha = 0.35; for (let i = 0; i < 9; i++) g.r(hx - 3 - i * 0.6, hy + 5 + i, 7 + i * 1.2, 1, '#8CF0FF'); g.c.globalAlpha = 1
    stand(g, person(look, 'hold', 'focus', { hat: 'helmet' }), Math.round(W * 0.2), H - 3); stand(g, person(NPC.inspect, Math.floor(t * 3) % 4 ? 'stand' : 'wave', 'happy', {}), Math.round(W * 0.84), H - 3)
    return
  }
  if (id === 'research') {
    g.r(0, 0, W, F, '#1A2150'); for (let y = 6; y < F; y += 12) g.r(0, y, W, 1, '#222B62'); g.r(0, F, W, H - F, '#2A3468'); g.r(0, F, W, 1, K); for (let x = 0; x < W; x += 22) g.r(x, F + 1, 1, H - F, '#35417E'); g.r(0, F + 9, W, 1, '#35417E')
    for (let i = 0; i * 22 < W; i++) { const x = i * 22 + 2; if (Math.abs(x + 9 - m) < 40) continue; rack(g, x, F - 2, 0.7, i % 2 === 0, t + i, false); rack(g, x, F - 36, 0.7, i % 2 === 1, t + i * 2, false) }
    // 큰 화면: 내려가는 손실 곡선
    const w = 72, x0 = m - w / 2, y0 = 9, h = Math.min(46, F - 44); g.r(x0 - 2, y0 - 2, w + 4, h + 4, K); g.r(x0, y0, w, h, '#0B1030'); g.r(x0, y0, w, 1, '#2F49B8'); for (let i = 1; i < 5; i++) g.r(x0 + 4, y0 + Math.round((h * i) / 5), w - 8, 1, '#18204E')
    const upto = still ? 1 : Math.min(1, (t % 7) / 4.5); let py = 0
    for (let i = 0; i < (w - 10) * upto; i++) { const q = i / (w - 10), y = y0 + 6 + (h - 14) * (1 - Math.exp(-q * 4.2)) + Math.sin(i * 1.9) * 2.2 * (1 - q); g.r(x0 + 5 + i, Math.min(y, py || y), 1, Math.max(1, Math.abs(y - (py || y))), '#7CF0A6'); py = y }
    g.art(ART.chip, m - 5, F - 18); g.r(m - 24, F - 6, 48, 4, K); g.r(m - 23, F - 5, 46, 2, '#7B84A6'); g.r(m - 20, F - 2, 3, 8, K); g.r(m + 17, F - 2, 3, 8, K)
    const lab = crew[0] ?? look; stand(g, person({ ...lab, id: `${lab.id}-lab`, cut: 'coat', prop: 'flask' }, 'hold', upto > 0.9 ? 'happy' : 'focus', { hat: 'goggles' }), m - 40, H - 4); stand(g, person(look, upto > 0.9 && !still ? 'cheer' : 'stand', upto > 0.9 ? 'happy' : 'ok'), m + 40, H - 4)
    if (Math.floor(t * 2) % 5 === 0) emote(g, m - 40, H - 40, 'bulb', 1)
    return
  }
  // 기업 자동화: 서류 더미가 기계를 지나 정리된다
  g.r(0, 0, W, F, '#D6DEEE'); g.r(0, F - 16, W, 16, '#C2CCE2'); g.r(0, F - 17, W, 1, '#A7B3CC'); pane(g, 14, 10, 40, 24, 'autumn', t, still); pane(g, W - 54, 10, 40, 24, 'autumn', t, still)
  g.r(0, F - 3, W, 3, '#8D98B5'); g.r(0, F - 1, W, 1, K); g.r(0, F, W, H - F, '#C79A66'); for (let y = F + 6; y < H; y += 7) g.r(0, y, W, 1, '#BC8F5B')
  const y = F - 2
  conveyor(g, 0, y, W, still ? 0 : t)
  for (let i = 0; i < 6; i++) { const x = ((i * 36 + (still ? 0 : t * 10)) % (W + 36)) - 18; if (Math.abs(x + 5 - m) < 24) continue; if (x < m) { const tilt = i % 3 - 1; g.art(ART.paper, x, y - 11 + (i % 2)); g.art(ART.paper, x + 3 + tilt, y - 14) } else g.art(ART.docs, x, y - 11) }
  g.r(m - 25, y - 44, 50, 46, K); g.r(m - 24, y - 43, 48, 44, '#2F49B8'); g.r(m - 24, y - 43, 48, 2, '#7E9BFF'); g.r(m - 24, y - 3, 48, 4, '#1B2A72'); g.r(m - 25, y - 14, 5, 14, K); g.r(m + 20, y - 14, 5, 14, K)
  g.r(m - 17, y - 36, 34, 17, K); g.r(m - 16, y - 35, 32, 15, '#0B1030'); const n = still ? 4 : Math.floor(t * 3) % 6; for (let i = 0; i < 4; i++) { g.r(m - 13, y - 33 + i * 3, 14 + ((i * 5) % 9), 1, i < n ? '#7CF0A6' : '#3A478A'); if (i < n) { g.p(m + 11, y - 33 + i * 3, '#7CF0A6') } }
  for (const [dx, k] of [[-12, 1], [0, -1], [12, 1]] as const) { const a = Math.floor((still ? 0 : t * 6) * k) & 1; g.r(m + dx - 3, y - 14, 7, 7, K); g.r(m + dx - 2, y - 13, 5, 5, '#FFD25E'); g.r(m + dx - (a ? 4 : 3), y - (a ? 11 : 12), a ? 9 : 7, a ? 1 : 3, a ? K : '#FFD25E'); g.p(m + dx, y - 11, K) }
  for (let i = 0; i < 2; i++) { const q = ((still ? 0.3 : t * 0.7) + i * 0.5) % 1; g.r(m + 14 + q * 3, y - 47 - q * 12, 3, 3, '#F4F6FF') }
  stand(g, person(NPC.client, Math.floor(t * 3) % 4 ? 'stand' : 'wave', 'happy'), Math.round(W * 0.86), H - 3); stand(g, person(look, 'hold', blinkAt(t, 3)), Math.round(W * 0.15), H - 3)
}
