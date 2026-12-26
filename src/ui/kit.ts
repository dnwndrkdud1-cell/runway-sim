/** 게임 창틀. 아홉 조각 그림을 화면 점에 딱 맞춰 그려서 CSS 변수로 넘긴다.
 *  칸 하나는 화면에서 2px이고, 인물·배경과 같은 붓 크기다. */
export const U = 2
/** 모서리 조각의 크기(칸)와 아래로 떨어지는 그림자(칸) */
const S = 7, D = 2, N = S * 2 + 2
const CUT: Record<number, number[]> = { 1: [1], 2: [2, 1], 3: [3, 1, 1], 4: [4, 2, 1, 1] }

export interface Nine {
  /** 모서리를 깎는 정도 */
  r: 1 | 2 | 3 | 4
  /** 바깥에서 안으로 들어가는 테두리 색 */
  rings: string[]
  fill: string
  /** 안쪽 윗변과 아랫변의 빛과 그늘 */
  hi?: string; lo?: string; depth?: number
  /** 떨어지는 그림자 */
  drop?: string
  /** 아래가 열린 틀(색인표) */
  open?: boolean
}
const INK = '#1B1E33', SH = 'rgba(8,10,28,.34)'
export const FRAMES: Record<string, Nine> = {
  paper: { r: 3, rings: [INK, '#FFFFFF'], fill: '#FBF6EA', lo: '#E4D8BC', depth: 1, drop: SH },
  card: { r: 2, rings: ['#A3946C'], fill: '#FFFFFF', lo: '#E9DFC7', depth: 2 },
  cardon: { r: 2, rings: [INK, '#FFD25E'], fill: '#FFF7DC', lo: '#F3DC9B', depth: 1 },
  slot: { r: 2, rings: ['#C9BB96'], fill: '#EFE6D0' },
  well: { r: 2, rings: [INK], fill: '#0E1230', hi: '#070A20' },
  win: { r: 3, rings: [INK, '#6E8BF0', '#2F49B8', INK], fill: '#FBF6EA', drop: SH },
  dlg: { r: 3, rings: [INK, '#F4F6FF', '#5B6CB8'], fill: '#171D49', drop: SH },
  hud: { r: 2, rings: ['#0B0E24', '#46548F'], fill: '#1A2048' },
  hudhot: { r: 2, rings: ['#3B070C', '#F0675E'], fill: '#7E161E' },
  btn: { r: 2, rings: [INK], fill: '#F7F8FF', hi: '#FFFFFF', lo: '#B4BCDD', depth: 2, drop: SH },
  btndown: { r: 2, rings: [INK], fill: '#DDE2F6', hi: '#B4BCDD' },
  yel: { r: 2, rings: [INK], fill: '#FFD25E', hi: '#FFF1C4', lo: '#DB8E27', depth: 2, drop: SH },
  yeldown: { r: 2, rings: [INK], fill: '#F2B840', hi: '#DB8E27' },
  red: { r: 2, rings: [INK], fill: '#C9323A', hi: '#FF8F84', lo: '#8A1A24', depth: 2, drop: SH },
  reddown: { r: 2, rings: [INK], fill: '#AE2830', hi: '#7E161E' },
  blue: { r: 2, rings: [INK], fill: '#2F49B8', hi: '#7E9BFF', lo: '#1B2A72', depth: 2 },
  off: { r: 2, rings: ['#7C7F92'], fill: '#C9CBD6', lo: '#ADB0C0', depth: 1 },
  tag: { r: 1, rings: ['#BFAF87'], fill: '#FFFFFF' },
  taggood: { r: 1, rings: ['#7B90E6'], fill: '#EEF2FF' },
  tagbad: { r: 1, rings: ['#DB9A3A'], fill: '#FFF4DB' },
  tagred: { r: 1, rings: ['#D8606A'], fill: '#FFEDEA' },
  note: { r: 2, rings: ['#8FA0E0'], fill: '#EAEFFF' },
  amber: { r: 2, rings: ['#D59A34'], fill: '#FFEFC6' },
  alarm: { r: 2, rings: ['#C6474E'], fill: '#FFE5E1' },
  bank: { r: 3, rings: ['#1F5746', '#BFE3CF'], fill: '#E9F6EE', drop: SH },
  news: { r: 1, rings: [INK, '#FFFFFF'], fill: '#F3EEE0', drop: SH },
  tab: { r: 3, rings: [INK, '#5B6CB8'], fill: '#33407A', open: true },
  tabon: { r: 3, rings: [INK, '#FFFFFF'], fill: '#FBF6EA', open: true },
}

/** 칸마다 색을 정한다 */
export function cells(f: Nine): string[][] {
  const H = N + D, cut = CUT[f.r], out: string[][] = Array.from({ length: H }, () => Array(N).fill(''))
  const ins = (y: number) => cut[y] ?? (f.open ? 0 : cut[N - 1 - y] ?? 0)
  const inside = (x: number, y: number) => y >= 0 && (f.open || y < N) && x >= ins(Math.min(y, N - 1)) && x < N - ins(Math.min(y, N - 1))
  const layer: number[][] = Array.from({ length: H }, (_, y) => Array.from({ length: N }, (_, x) => (inside(x, y) ? 99 : -1)))
  for (let k = 0; k <= f.rings.length; k++) {
    const hit: [number, number][] = []
    for (let y = 0; y < H; y++) for (let x = 0; x < N; x++) if (layer[y][x] === 99) {
      const nb = (a: number, b: number) => (b >= H && f.open ? 99 : layer[b]?.[a] ?? -1)
      if ([nb(x - 1, y), nb(x + 1, y), nb(x, y - 1), nb(x, y + 1)].some(v => v < k)) hit.push([x, y])
    }
    hit.forEach(([x, y]) => { layer[y][x] = k })
  }
  const R = f.rings.length, core = (x: number, y: number) => (layer[y]?.[x] ?? -1) >= R
  for (let y = 0; y < H; y++) for (let x = 0; x < N; x++) {
    const v = layer[y][x]
    if (v < 0) { if (f.drop && !f.open && inside(x, y - D)) out[y][x] = f.drop; continue }
    if (v < R) { out[y][x] = f.rings[v]; continue }
    out[y][x] = f.fill
    if (f.hi && !core(x, y - 1)) out[y][x] = f.hi
    if (f.lo && !f.open) for (let d = 1; d <= (f.depth ?? 1); d++) if (!core(x, y + d)) { out[y][x] = f.lo; break }
  }
  return out
}

function url(f: Nine, k: number): string {
  const c = document.createElement('canvas'), m = cells(f)
  c.width = N * k
  c.height = (N + D) * k
  const g = c.getContext('2d')
  if (!g) return 'none'
  m.forEach((row, y) => row.forEach((col, x) => { if (col) { g.fillStyle = col; g.fillRect(x * k, y * k, k, k) } }))
  return `url(${c.toDataURL('image/png')})`
}

/** 화면 배율에 맞춰 창틀을 그리고 CSS에 알린다 */
export function dress(root: HTMLElement = document.documentElement) {
  const k = Math.max(1, Math.round(U * (window.devicePixelRatio || 1))), st = root.style
  for (const [name, f] of Object.entries(FRAMES)) { st.setProperty(`--f-${name}`, url(f, k)); st.setProperty(`--g-${name}`, f.fill) }
  st.setProperty('--sl', `${S * k} ${S * k} ${(S + D) * k} ${S * k} fill`)
  st.setProperty('--sw', `${S * U}px ${S * U}px ${(S + D) * U}px ${S * U}px`)
  st.setProperty('--so', `0 0 ${D * U}px 0`)
}
export function watchDress() {
  dress()
  let last = window.devicePixelRatio
  addEventListener('resize', () => { if (window.devicePixelRatio !== last) { last = window.devicePixelRatio; dress() } })
}
