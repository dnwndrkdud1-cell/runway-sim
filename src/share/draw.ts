import { FRAMES, cells } from '../ui/kit'
import { ART } from '../ui/pixel/art'
import { Px } from '../ui/pixel/px'
import { EndWorld, drawFly } from '../ui/pixel/worlds'
import { LOGO_H, LOGO_W, drawLogo } from '../ui/pixel/title'
import { SIZES, type CardData, type CardSize } from './card'

/** 결과 카드. 화면과 같은 도트 붓으로 그린다. 이름, 회사 이름, 이력서, 거래처는 넣지 않는다. */
export interface DrawReport { boxes: { text: string; x: number; y: number; w: number; size: number }[]; overflow: string[] }
type Ctx = CanvasRenderingContext2D
type F = 'px' | 'dot' | 'mini'
const FONT: Record<F, [string, number, number]> = { px: ["'RW Pixel'", 12, 700], dot: ["'RW Dot'", 15, 400], mini: ["'RW Mini'", 12, 400] }
const BACK = "'Apple SD Gothic Neo','Noto Sans KR','Malgun Gothic',sans-serif"
const COL = { up: '#3E57CB', down: '#F2A93B', cris: '#D8343C', dead: '#1B1E33', none: '#E2D8BF' }

/** 낮은 해상도로 그린 장면을 k배로 키워 붙인다 */
function scene(c: Ctx, x: number, y: number, W: number, H: number, k: number, draw: (g: Px) => void) {
  const b = document.createElement('canvas')
  b.width = W
  b.height = H
  const q = b.getContext('2d')!
  q.imageSmoothingEnabled = false
  draw(new Px(q))
  c.imageSmoothingEnabled = false
  c.drawImage(b, x, y, W * k, H * k)
}
/** 아홉 조각 창틀을 캔버스에 그린다 */
function frame(c: Ctx, name: keyof typeof FRAMES, x: number, y: number, w: number, h: number, k: number) {
  const m = cells(FRAMES[name]), N = m[0].length, S = (N - 2) / 2, H = m.length, X = (i: number) => (i < S ? x + i * k : i >= N - S ? x + w - (N - i) * k : -1), Y = (j: number) => (j < S ? y + j * k : j >= S + 2 ? y + h - (N - j) * k : -1)
  for (let j = 0; j < H; j++) for (let i = 0; i < N; i++) {
    const col = m[j][i]
    if (!col) continue
    const x0 = i === S ? x + S * k : X(i), y0 = j === S ? y + S * k : Y(j)
    if (i === S + 1 || j === S + 1) continue
    c.fillStyle = col
    c.fillRect(x0, y0, i === S ? w - 2 * S * k : k, j === S ? h - 2 * S * k : k)
  }
}

export function drawCard(c: Ctx, d: CardData, size: CardSize): DrawReport {
  const short = d.grid.length <= 12
  const { w, h } = SIZES[size], rep: DrawReport = { boxes: [], overflow: [] }, wide = size === 'wide', story = size === 'story'
  /** 도트 글꼴은 정수배로만 쓴다. 폭이 넘치면 한 배씩 줄이고, 그래도 넘치면 줄임표를 단다. */
  const text = (t: string, x: number, y: number, f: F, k: number, col: string, o: { max?: number; align?: CanvasTextAlign; line?: number; min?: number; lineCol?: string } = {}): number => {
    const [fam, base, wt] = FONT[f], set = (n: number) => { c.font = `${wt} ${base * n}px ${fam},${BACK}` }
    let n = k, s = t
    set(n)
    while (o.max && c.measureText(s).width > o.max && n > (o.min ?? 2)) set(--n)
    while (o.max && c.measureText(s).width > o.max && s.length > 2) s = s.slice(0, s.endsWith('…') ? -2 : -1) + '…'
    const wd = c.measureText(s).width
    c.textAlign = 'left'
    c.textBaseline = 'alphabetic'
    const x0 = Math.round(o.align === 'right' ? x - wd : o.align === 'center' ? x - wd / 2 : x), by = y + base * n
    if (o.line) { c.lineJoin = 'miter'; c.miterLimit = 2; c.strokeStyle = o.lineCol ?? '#0B0E24'; c.lineWidth = o.line * 2; c.strokeText(s, x0, by) }
    c.fillStyle = col
    c.fillText(s, x0, by)
    rep.boxes.push({ text: s, x: x0, y: by, w: wd, size: base * n })
    if (x0 < 0 || x0 + wd > w || by > h) rep.overflow.push(s)
    return base * n
  }
  const art = (id: keyof typeof ART, x: number, y: number, k: number) => scene(c, x, y, ART[id][0].length, ART[id].length, k, g => g.art(ART[id], 0, 0))
  const logo = (cx: number, y: number, k: number) => scene(c, Math.round(cx - ((LOGO_W + 8) * k) / 2), y, LOGO_W + 8, LOGO_H + 8, k, g => drawLogo(g, (LOGO_W + 8) / 2, 4, 9, true))
  const place = (x: number, y: number, W: number, H: number, k: number, at?: number) => scene(c, x, y, W, H, k, g => {
    const f = { W, H, t: 4, dt: 0, still: true }
    if (d.scene === 'fly') { drawFly(g, f, [], at); return }
    const e = new EndWorld(d.scene, { crew: [], tier: 0, month: 12, season: 'winter', notes: [{ c: 'y' }, { c: 'r' }], product: 0.6, released: false, months: 0, crisis: false, mode: 'normal', focus: 'none', ad: false })
    e.at = at
    e.draw(g, f)
  })
  const legend = (x: number, y: number, k: number) => { let X = x; for (const [key, name] of [['up', '번 달'], ['down', '쓴 달'], ['cris', '밀린 달']] as const) { c.fillStyle = COL[key]; c.fillRect(X, y + k, 11 * k, 11 * k); X += 15 * k; text(name, X, y - k, 'mini', k, '#444A68'); X += c.measureText(name).width + 10 * k } }
  c.fillStyle = '#171C42'
  c.fillRect(0, 0, w, h)
  c.fillStyle = '#232A56'
  for (let y = 0; y < h; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < w; x += 32) c.fillRect(x, y, 4, 4)
  const unit = wide ? 4 : 6, tone = d.good ? '#FFD25E' : '#FFB3A9'

  const cellBox = (x: number, y: number, cw: number, ch: number, gap: number, u: number) => d.grid.forEach((k, i) => {
    const X = x + (i % 12) * (cw + gap), Y = y + Math.floor(i / 12) * (ch + gap)
    c.fillStyle = COL[k]
    c.fillRect(X, Y, cw, ch)
    if (k !== 'none') { c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(X, Y, cw, u) }
    if (k === 'cris' || k === 'dead') { c.fillStyle = '#fff'; for (let j = 0; j < 5; j++) { const a = X + Math.round(cw / 2 - 2.5 * u), b = Y + Math.round(ch / 2 - 2.5 * u); c.fillRect(a + j * u, b + j * u, u, u); c.fillRect(a + (4 - j) * u, b + j * u, u, u) } }
  })
  const stats = (x: number, y: number, iw: number, pair: number, small: number, bigk: number) => d.rows.forEach((r, i) => {
    const X = x + (i % 2) * (iw / 2 + 10), Y = y + Math.floor(i / 2) * pair, m = iw / 2 - 10
    text(r[0], X, Y, 'mini', small, '#5A607C', { max: m })
    text(r[1], X, Y + 12 * small + 6, 'px', bigk, '#1B1E33', { max: m, min: 2 })
  })
  if (wide) {
    place(0, 0, 135, 158, 4)
    logo(270, 18, 3)
    text(`${d.months}개월`, 270, 150, 'px', 10, '#FFD25E', { align: 'center', line: 12, max: 480, min: 6 })
    text(d.sub, 270, 290, 'px', 3, tone, { align: 'center', line: 8, max: 480 })
    frame(c, 'paper', 556, 22, 624, 458, 4)
    text(d.headline, 592, 48, 'px', 3, '#1B1E33', { max: 552, min: 2 })
    if (short) cellBox(592, 128, 37, 74, 9.8, 4); else cellBox(592, 104, 37, 29, 9.8, 4)
    legend(592, 296, 2)
    stats(592, 334, 552, 66, 2, 2)
    frame(c, 'hud', 556, 494, 624, 112, 4)
    text(d.code, 588, 512, 'px', 4, '#FFD25E', { max: 560 })
    text('같은 이력서 10장으로 도전. 가상 창업 게임입니다.', 588, 566, 'mini', 2, '#C4CBEE', { max: 560 })
    return rep
  }
  // 아래에서부터 높이를 정하고, 남는 만큼을 장면에 준다
  const K = story ? { pad: 46, head: 5, tag: 4, gap: 18, cell: 46, big: 4, small: 3, line: 3 } : { pad: 28, head: 4, tag: 3, gap: 12, cell: 32, big: 3, small: 2, line: 2 }
  const px = 40, pw = w - 80, x = px + 48, iw = pw - 96, foot = story ? 300 : 190, cellGap = story ? 12 : 9
  // 열두 달 판은 칸이 한 줄이라 키를 두 배로 늘린다
  const cellH = short ? K.cell * 2 : K.cell, gridH = short ? cellH : K.cell * 5 + cellGap * 4, pair = 12 * K.small + 8 + 12 * K.big + K.gap + 4, legendH = 16 * K.small + K.gap
  const causeH = d.causes.length ? 12 * K.small + 10 + d.causes.length * (15 * K.line + 8) + K.gap : 0
  const ph = K.pad * 2 + 12 * K.head + K.gap + 19 * K.tag + K.gap + gridH + K.gap + legendH + pair * 2 + causeH
  const py = h - foot - ph - (story ? 40 : 18), sh = Math.ceil((py - (story ? 40 : 16)) / unit)
  // 왼쪽에는 제목과 달수, 오른쪽에는 사람. 서로 가리지 않는다.
  place(0, 0, 180, sh, unit, 140)
  logo(40 + ((LOGO_W + 8) * (story ? 5 : 4)) / 2, story ? 56 : 20, story ? 5 : 4)
  text(`${d.months}개월`, 60, py - (story ? 216 : 170), 'px', story ? 14 : 11, '#FFD25E', { line: story ? 18 : 14, max: w * 0.62, min: 7 })
  frame(c, 'paper', px, py, pw, ph, 6)
  let y = py + K.pad
  text(d.headline, x, y, 'px', K.head, '#1B1E33', { max: iw, min: 3 })
  y += 12 * K.head + K.gap
  c.font = `700 ${12 * K.tag}px ${FONT.px[0]},${BACK}`
  const lw = c.measureText(d.sub).width
  c.fillStyle = d.good ? '#2F49B8' : '#C5343B'
  c.fillRect(x, y, lw + 12 * K.tag, 19 * K.tag)
  text(d.sub, x + 6 * K.tag, y + 2 * K.tag, 'px', K.tag, '#fff')
  y += 19 * K.tag + K.gap
  cellBox(x, y, Math.floor((iw - cellGap * 11) / 12), cellH, cellGap, story ? 5 : 4)
  y += gridH + K.gap
  legend(x, y, K.small)
  text('칸 하나가 한 달', x + iw, y, 'mini', 2, '#5A607C', { align: 'right' })
  y += legendH
  stats(x, y, iw, pair, K.small, K.big)
  y += pair * 2
  if (d.causes.length) {
    text(d.good ? '회사를 지킨 갈림길' : '결과를 가른 갈림길', x, y, 'mini', K.small, '#5A607C')
    y += 12 * K.small + 10
    for (const t of d.causes) { text(t, x, y, 'dot', K.line, '#1B1E33', { max: iw, min: 2 }); y += 15 * K.line + 8 }
  }
  if (sh < 66) rep.overflow.push(`장면이 너무 낮음 ${sh}`)
  // 도전 코드
  const fy = h - foot
  frame(c, 'hud', px, fy, pw, foot - (story ? 60 : 30), 6)
  art('docs', px + 40, fy + (story ? 60 : 44), story ? 9 : 6)
  const tx = px + 40 + 13 * (story ? 9 : 6) + 34, tw = w - 40 - 40 - tx
  text(d.code, tx, fy + (story ? 40 : 20), 'px', story ? 6 : 4, '#FFD25E', { max: tw })
  text('이력서 10장 가운데 누구를 뽑겠습니까?', tx, fy + (story ? 128 : 76), 'dot', story ? 3 : 2, '#FFFFFF', { max: tw })
  text(`가상 창업 게임. 모든 인물·회사·금액은 가상입니다.`, tx, fy + (story ? 186 : 112), 'mini', 2, '#B9C2EE', { max: tw, min: 2 })
  return rep
}

export async function renderCard(d: CardData, size: CardSize): Promise<{ canvas: HTMLCanvasElement; report: DrawReport }> {
  const t = d.headline + d.sub + d.causes.join('') + d.rows.flat().join('') + d.code
  try { await Promise.all((['px', 'dot', 'mini'] as F[]).map(f => document.fonts.load(`${FONT[f][2]} ${FONT[f][1] * 3}px ${FONT[f][0]}`, t))) } catch { /* 글꼴을 못 불러도 기본 글꼴로 그린다 */ }
  const canvas = document.createElement('canvas')
  canvas.width = SIZES[size].w
  canvas.height = SIZES[size].h
  return { canvas, report: drawCard(canvas.getContext('2d')!, d, size) }
}
