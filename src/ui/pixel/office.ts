import type { Role } from '../../engine'
import { ART, type ArtId } from './art'
import { NPC, PH, PW, person, type Expr, type Look, type NpcId, type Pose } from './people'
import { K, Px } from './px'
import { board, calendar, clock, coins, cooler, desk, door, emote, laptop, mug, pane, plane, plant, rack, safe, shelf, type Note, type SkyId } from './scenery'

export interface Crew { id: string; look: Look; role: Role; mood: 'ok' | 'happy' | 'tired' | 'worry'; away: boolean; warn: boolean; /** 팀장 */ lead?: boolean; /** 다른 회사의 전화를 받았다 */ call?: boolean }
/** 화면이 보여 줄 회사의 지금 모습. 엔진 상태에서 만들고, 이 파일은 그리기만 한다. */
export interface Snapshot {
  crew: Crew[]; tier: 0 | 1 | 2; month: number; season: SkyId; notes: Note[]; product: number; released: boolean; months: number; crisis: boolean
  mode: 'normal' | 'crunch' | 'rest'; focus: 'none' | 'interview' | 'quality' | 'sales' | 'docs' | 'ship'; ad: boolean; visitor?: NpcId
  /** 올해의 파도를 펼쳐 놓았는가. 사무실 바닥으로 물이 밀려든다. */
  tide?: boolean
  /** 펼쳐 놓은 서류의 분위기. 기회는 금빛, 악재는 경고 띠, 인사 시즌은 깃발과 낙엽 */
  mood?: 'chance' | 'blow' | 'leak' | 'flu' | 'hr' | 'net' | 'move' | 'eve' | 'rope' | 'duel' | 'brink' | 'relic'
  /** 폭풍 한가운데인 달. 창밖에 비가 치고 가끔 번개가 떨어진다. */
  storm?: boolean
  /** 찾아온 사람의 모습을 그대로 준다(맞수) */
  guest?: Look
}
export type Cue = 'coin' | 'pay' | 'page' | 'good' | 'bad' | 'mail' | 'step' | 'release' | 'alarm' | 'thunder'
export interface MonthFx { coinsIn: number; coinsOut: number; accepted: number; rework: number; offers: number; released: boolean; incident: boolean; months: number; /** 사기꾼이 돈주머니를 들고 달아나는 때(초). 0이면 없다. */ thief?: number; /** 자리를 옮긴 사람들과 짐을 드는 때(초) */ moved?: string[]; movedAt?: number }

interface Actor { c: Crew; x: number; y: number; row: 0 | 1; seatX: number; path: [number, number][]; sit: boolean; leaving: boolean; delay: number; joy: number; seed: number; /** 놀란 채로 남은 시간 */ gasp?: number; /** 짐을 들고 자리를 옮기는 중 */ box?: boolean }
interface Bit { x: number; y: number; vx: number; vy: number; g: number; life: number; col: string; art?: ArtId; to?: [number, number]; from?: [number, number]; dur?: number; age: number; cue?: Cue }

const ICON: Record<Role, ArtId> = { build: 'bolt', sell: 'mail', deliver: 'docs', secure: 'shield', care: 'heart', finance: 'coin' }
/** 사무실 고양이. 걷고, 앉고, 잔다. 누르면 하트가 뜬다. */
export const CAT = {
  walk1: ['...........k..k', 'k..........kkkk', '.k........kokok', '.k.kkkkkkkkoook', '..kooohooohokk.', '..koooooooook..', '..kokkkkkokok..', '..kk....kk.kk..'],
  walk2: ['...........k..k', '.k.........kkkk', 'k.........kokok', 'k..kkkkkkkkoook', '.kkooohooohokk.', '..koooooooook..', '..kkok..kkok...', '....kk....kk...'],
  sit: ['....k..k.', '....kkkk.', '...kokok.', '...koook.', '..kkhkk..', '.kohooook', 'kkoooohok', 'k.kokkok.', '.kkkkkkk.'],
  nap: ['.....kkkkk.....', '..kkkohohokk...', '.kkoooooooook..', 'kokokohoohooook', 'kooookoooooook.', '.kkkkkkkkkkkk..'],
} as const
const hash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h }

export class OfficeWorld {
  actors = new Map<string, Actor>()
  bits: Bit[] = []
  now = 0
  W = 187; H = 128
  s: Snapshot | null = null
  lapse = 0; lapseDur = 0; flip = 0; doorOpen = 0; shake = 0; smoke = 0; fly = 0; thief = 0
  queue: { at: number; run: () => void }[] = []
  cat = { x: 78, dir: 1, mode: 'walk' as 'walk' | 'sit' | 'nap', left: 6, love: 0 }
  cue: (c: Cue) => void = () => {}

  get floor() { return this.H - 58 }
  size(W: number, H: number) { if (W === this.W && H === this.H) return; this.W = W; this.H = H; if (this.s) this.seat(true) }

  /** 자리 배치: 대표는 뒷줄 가운데, 팀원은 앞줄부터 */
  private slots(n: number): { x: number; row: 0 | 1 }[] {
    const cap = Math.max(3, Math.floor((this.W - 6) / 37)), front = Math.min(n - 1, cap), back = n - front, mid = this.W / 2
    const fs = Math.min(front <= 3 ? 52 : front === 4 ? 45 : 42, (this.W - 6) / Math.max(1, front)), fx = mid - (fs * (front - 1)) / 2 - (front === 1 ? 24 : 0)
    const F = Array.from({ length: front }, (_, i) => ({ x: Math.round(fx + i * fs), row: 1 as const }))
    // 앞사람 머리에 가리지 않도록 대표는 앞줄 사이에 앉는다
    if (back === 1) return [{ x: Math.round(front === 1 ? mid + 22 : front % 2 ? mid + fs / 2 : mid), row: 0 }, ...F]
    const L = back > 3 ? 30 : 66, R = this.W - 30, bs = Math.min(fs, (R - L) / Math.max(1, back - 1)), bx = (L + R) / 2 - (bs * (back - 1)) / 2
    const B = Array.from({ length: back }, (_, i) => ({ x: Math.round(bx + i * bs), row: 0 as const })), boss = B.splice(Math.floor((back - 1) / 2), 1)[0]
    return [boss, ...F, ...B]
  }
  rowY(row: 0 | 1) { return row === 0 ? this.floor + 10 : this.H - 21 }
  private seat(now = false) {
    const s = this.s!, slots = this.slots(s.crew.length)
    s.crew.forEach((c, i) => {
      const a = this.actors.get(c.id), q = slots[i]
      if (!a) return
      a.c = c; a.row = q.row; a.seatX = q.x
      if (now || (a.sit && Math.abs(a.x - q.x) + (a.y === this.rowY(q.row) ? 0 : 99) < 2)) { a.x = q.x; a.y = this.rowY(q.row); a.sit = true; a.path = [] }
      else if (!a.leaving) { a.path = [[q.x, a.y], [q.x, this.rowY(q.row)]]; a.sit = false }
    })
  }
  sync(s: Snapshot, still: boolean) {
    const first = !this.s
    this.s = s
    for (const c of s.crew) if (!this.actors.has(c.id)) {
      const walk = !first && !still
      this.actors.set(c.id, { c, x: walk ? this.W - 13 : 0, y: this.floor + 4, row: 1, seatX: 0, path: [], sit: !walk, leaving: false, delay: walk ? 0.5 : 0, joy: walk ? 3.5 : 0, seed: hash(c.id) })
      if (walk) this.doorOpen = 2.2
    }
    for (const [id, a] of this.actors) if (!s.crew.some(c => c.id === id) && !a.leaving) {
      if (still) { this.actors.delete(id); continue }
      a.leaving = true; a.sit = false; a.delay = 0.6; a.path = [[a.x, this.H - 6], [this.W - 13, this.H - 6], [this.W - 13, this.floor + 4]]
      this.doorOpen = 5
    }
    this.seat(first || still)
  }

  after(sec: number, run: () => void) { this.queue.push({ at: this.now + sec, run }) }
  /** 한 달이 지나가는 장면. 돈은 문에서 금고로, 금고에서 사람들에게로 움직인다. */
  playMonth(fx: MonthFx) {
    this.queue = []; this.bits = []
    this.lapse = 0; this.lapseDur = 1.5; this.flip = 0.0001
    this.cue('page')
    const S: [number, number] = [36, this.floor - 2], D: [number, number] = [this.W - 13, this.floor - 12]
    for (let i = 0; i < Math.min(6, fx.coinsIn); i++) this.after(0.45 + i * 0.13, () => this.toss(D, S, 'coin', 0.55, 'coin'))
    const crew = [...this.actors.values()].filter(a => !a.leaving), out0 = fx.coinsIn ? 1.25 : 0.7
    for (let i = 0; i < Math.min(9, fx.coinsOut); i++) { const a = crew[i % Math.max(1, crew.length)]; if (a) this.after(out0 + i * 0.09, () => { this.toss(S, [a.x, a.y - 12], 'coin2', 0.42, 'pay'); a.joy = Math.max(a.joy, 0.9) }) }
    const end = out0 + 0.75
    for (let i = 0; i < Math.min(3, fx.accepted); i++) this.after(end + i * 0.3, () => { this.confetti(this.W / 2, this.floor - 8, 22); crew.forEach(a => { a.joy = 1.6 }); this.cue('good') })
    if (fx.rework) this.after(end + 0.15, () => { this.shake = 0.5; this.cue('bad') })
    for (let i = 0; i < Math.min(3, fx.offers); i++) this.after(end + 0.25 + i * 0.18, () => { const b = crew[0]; if (b) this.toss(D, [b.x + 8, b.y - 4], 'mail', 0.6, 'mail') })
    if (fx.thief) this.after(fx.thief, () => { this.thief = 0.0001; this.doorOpen = 3; this.shake = 0.3; this.cue('alarm'); crew.forEach(a => { a.gasp = 2.6 }) })
    // 옮긴 사람은 상자를 들고 사무실을 한 바퀴 돌아 새 일을 시작한다
    for (const id of fx.moved ?? []) this.after(fx.movedAt ?? 0.5, () => { const a = this.actors.get(id); if (a && a.sit) { a.sit = false; a.box = true; const y = this.H - 6; a.path = [[a.x, y], [a.x < this.W / 2 ? this.W - 40 : 40, y], [a.seatX, y], [a.seatX, this.rowY(a.row)]] } })
    if (fx.incident) this.after(end, () => { this.smoke = 2.6; this.cue('alarm') })
    if (fx.released) this.after(end + 0.1, () => { this.fly = 0.0001; this.cue('release'); crew.forEach(a => { a.joy = 2.4 }); this.confetti(this.W / 2, this.floor - 14, 40) })
  }
  toss(from: [number, number], to: [number, number], art: ArtId, dur: number, cue: Cue) { this.bits.push({ x: from[0], y: from[1], vx: 0, vy: 0, g: 0, life: dur, col: '', art, from, to, dur, age: 0, cue }) }
  confetti(x: number, y: number, n: number) { const c = ['#FFD25E', '#D8434B', '#8CC7F2', '#9CE0C0', '#F7A6B0', '#fff']; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, v = 26 + ((i * 37) % 40); this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 46, g: 120, life: 1.4 + (i % 5) * 0.12, col: c[i % c.length], age: 0 }) } }

  private tide = 0
  private glow = 0
  /** 다음 번개까지 남은 시간, 번쩍이는 시간 */
  private bolt = 1.6
  private flash = 0
  step(dt: number) {
    this.now += dt
    this.tide = this.s?.tide ? Math.min(1, this.tide + dt * 0.62) : Math.max(0, this.tide - dt * 1.6)
    this.glow = this.s?.mood ? Math.min(1, this.glow + dt * 2.2) : Math.max(0, this.glow - dt * 3)
    this.flash = Math.max(0, this.flash - dt)
    if (this.s?.storm || this.s?.mood === 'eve') { this.bolt -= dt; if (this.bolt <= 0) { this.flash = 0.22; this.bolt = 4.5 + ((Math.sin(this.now * 7.3) + 1) / 2) * 6; if (this.s.storm) this.after(0.35, () => { this.shake = Math.max(this.shake, 0.28); this.cue('thunder') }) } }
    const due = this.queue.filter(q => q.at <= this.now)
    if (due.length) { this.queue = this.queue.filter(q => q.at > this.now); due.forEach(q => q.run()) }
    if (this.lapseDur) { this.lapse += dt / this.lapseDur; if (this.lapse >= 1) { this.lapse = 0; this.lapseDur = 0 } }
    if (this.flip) { this.flip += dt * 2.6; if (this.flip >= 1) this.flip = 0 }
    if (this.fly) { this.fly += dt * 0.55; if (this.fly >= 1) this.fly = 0 }
    if (this.thief) {
      const was = Math.floor(this.thief * 9)
      this.thief += dt * 0.42
      if (this.thief >= 1) this.thief = 0
      // 달아나며 동전을 흘린다
      else if (Math.floor(this.thief * 9) !== was) { const [x, y] = this.thiefAt; for (let i = 0; i < 2; i++) this.bits.push({ x: x - 6, y: y - 20, vx: -14 - i * 12, vy: -46 - i * 14, g: 150, life: 0.9, col: '', art: 'coin2', age: 0 }) }
    }
    const k = this.cat
    k.left -= dt
    k.love = Math.max(0, k.love - dt)
    if (k.mode === 'walk') { k.x += k.dir * 11 * dt; if (k.x > this.W - 34) k.dir = -1; if (k.x < 74) k.dir = 1 }
    if (k.left <= 0) { const r = (Math.sin(this.now * 12.9) + 1) / 2; k.mode = k.mode === 'walk' ? (r > 0.45 ? 'sit' : 'nap') : 'walk'; k.left = k.mode === 'walk' ? 5 + r * 7 : 5 + r * 9; if (k.mode === 'walk' && r > 0.5) k.dir = -k.dir }
    this.doorOpen = Math.max(0, this.doorOpen - dt); this.shake = Math.max(0, this.shake - dt); this.smoke = Math.max(0, this.smoke - dt)
    for (const [id, a] of this.actors) {
      a.joy = Math.max(0, a.joy - dt)
      if (a.gasp) a.gasp = Math.max(0, a.gasp - dt)
      if (a.delay > 0) { a.delay -= dt; continue }
      if (a.path.length) {
        const [tx, ty] = a.path[0], d = Math.hypot(tx - a.x, ty - a.y), v = 46 * dt
        if (d <= v) { a.x = tx; a.y = ty; a.path.shift() } else { a.x += ((tx - a.x) / d) * v; a.y += ((ty - a.y) / d) * v }
        if (!a.path.length) { if (a.leaving) this.actors.delete(id); else { a.sit = true; if (a.box) { a.box = false; a.joy = 1.4 } } }
      }
    }
    for (const b of this.bits) {
      b.age += dt; b.life -= dt
      if (b.to && b.from) { const p = Math.min(1, b.age / b.dur!); b.x = b.from[0] + (b.to[0] - b.from[0]) * p; b.y = b.from[1] + (b.to[1] - b.from[1]) * p - Math.sin(p * Math.PI) * 26; if (p >= 1 && b.cue) { this.cue(b.cue); b.cue = undefined; b.life = 0 } }
      else { b.vy += b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt }
    }
    this.bits = this.bits.filter(b => b.life > 0)
  }

  draw(g: Px, t: number, still: boolean) {
    const s = this.s
    if (!s) return
    const { W, H } = this, F = this.floor
    const run = this.lapseDur > 0, order: SkyId[] = [s.season, 'sunset', 'night', 'dawn', s.season]
    const late = s.mode === 'crunch' && !run
    const now: SkyId = run ? order[Math.min(4, Math.floor(this.lapse * 5))] : s.storm || s.mood === 'eve' ? 'storm' : late ? 'night' : s.season
    const sx = this.shake > 0 ? (Math.floor(t * 30) % 2 ? 1 : -1) : 0
    g.ox += sx
    this.room(g, now, t, still, late || (run && now === 'night'))
    this.pet(g, t, still)
    if (s.mood) this.behind(g, t, still)
    const list = [...this.actors.values()].sort((a, b) => (a.sit ? this.rowY(a.row) : a.y) - (b.sit ? this.rowY(b.row) : b.y))
    for (const a of list) if (a.sit) this.sitting(g, a, t); else this.walking(g, a, t)
    if (s.visitor || s.guest) { const n = s.guest ?? NPC[s.visitor!], x = W - (W < 230 ? 46 : 34); // 좁은 화면에서는 기세 단추 밑에 얼굴이 가리지 않게 조금 안쪽에 선다
      g.img(person(n, 'stand', Math.floor(t * 4) % 3 ? 'talk2' : 'talk'), x - 13, F + 22 - PH) }
    if (this.thief) { const [x, y] = this.thiefAt, f = Math.floor(t * 11) % 2; g.img(person(NPC.thief, f ? 'walk1' : 'walk2', 'happy'), x - 13, y - PH + 1 - f); g.art(ART.bag, x - 17, y - 27 - f); g.r(x - 14, y - 30 - f, 7, 3, '#FFD25E') }
    for (const a of list) if (a.sit) this.feeling(g, a, t)
    for (const b of this.bits) if (b.art) { const m = ART[b.art]; g.art(m, b.x - m[0].length / 2, b.y - m.length / 2) } else g.r(b.x, b.y, 2, Math.floor(b.age * 8) % 2 ? 1 : 2, b.col)
    if (s.mood) this.front(g, t, still)
    // 파도: 오른쪽에서 큰 물마루가 밀려와 책상 다리까지 차오른다
    const k = still ? (s.tide ? 1 : 0) : this.tide
    if (k > 0) {
      const rise = k * (H - F) * 0.4, cx = W * (1.15 - 1.5 * k)
      for (let x = 0; x < W; x += 2) {
        const crest = 30 * (1 - k * 0.75) * Math.max(0, 1 - Math.abs(x - cx) / 34), w = still ? 0 : t
        const y = Math.round(H - rise - crest + Math.sin(x * 0.09 + w * 2.2) * 2 + Math.sin(x * 0.23 - w * 3.1) * 1.2)
        g.c.globalAlpha = 0.78; g.r(x, y, 2, H - y, '#3E57CB'); g.c.globalAlpha = 1
        g.r(x, y, 2, 1, '#FFFFFF'); g.r(x, y + 1, 2, 2, (x >> 2) % 3 ? '#BFD0FF' : '#8FA6FF')
      }
    }
    if (this.fly) { const p = this.fly; plane(g, 14 + p * (W + 20), F - 20 - p * p * (F - 10)) }
    if (s.storm && !run) { g.c.globalAlpha = this.flash > 0 && !still ? 0.02 : 0.2; g.r(0, 0, W, H, '#0E1230'); g.c.globalAlpha = 1; if (this.flash > 0.1 && !still) { g.c.globalAlpha = 0.25; g.r(0, 0, W, H, '#EAF0FF'); g.c.globalAlpha = 1 } }
    if (late) { g.c.globalAlpha = 0.28; g.r(0, 0, W, H, '#141B45'); g.c.globalAlpha = 1 }
    if (s.crisis) {
      const a = still ? 0.16 : 0.1 + 0.1 * (0.5 + 0.5 * Math.sin(t * 5))
      g.c.globalAlpha = a; g.r(0, 0, W, H, '#D8232E'); g.c.globalAlpha = 1
      g.art(ART.siren, Math.floor(W / 2) - 5, 2)
      if (Math.floor(t * 5) % 2 === 0) { g.r(W / 2 - 10, 5, 3, 1, '#FF6B5E'); g.r(W / 2 + 8, 5, 3, 1, '#FF6B5E') }
    }
    g.ox -= sx
  }

  /** 금고 앞에서 문까지 달리는 자리 */
  private get thiefAt(): [number, number] { const p = this.thief; return [40 + p * (this.W - 50), this.floor + 26 - Math.round(Math.abs(Math.sin(p * 30)) * 2)] }

  /** 사람들 뒤에 깔리는 분위기 */
  private behind(g: Px, t: number, still: boolean) {
    const { W, H } = this, k = still ? 1 : this.glow, m = this.s!.mood
    if (m === 'chance') {
      // 가운데 위에서 퍼지는 금빛
      const cx = W / 2, cy = -8, turn = still ? 0 : t * 0.22
      g.c.fillStyle = '#FFD25E'
      for (let i = 0; i < 14; i++) {
        const a = turn + (i / 14) * Math.PI * 2, b = a + 0.2
        g.c.globalAlpha = 0.2 * k; g.c.beginPath(); g.c.moveTo(cx, cy); g.c.lineTo(cx + Math.cos(a) * 260, cy + Math.sin(a) * 260); g.c.lineTo(cx + Math.cos(b) * 260, cy + Math.sin(b) * 260); g.c.fill()
      }
      g.c.globalAlpha = 1
    }
    // 동아줄: 천장에서 세 가닥이 내려와 살랑인다
    if (m === 'rope') {
      g.c.fillStyle = '#FFD25E'
      for (const i of [0, 1, 2]) {
        const x = Math.round(W * (0.3 + i * 0.2)), len = Math.round((H - 34 - i * 5) * k), sway = still ? 0 : Math.sin(t * 1.5 + i) * 2
        g.c.globalAlpha = 0.16 * k; g.c.fillStyle = '#FFE9A8'; g.c.fillRect(Math.round(g.ox + x - 9), Math.round(g.oy), 21, len + 6); g.c.globalAlpha = 1
        for (let y = 0; y < len; y += 3) { const X = Math.round(x + (sway * y) / Math.max(1, len)); g.r(X, y, 5, 3, K); g.r(X + 1, y, 3, 3, (y / 3) % 2 ? '#C08552' : '#EBC08A'); g.r(X + ((y / 3) % 2 ? 1 : 3), y + 1, 1, 1, '#6E4430') }
        const E = Math.round(x + sway); g.r(E - 1, len, 7, 4, K); g.r(E, len + 1, 5, 2, '#FFD25E'); for (const d of [0, 2, 4]) g.r(E + d, len + 4, 1, 3, '#C08552')
      }
    }
    // 비법: 가운데 위에서 빛이 내린다
    if (m === 'relic') for (let i = 0; i < 7; i++) { g.c.globalAlpha = (0.05 + 0.03 * i) * k; g.r(W / 2 - 46 + i * 6, 0, 92 - i * 12, H, '#FFF1C4'); g.c.globalAlpha = 1 }
    // 맞대결: 왼쪽은 우리, 오른쪽은 저쪽
    if (m === 'duel') { g.c.globalAlpha = 0.34 * k; for (let y = 0; y < H; y++) { const c = Math.round(W * 0.62 - (y - H / 2) * 0.35); g.r(0, y, c, 1, '#2B3FA6'); g.r(c, y, W - c, 1, '#B4232A') } g.c.globalAlpha = 1; for (let y = 0; y < H; y += 2) g.r(Math.round(W * 0.62 - (y - H / 2) * 0.35) + (Math.floor(t * 9 + y) % 2), y, 2, 2, '#FFF6D8') }
    // 모임: 천장에 줄등을 건다
    if (m === 'net') for (let i = 0; i < 9; i++) { const x = Math.round((i + 0.5) * (W / 9)), y = 3 + (i % 2) * 3, on = still || Math.floor(t * 2 + i) % 3; g.r(x - 10, y - 1, 21, 1, '#384063'); g.soft(x - 2, y, 5, 6, on ? '#FFD25E' : '#C08552'); if (on) { g.c.globalAlpha = 0.14 * k; g.r(x - 6, y - 2, 13, 13, '#FFD25E'); g.c.globalAlpha = 1 } }
    if (m === 'leak') for (const [i, x] of [Math.round(W * 0.27), Math.round(W * 0.55), Math.round(W * 0.8)].entries()) { g.soft(x - 9 - i, H - 8 - i * 9, 20 + i * 2, 5, '#8CC7F2', '#4F6BD6'); g.r(x - 4, 0, 9, 2, '#6E7796') }
  }
  /** 사람들 앞에 놓이는 분위기 */
  private front(g: Px, t: number, still: boolean) {
    const { W, H } = this, k = still ? 1 : this.glow, m = this.s!.mood, w = still ? 0.4 : t
    if (m === 'chance') {
      for (let i = 0; i < 16; i++) { const p = (w * (0.16 + (i % 5) * 0.03) + i * 0.137) % 1, x = ((i * 61) % W) + Math.sin(w * 2 + i) * 4; g.r(x, p * H, 2, Math.floor(w * 7 + i) % 3 ? 2 : 1, i % 3 ? '#FFD25E' : '#FFF6D8') }
    }
    if (m === 'blow' || m === 'leak' || m === 'flu') {
      g.c.globalAlpha = 0.2 * k; g.r(0, 0, W, H, '#2A0E2C'); g.c.globalAlpha = 1
    }
    if (m === 'leak') for (const [i, x] of [Math.round(W * 0.27), Math.round(W * 0.55), Math.round(W * 0.8)].entries()) for (let j = 0; j < 3; j++) { const p = (w * 0.9 + i * 0.31 + j * 0.34) % 1; g.r(x, 6 + p * p * (H - 14 - i * 9), 2, 4, '#8CC7F2'); g.r(x, 6 + p * p * (H - 14 - i * 9), 1, 1, '#fff') }
    if (m === 'flu') [...this.actors.values()].forEach((a, i) => { if (a.sit && i % 3 === 1) { const p = (w * 0.7 + i * 0.4) % 1; g.c.globalAlpha = 1 - p; for (let j = 0; j < 4; j++) g.r(a.x + 10 + p * 12 + j * 3, a.y - 19 + Math.sin(j * 2 + p * 5) * 4, 2, 2, '#DCE0EE'); g.c.globalAlpha = 1 } })
    // 전야: 바람에 서류가 옆으로 날린다
    if (m === 'eve') {
      g.c.globalAlpha = 0.18 * k; g.r(0, 0, W, H, '#0E1230'); g.c.globalAlpha = 1
      for (let i = 0; i < 11; i++) { const p = (w * (0.34 + (i % 4) * 0.07) + i * 0.193) % 1, x = W + 8 - p * (W + 24), y = ((i * 29) % (H - 14)) + Math.sin(w * 3 + i * 2) * 6, f = Math.floor(w * 8 + i) % 2; g.r(x, y, f ? 6 : 4, f ? 4 : 6, K); g.r(x + 1, y + 1, f ? 4 : 2, f ? 2 : 4, i % 3 ? '#fff' : '#FFE59A') }
      for (let i = 0; i < 6; i++) { const p = (w * 0.9 + i * 0.27) % 1; g.c.globalAlpha = 0.5 * (1 - p); g.r(W - p * W, 10 + ((i * 37) % (H - 20)), 18, 1, '#C4CBEE'); g.c.globalAlpha = 1 }
    }
    // 마지막 승부: 둘레가 붉게 조여 온다
    if (m === 'brink') { const b = still ? 1 : 0.6 + 0.4 * Math.sin(w * 6); for (let i = 0; i < 9; i++) { g.c.globalAlpha = 0.08 * k * b * (9 - i) / 3; const q = i * 3; g.r(q, q, W - q * 2, 3, '#D8232E'); g.r(q, H - q - 3, W - q * 2, 3, '#D8232E'); g.r(q, q, 3, H - q * 2, '#D8232E'); g.r(W - q - 3, q, 3, H - q * 2, '#D8232E') } g.c.globalAlpha = 1 }
    if (m === 'relic') for (let i = 0; i < 12; i++) { const p = (w * (0.12 + (i % 4) * 0.03) + i * 0.17) % 1, x = W / 2 + Math.sin(i * 2.4 + w) * 34; g.r(x, H - p * H, 2, Math.floor(w * 6 + i) % 2 ? 2 : 1, i % 3 ? '#FFD25E' : '#fff') }
    // 명함이 나풀나풀 떨어진다
    if (m === 'net') for (let i = 0; i < 9; i++) { const p = (w * (0.1 + (i % 4) * 0.02) + i * 0.213) % 1, x = ((i * 53) % W) + Math.sin(w * 1.8 + i * 2) * 8, f = Math.floor(w * 3 + i) % 2; g.r(x, p * H, f ? 6 : 4, f ? 4 : 5, K); g.r(x + 1, p * H + 1, f ? 4 : 2, f ? 2 : 3, '#fff'); g.r(x + 1, p * H + 1, f ? 4 : 2, 1, '#2C9C95') }
    if (m === 'hr') for (let i = 0; i < 12; i++) { const p = (w * (0.09 + (i % 4) * 0.02) + i * 0.171) % 1, x = ((i * 47) % (W + 20)) - 10 + Math.sin(w * 1.6 + i * 2) * 7, f = Math.floor(w * 4 + i) % 2; g.r(x, p * H, 3, 2, i % 2 ? '#E0772F' : '#C8452E'); g.r(x + (f ? 3 : -1), p * H + 1, 1, 1, '#8A3B1E') }
  }

  room(g: Px, now: SkyId, t: number, still: boolean, dark: boolean) {
    const s = this.s!, { W, H } = this, F = this.floor
    const wall = [['#9AA3BF', '#868FAD'], ['#D3DBEA', '#BFC9DD'], ['#F7E9CB', '#EBD8AE']][s.tier]
    g.r(0, 0, W, F, wall[0])
    if (s.tier === 0) for (let y = 3; y < F - 6; y += 6) for (let x = (y % 12 === 3 ? 0 : 6) - 6; x < W; x += 12) g.r(x, y, 11, 1, wall[1])
    else if (s.tier === 1) { g.r(0, F - 16, W, 16, wall[1]); g.r(0, F - 17, W, 1, '#A7B3CC') }
    else { g.r(0, F - 14, W, 14, '#E3C893'); for (let x = 4; x < W; x += 14) g.r(x, F - 12, 11, 9, '#EAD3A3'); g.r(0, F - 15, W, 1, '#C9A766') }
    g.r(0, F - 3, W, 3, s.tier === 0 ? '#6E7796' : s.tier === 1 ? '#8D98B5' : '#B8935A'); g.r(0, F - 1, W, 1, K)
    // 바닥
    const fl = [['#7D86A6', '#737C9C'], ['#C79A66', '#BC8F5B'], ['#D9A766', '#CE9B59']][s.tier]
    g.r(0, F, W, H - F, fl[0])
    for (let y = F + 5, k = 0; y < H; y += 9, k++) { g.r(0, y, W, 1, fl[1]); for (let x = k % 2 ? 14 : 34; x < W; x += 44) g.r(x, y - 8, 1, 8, fl[1]) }
    // 창
    // 좁은 화면에서는 칠판과 달력이 겹치지 않도록 창을 오른쪽으로 민다
    const tight = W < 230, wide = s.tier === 2 ? (tight ? 84 : 100) : s.tier === 1 ? 82 : 44, cx = tight && s.tier > 0 ? Math.max(Math.floor(W / 2), 71 + wide / 2) : Math.floor(W / 2)
    if (s.tier === 0) { pane(g, cx - 22, 9, 44, Math.min(18, F - 13), now, t, still, this.flash > 0 && !still) }
    else if (s.tier === 1) { const ht = Math.min(25, F - 13); pane(g, cx - 41, 9, 36, ht, now, t, still, this.flash > 0 && !still); pane(g, cx + 5, 9, 36, ht, now, t, still, this.flash > 0 && !still) }
    else { const wd = wide; pane(g, cx - wd / 2, 7, wd, Math.min(32, F - 12), now, t, still, this.flash > 0 && !still); if (!dark && now !== 'storm') { g.c.globalAlpha = 0.16; for (let i = 0; i < 26; i++) g.r(cx - 46 + i * 0.7, F + i, 34, 1, '#FFF6DA'); for (let i = 0; i < 26; i++) g.r(cx + 8 + i * 0.7, F + i, 34, 1, '#FFF6DA'); g.c.globalAlpha = 1 } }
    // 벽
    const side = s.tier === 2 ? (tight ? 45 : 54) : s.tier === 1 ? 46 : 28, low = F < 40
    if (!low || !tight || s.tier === 0) calendar(g, tight && s.tier > 0 ? 51 : cx - side - 21, low ? 8 : 13, s.month, this.flip)
    const poster = s.ad && tight && s.tier > 0
    if (poster) { const x = cx + wide / 2 + 3; g.box(x, 8, 15, 15, '#FFD25E'); g.r(x + 1, 9, 13, 1, '#FFF1C4'); g.art(ART.horn, x + 2, 10) }
    else if (!tight || s.tier === 0 || F > 60) clock(g, Math.min(W - 16, cx + side + (tight && s.tier > 0 ? 1 : 7)), low ? 9 : 14, 10.17 + (this.lapseDur ? this.lapse * 6 : 0))
    if (!low && (s.notes.length || s.tier > 0)) board(g, 22, F - 38, tight ? (s.tier === 0 ? 25 : 27) : 37, s.notes, t)
    if (s.ad && !poster) { const x = W - 52; g.box(x, F - 32, 21, 17, '#FFD25E'); g.art(ART.horn, x + 5, F - 29) }
    else if (s.tier > 0 && W > 200) { const y = Math.max(5, F - 37); g.box(W - 58, y, 31, 21, '#1F2A64'); g.r(W - 57, y + 1, 29, 1, '#3C4CA8'); plane(g, W - 49, y + 7) }
    if (s.tier === 2 && W > 270) shelf(g, cx + wide / 2 + 5, 24, ['trophy', 'star'])
    rack(g, 3, F + 3, s.product, s.released, t, this.smoke > 0)
    if (this.smoke > 0) for (let i = 0; i < 6; i++) { const p = (t * 0.9 + i * 0.17) % 1; g.soft(6 + Math.sin(i * 2 + t * 2) * 5, F - 34 - p * 26, 6 + Math.round(p * 5), 6 + Math.round(p * 4), i % 2 ? '#7B84A6' : '#565E7D', '#384063') }
    door(g, W - 22, F + 3, this.doorOpen > 0 ? 1 : 0)
    if (s.tier > 0) plant(g, W - 37, F + 5, s.tier === 2)
    if (s.tier === 2 && W > 230 && F > 60) cooler(g, cx + wide / 2 + 8, F + 4)
    safe(g, 24, F + 7, s.months > 1.2); coins(g, 45, F + 7, s.months, t)
    if (s.tier === 0) { g.art(ART.box, W - 37, F - 4); g.art(ART.box, W - 34, F - 12) }
    if (dark) { g.c.globalAlpha = 0.25; g.r(0, 0, W, F, '#141B45'); g.c.globalAlpha = 1 }
  }

  /** 고양이가 있는 자리 (화면에서 누를 곳) */
  get catAt(): [number, number] { return [Math.round(this.cat.x) - 7, this.floor - 1] }
  petCat() { this.cat.love = 1.6; this.cat.mode = 'sit'; this.cat.left = 4 }
  private pet(g: Px, t: number, still: boolean) {
    const k = this.cat, [x, y] = this.catAt, m = still ? CAT.sit : k.mode === 'walk' ? (Math.floor(t * 5) % 2 ? CAT.walk1 : CAT.walk2) : CAT[k.mode], foot = y + 9
    g.r(x + 1, foot, m[0].length - 2, 1, 'rgba(27,30,51,.22)')
    const q = k.dir < 0 && k.mode === 'walk' ? m.map(r => [...r].reverse().join('')) : [...m]
    g.art(q, x, foot - m.length)
    if (k.mode === 'nap' && !still) g.art(ART.zzz, x + 13, foot - 13 - (Math.floor(t * 2) % 3))
    if (k.love > 0) g.art(ART.heart, x + 2, foot - m.length - 10 - Math.round((1.6 - k.love) * 5))
  }

  private pose(a: Actor, t: number): { pose: Pose; expr: Expr } {
    const s = this.s!, k = a.seed, beat = Math.floor(t * 6 + k) % 2, slow = Math.floor(t * 3 + k) % 2, blink = (t + (k % 50) / 10) % 4.3 < 0.14
    if (a.gasp) return { pose: 'stand', expr: 'shock' }
    if (a.joy > 0) return { pose: 'cheer', expr: 'happy' }
    if (s.mode === 'rest') return { pose: 'stand', expr: (k + Math.floor(t / 5)) % 3 ? 'sleep' : 'happy' }
    if ((s.mood === 'chance' || s.mood === 'rope' || s.mood === 'relic') && (Math.floor(t * 1.3) + k) % 3 === 0) return { pose: 'wave', expr: 'happy' }
    const base: Expr = s.crisis || s.mood === 'eve' || s.mood === 'brink' || s.mood === 'blow' || s.mood === 'leak' || s.mood === 'flu' ? 'worry' : a.c.mood === 'tired' ? 'tired' : a.c.mood === 'worry' ? 'worry' : a.c.mood === 'happy' && (Math.floor(t / 4) + k) % 3 === 0 ? 'happy' : blink ? 'blink' : s.mode === 'crunch' ? 'focus' : 'ok'
    const r = a.c.role, talk: Expr = Math.floor(t * 5 + k) % 3 ? 'talk' : 'talk2'
    if (r === 'sell') return { pose: 'call', expr: base === 'ok' || base === 'blink' ? talk : base }
    if (r === 'care') return { pose: slow && (Math.floor(t / 2) + k) % 3 === 0 ? 'wave' : 'type', expr: base === 'ok' ? talk : base }
    if (r === 'deliver' || r === 'finance') return { pose: slow ? 'write' : 'write2', expr: base }
    return { pose: beat ? 'type' : 'type2', expr: base }
  }
  private sitting(g: Px, a: Actor, t: number) {
    const Y = this.rowY(a.row), x = a.x, boss = a.c.id === 'founder'
    if (!a.c.away) {
      const { pose, expr } = this.pose(a, t), hop = pose === 'cheer' ? -Math.abs(Math.round(Math.sin(t * 11 + a.seed) * 3)) : Math.floor(t * 1.6 + a.seed) % 4 === 0 ? 1 : 0
      g.img(person(a.c.look, pose, expr, { sit: true }), x - 13, Y - 27 + hop)
    }
    desk(g, x, Y, boss)
    const r = a.c.role, on = !a.c.away && this.s!.mode !== 'rest'
    if (r === 'build' || r === 'care' || r === 'secure') laptop(g, x, Y + 1, on, Math.floor(t * 4 + a.seed) % 3 === 0)
    else if (r === 'finance') g.art(ART.calc, x - 13, Y - 8)
    else if (r === 'deliver') g.art(ART.docs, x - 15, Y - 9)
    else { g.r(x - 13, Y - 3, 7, 4, K); g.r(x - 12, Y - 2, 5, 2, '#D8434B') }
    // 팀장의 책상에는 금빛 명패가 놓인다
    if (a.c.lead) { g.box(x - 6, Y + 5, 12, 5, '#FFD25E'); g.r(x - 4, Y + 7, 8, 1, '#A5661B') }
    if ((a.seed + (boss ? 1 : 0)) % 2) mug(g, x + 9, Y + 1, t + a.seed, on)
    if (a.c.away) { g.soft(x - 8, Y - 9, 16, 10, '#fff'); g.art(ART.zzz, x - 4, Y - 7) }
  }
  private walking(g: Px, a: Actor, t: number) {
    const f = Math.floor(t * 8) % 2, to = a.path[0], left = to ? to[0] < a.x : false
    if (a.delay > 0 && !a.leaving) return
    g.img(person(a.c.look, a.leaving || a.box ? (f ? 'carry1' : 'carry2') : f ? 'walk1' : 'walk2', a.leaving ? 'sad' : 'happy', { flip: left }), a.x - PW / 2, a.y - PH + 1)
  }
  private feeling(g: Px, a: Actor, t: number) {
    const s = this.s!, Y = this.rowY(a.row) - 21 - (a.c.look.hat ? 4 : 0)
    if (a.c.away || a.joy > 0) return
    // 스카우트 전화가 울린다
    if (a.c.call) { const f = Math.floor(t * 8) % 2; g.soft(a.x - 7, Y - 9, 14, 15, '#fff'); g.art(ART.phone, a.x - 4 + f, Y - 7); g.r(a.x - 10 - f, Y - 5, 2, 1, '#D8434B'); g.r(a.x + 8 + f, Y - 5, 2, 1, '#D8434B'); return }
    const span = 7 + (a.seed % 5), p = (t + a.seed) % span, pop = p < 1.8 ? Math.min(1, p * 8, (1.8 - p) * 8) : 0
    if (a.c.warn) { emote(g, a.x, Y, 'warn', 1); return }
    if (s.mode === 'rest') { if (Math.floor(t + a.seed) % 3) g.art(ART.zzz, a.x + 6, Y - 6 - (Math.floor(t * 2) % 3)); return }
    if (a.c.mood === 'tired') { if (Math.floor(t * 2 + a.seed) % 3) g.art(ART.sweat, a.x + 9, Y + 4 + (Math.floor(t * 4) % 3)); if (pop > 0) emote(g, a.x, Y, 'zzz', pop); return }
    if (a.c.mood === 'happy' && a.seed % 2) { if (pop > 0) emote(g, a.x, Y, 'music', pop); return }
    if (pop > 0) emote(g, a.x, Y, a.c.role === 'build' && s.focus === 'quality' ? 'check' : a.c.role === 'build' && a.seed % 3 === 0 ? 'bulb' : ICON[a.c.role], pop)
  }
}

