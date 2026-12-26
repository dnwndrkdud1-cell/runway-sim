import { resolveCandidate, u } from '../../engine'
import { ART, type ArtId } from './art'
import { K, Px, sprite } from './px'

/** 종이 머리 사람들.
 *  이력서 한 장이 그대로 얼굴이다. 종이 무늬는 일하는 방식, 머리의 작은 표시는 근거의 종류, 옷과 소품은 직무를 뜻한다.
 *  성별, 나이, 피부색, 머리 모양을 떠올릴 단서는 넣지 않는다. */
export type Cut = 'tee' | 'hood' | 'suit' | 'coat' | 'vest' | 'turtle' | 'shirt' | 'apron' | 'cardi'
export type Hat = 'helmet' | 'beanie' | 'beret' | 'cap' | 'visor' | 'headset' | 'phones' | 'goggles' | 'sprout' | 'pencil' | 'party' | 'crown'
export type Expr = 'ok' | 'blink' | 'happy' | 'talk' | 'talk2' | 'tired' | 'worry' | 'shock' | 'sleep' | 'focus' | 'sad'
export type Pose = 'stand' | 'type' | 'type2' | 'call' | 'cheer' | 'hold' | 'wave' | 'wave2' | 'write' | 'write2' | 'walk1' | 'walk2' | 'carry1' | 'carry2' | 'bow'
export type HeadKind = 'paper' | 'news' | 'bank' | 'stamp' | 'bag' | 'cloud' | 'clip' | 'horn' | 'chart' | 'badge' | 'card' | 'mask' | 'tofu' | 'stone' | 'gold' | 'clock'
export interface Look { id: string; head: HeadKind; paper: string; shade: string; ink: string; pat: 'plain' | 'grid' | 'note' | 'line' | 'blue'; mark: 'none' | 'tick' | 'seal' | 'coin' | 'band' | 'clip'; left: boolean; top: string; top2: string; cut: Cut; hat?: Hat; specs?: boolean; prop: ArtId; pants: string }

type Job = [cut: Cut, top: string, top2: string, prop: ArtId, hat?: Hat, specs?: boolean]
/** 36가지 직무의 옷차림 */
const JOB: Record<string, Job> = {
  A01: ['hood', '#4F6BD6', '#2B3A8C', 'laptop', 'phones'], A02: ['tee', '#3E9B5F', '#9CE0C0', 'plug', undefined, true], A03: ['tee', '#F08A3C', '#FFD25E', 'brush'], A04: ['hood', '#8CC7F2', '#4F6BD6', 'phone', 'cap'],
  A05: ['shirt', '#2C9C95', '#9CE0C0', 'db'], A06: ['coat', '#80508F', '#F7A6B0', 'flask', 'goggles'], A07: ['cardi', '#A9A24E', '#FFF1CF', 'book', undefined, true], A08: ['hood', '#7B84A6', '#FFD25E', 'gear'],
  A09: ['tee', '#9C2733', '#F0BE8A', 'chip', 'phones'], A10: ['vest', '#8CC7F2', '#2B3A8C', 'siren', 'beanie'], A11: ['turtle', '#2E3558', '#8CC7F2', 'shield', 'cap'], A12: ['cardi', '#C08552', '#FFF1CF', 'key'],
  A13: ['shirt', '#9CE0C0', '#3E9B5F', 'check', 'visor'], A14: ['cardi', '#F08A3C', '#FFF1CF', 'note'], A15: ['turtle', '#3A3F52', '#D8434B', 'pencil', 'beret'], A16: ['suit', '#2B3A8C', '#D8434B', 'bag'],
  A17: ['suit', '#6A7290', '#3E9B5F', 'docs', undefined, true], A18: ['apron', '#FFD25E', '#F08A3C', 'heart', 'headset'], A19: ['vest', '#F08A3C', '#FFD25E', 'wrench', 'helmet'], A20: ['shirt', '#FFF1CF', '#3E9B5F', 'calc', 'visor'],
  A21: ['suit', '#9C2733', '#FFD25E', 'flag'], A22: ['tee', '#D8434B', '#FFFFFF', 'horn', 'headset'], A23: ['tee', '#2C9C95', '#FFD25E', 'puzzle', 'beanie'], A24: ['hood', '#9CE0C0', '#3E9B5F', 'diary', 'sprout'],
  A25: ['hood', '#80508F', '#9CE0C0', 'pad', 'phones'], A26: ['vest', '#2C9C95', '#FFD25E', 'sensor', 'cap'], A27: ['turtle', '#4F6BD6', '#FFD25E', 'graph', undefined, true], A28: ['tee', '#FFD25E', '#D8434B', 'camera', 'beret'],
  A29: ['cardi', '#8CC7F2', '#FFFFFF', 'bubble', 'headset'], A30: ['suit', '#256B45', '#FFD25E', 'gem', undefined, true], A31: ['suit', '#1F2A64', '#F0BE8A', 'scale'], A32: ['shirt', '#F7A6B0', '#80508F', 'name'],
  A33: ['apron', '#C08552', '#2E3558', 'box', 'cap'], A34: ['vest', '#D8434B', '#FFD25E', 'driver', 'helmet'], A35: ['coat', '#9CE0C0', '#3E9B5F', 'kit'], A36: ['cardi', '#A9A24E', '#D8434B', 'globe', 'beret', true],
}
const TUT: Record<string, string> = { 'T-A': 'A01', 'T-B': 'A06', 'T-C': 'A16', 'T-D': 'A11', 'T-E': 'A15', 'T-F': 'A19', 'T-G': 'A23', 'T-H': 'A20', 'T-I': 'A13', 'T-J': 'A24' }
/** 종이 무늬 = 일하는 방식 */
const STYLE: Record<string, Pick<Look, 'paper' | 'shade' | 'ink' | 'pat'>> = {
  S0: { paper: '#FFFFFF', shade: '#DCE0EE', ink: '#DCE0EE', pat: 'plain' }, S1: { paper: '#FAFCFF', shade: '#CFDAEC', ink: '#CADAF0', pat: 'grid' },
  S2: { paper: '#F6E3BD', shade: '#DCBF8C', ink: '#E5CC9C', pat: 'note' }, S3: { paper: '#FFFDF2', shade: '#E3DCC2', ink: '#BFD0F2', pat: 'line' }, S4: { paper: '#CFE2FA', shade: '#A6C2E8', ink: '#EAF3FF', pat: 'blue' },
}
const MARK = { P0: 'tick', P1: 'seal', P2: 'coin', P3: 'band', P4: 'clip' } as const
export const STYLE_PAPER: Record<string, string> = { S0: '흰 종이', S1: '모눈종이', S2: '누런 현장 노트', S3: '줄 공책', S4: '파란 도면' }
export const PROOF_MARK: Record<string, string> = { P0: '초록 표시', P1: '붉은 도장', P2: '동전', P3: '반창고', P4: '클립' }

const looks = new Map<string, Look>()
const BOSS: Look = { id: 'founder', head: 'paper', ...STYLE.S0, mark: 'none', left: true, top: '#1F2A64', top2: '#D8434B', cut: 'suit', prop: 'stamp', pants: '#2E3558' }
/** 대표의 차림은 가장 크게 나눈 강점을 따른다. 계산에는 쓰이지 않는다. */
export type FounderKind = 'maker' | 'seller' | 'field' | 'cfo'
const KIND: Record<FounderKind, Partial<Look>> = {
  maker: { cut: 'hood', top: '#2B3A8C', top2: '#8CC7F2', hat: 'phones', prop: 'laptop' }, seller: { prop: 'phone' },
  field: { cut: 'vest', top: '#F08A3C', top2: '#FFD25E', hat: 'helmet', prop: 'check' }, cfo: { cut: 'shirt', top: '#E4EDE2', top2: '#3E9B5F', hat: 'visor', prop: 'calc' },
}
const bosses = new Map<FounderKind, Look>()
export function founderLook(k: FounderKind): Look {
  let v = bosses.get(k)
  if (!v) { v = { ...BOSS, ...KIND[k], id: `founder-${k}` }; bosses.set(k, v) }
  return v
}
const AXIS: Record<string, FounderKind> = { ENG: 'maker', AI: 'maker', OPS: 'maker', SEC: 'maker', QA: 'maker', LEARN: 'maker', UX: 'seller', SALES: 'seller', DOMAIN: 'field', PM: 'field', DOC: 'cfo', FIN: 'cfo' }
export function founderKind(points: Partial<Record<string, number>>): FounderKind {
  let k = 'SALES', best = 0
  for (const [a, v] of Object.entries(points)) if ((v ?? 0) > best) { best = v!; k = a }
  return AXIS[k] ?? 'seller'
}
let now: Look = founderLook('seller')
export const founder = () => now
export const setFounder = (k: FounderKind) => { now = founderLook(k) }

export function lookOf(id: string): Look {
  if (id === 'founder') return now
  const base = id.split('@')[0]
  const hit = looks.get(base)
  if (hit) return hit
  const c = resolveCandidate(id.includes('@') ? id : `${id}@1`)
  if (!c) return now
  const [cut, top, top2, prop, hat, specs] = JOB[TUT[c.archetypeId] ?? c.archetypeId] ?? JOB.A01
  const L: Look = { id: base, head: 'paper', ...STYLE[c.style], mark: MARK[c.proof as keyof typeof MARK], left: u('look', base, 'fold') < 0.5, top, top2, cut, hat, specs: specs || u('look', base, 'specs') < 0.12, prop, pants: ['#2E3558', '#565E7D', '#6E4430'][Math.floor(u('look', base, 'pants') * 3)] }
  looks.set(base, L)
  return L
}
/** 직무를 대표하는 얼굴 (도감) */
export function jobLook(archetype: string): Look {
  const [cut, top, top2, prop, hat, specs] = JOB[TUT[archetype] ?? archetype] ?? JOB.A01
  return { id: `job-${archetype}`, head: 'paper', ...STYLE.S0, mark: 'none', left: false, top, top2, cut, hat, specs, prop, pants: '#2E3558' }
}
const npc = (id: string, head: HeadKind, cut: Cut, top: string, top2: string, prop: ArtId, pants = '#2E3558'): Look => ({ id, head, ...STYLE.S0, mark: 'none', left: false, cut, top, top2, prop, pants })
/** 회사 밖 사람들. 하는 일이 머리다. */
export const NPC = {
  news: npc('npc-news', 'news', 'suit', '#565E7D', '#FFD25E', 'news'), bank: npc('npc-bank', 'bank', 'suit', '#256B45', '#FFD25E', 'coin'), gov: npc('npc-gov', 'stamp', 'suit', '#6A7290', '#8CC7F2', 'docs'),
  vc: npc('npc-vc', 'chart', 'suit', '#2E3558', '#F08A3C', 'gem'), client: npc('npc-client', 'clip', 'cardi', '#4F6BD6', '#FFF1CF', 'mail'), cloud: npc('npc-cloud', 'cloud', 'tee', '#8CC7F2', '#FFFFFF', 'bolt'),
  rival: npc('npc-rival', 'horn', 'hood', '#D8434B', '#FFD25E', 'horn'), buyer: npc('npc-buyer', 'bag', 'suit', '#1B1E33', '#FFD25E', 'trophy'), inspect: npc('npc-inspect', 'badge', 'coat', '#3E9B5F', '#FFFFFF', 'check'),
  // 모임에서 만난 사람은 명함 얼굴이다. 가짜였다면 복면이 드러난다.
  card: npc('npc-card', 'card', 'suit', '#2C9C95', '#FFD25E', 'card'), thief: npc('npc-thief', 'mask', 'hood', '#3A3F52', '#D8434B', 'bag'),
} as const
export type NpcId = keyof typeof NPC
/** 맞수 다섯 회사의 대표. 두부, 돌다리의 돌, 우리를 베낀 종이, 금빛 명함, 새벽 네 시의 시계 */
export const RIVAL_LOOK: Record<string, Look> = {
  R1: npc('rv-1', 'tofu', 'hood', '#D8434B', '#FFD25E', 'bolt'), R2: npc('rv-2', 'stone', 'cardi', '#6E4430', '#C08552', 'box', '#565E7D'), R3: { ...npc('rv-3', 'paper', 'suit', '#3E4F9E', '#D8434B', 'docs'), ...STYLE.S4 },
  R4: npc('rv-4', 'gold', 'suit', '#80508F', '#FFD25E', 'card'), R5: npc('rv-5', 'clock', 'turtle', '#232A56', '#FFD25E', 'coffee'),
}

/* ───────── 머리 (15×13) ───────── */
const HEADS: Record<Exclude<HeadKind, 'paper'>, string[]> = {
  card: [], mask: [],
  tofu: ['.kkkkkkkkkkkkk.', 'khhhhhhhhhhhhhk', 'khhwwwwwwwwwhsk', 'khwwwwwwwwwwwsk', 'khwwwwwwwwwwwsk', 'khwwwwwwwwwwwsk', 'khwwwwwwwwwwwsk', 'khwwwwwwwwwwwsk', 'khwwwwwwwwwwwsk', 'khwwwwwwwwwwwsk', 'khwwwwwwwwwwwsk', 'kssssssssssssak', '.kkkkkkkkkkkkk.'],
  stone: ['....kkkkkkk....', '..kkwllllllkk..', '.kwllllllllllk.', 'kwlllllllllllgk', 'kwlllllllllllgk', 'kllllllllllllgk', 'kllllllllllllgk', 'kllllllllllllgk', 'klllllllllllggk', 'klllllllllllggk', '.kllllllllgggk.', '..kkgggggggkk..', '....kkkkkkk....'],
  gold: ['...............', '.kkkkkkkkkkkkk.', 'kyyyyyyyyyyyyyk', 'khhhhhhhhhhhhhk', 'kyhyyyyyyyyyyok', 'khyyyyyyyyyyyok', 'kyyyyyyyyyyyyok', 'kyyyyyyyyyyyyok', 'kyyyyyyyyyyyyok', 'kyyyyyyyyyyyyok', 'kyyyyyyyyyyyyok', 'kyoooooyyyrryok', '.kkkkkkkkkkkkk.'],
  clock: ['....kkkkkkk....', '..kkvvvvvvvkk..', '.kvvllllkllvvk.', '.kvlllllklllvk.', 'kvllllllkllllvk', 'kvlllllllllllvk', 'kvlllllllllllvk', 'kvlllllllllllvk', 'kvlllllllllllvk', '.kvlllllllllvk.', '.kvvlllllllvvk.', '..kkvvvvvvvkk..', '....kkkkkkk....'],
  news: ['.kkkkkkkkkkkkk.', 'kwwwwwwwwwwwwwk', 'kwkkkkkkkkkkkwk', 'kwwwwwwwwwwwwlk', 'kwggwwwwwwggwlk', 'kwwwwwwwwwwwwlk', 'kwwwwwwwwwwwwlk', 'kwwwwwwwwwwwwlk', 'kwwwwwwwwwwwwlk', 'kwggwwwwwwggwlk', 'kwwwwwwwwwwwwlk', 'kllllllllllllgk', '.kkkkkkkkkkkkk.'],
  bank: ['.kkkkkkkkkkkkk.', 'kfeeeeeeeeeeeek', 'kfeeeyyyyyeeeek', 'kfeeeeeyeeeeeek', 'kfeeeeeeeeeeeek', 'kfeeeeeeeeeeeek', 'kfeeeeeeeeeeeek', 'kfeeeeeeeeeeeek', 'kfeeeeeeeeeeeek', 'kfeeeeeeeeeeeek', 'kfeeeeeeeeeeeek', 'kffffffffffffek', '.kkkkkkkkkkkkk.'],
  stamp: ['.....kkkkk.....', '....krrrrpk....', '....krrrrrk....', '..kkkrrrrrkkk..', '.krrrrrrrrrrpk.', '.krrrrrrrrrrrk.', '.krrrrrrrrrrrk.', '.krrrrrrrrrrrk.', '.krrrrrrrrrrrk.', '.krrrrrrrrrrrk.', '.kqqqqqqqqqqqk.', 'kwwwwwwwwwwwwwk', 'kkkkkkkkkkkkkkk'],
  bag: ['.....kkkkk.....', '....kk...kk....', '.kkkkkkkkkkkkk.', 'kuuuuuuuuuuuaak', 'kuuuuuuuuuuuuak', 'kuuuuuuuuuuuuuk', 'kuuuuuuuuuuuuuk', 'kuuuuuuuuuuuuuk', 'kuuuuuuuuuuuuuk', 'kuuuuuuuuuuuuuk', 'kuuuuuuuuuuuuuk', 'kuuuuuuuuuuuuuk', '.kkkkkkkkkkkkk.'],
  cloud: ['.....kkkkk.....', '...kkwwwwwkk...', '..kwwwwwwwwwkk.', '.kwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwlk', 'kwwwwwwwwwwwwlk', 'kwwwwwwwwwwwlk.', '.kllllllllllk..', '..kkkkkkkkkk...'],
  clip: ['.....kkkkk.....', '.kkkkkgggkkkkk.', 'kakwwkkkkkwwkak', 'kakwwwwwwwwwkak', 'kakwwwwwwwwwkak', 'kakwwwwwwwwwkak', 'kakwwwwwwwwwkak', 'kakwwwwwwwwwkak', 'kakwwwwwwwwwkak', 'kakwwwwwwwwwkak', 'kakwwwwwwwwwkak', 'kakkkkkkkkkkkak', '.kkkkkkkkkkkkk.'],
  horn: ['............kk.', '..........kkok.', '.......kkkoook.', '....kkkoooooyk.', '.kkkoooooooooyk', 'kwkooooooooooyk', 'kwkooooooooooyk', 'kwkooooooooooyk', '.kkkoooooooooyk', '....kkkooooooyk', '.......kkkooyk.', '..........kkok.', '............kk.'],
  chart: ['.kkkkkkkkkkkkk.', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwrwk', 'kwwwwwwwwwwrrrk', 'kwwwwwwwwwwwrwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwbwbwwwwwbwbwk', 'kwbwbwbwbwbwbwk', '.kkkkkkkkkkkkk.'],
  badge: ['.....kkkkk.....', '...kkyyyyykk...', '..kyyyyyyyyyk..', '.kyyhhhhhhhyyk.', '.kyhhhhhhhhhyk.', 'kyhhhhhhhhhhhyk', 'kyhhhhhhhhhhhyk', 'kyhhhhhhhhhhhyk', '.kyhhhhhhhhhyk.', '.kyyhhhhhhhyyk.', '..kyyyyyyyyyk..', '...kkoooookk...', '.....kkkkk.....'],
}
const DARK: HeadKind[] = ['bank', 'stamp', 'bag', 'mask']
HEADS.card = ['...............', '.kkkkkkkkkkkkk.', 'ktttttttttttttk', 'ktttttttttttttk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwwwwwwwwwwwwwk', 'kwgggggwwwwoolk', '.kkkkkkkkkkkkk.']
HEADS.mask = HEADS.card.map((r, i) => (i === 5 || i === 8 ? 'kxxxxxwwwxxxxxk' : i === 6 || i === 7 ? 'kxxxxxxxxxxxxxk' : r))

function paperHead(g: Px, L: Look, x: number, y: number) {
  const f = L.left ? (dx: number, w = 1) => x + 14 - dx - w + 1 : (dx: number) => x + dx
  const r = (dx: number, dy: number, w: number, h: number, c: string) => g.r(f(dx, w), y + dy, w, h, c)
  r(1, 0, 10, 1, K); r(0, 1, 1, 11, K); r(14, 5, 1, 7, K); r(1, 12, 13, 1, K)
  r(1, 1, 10, 11, L.paper); r(11, 5, 3, 7, L.paper)
  if (L.pat === 'grid') for (let i = 3; i < 13; i += 3) { r(i, i > 10 ? 5 : 1, 1, i > 10 ? 7 : 11, L.ink); if (i < 12) r(1, i, i < 5 ? 10 : 13, 1, L.ink) }
  if (L.pat === 'line') { for (const j of [2, 4, 10]) r(1, j, j < 5 ? 10 : 13, 1, L.ink); r(2, 1, 1, 11, '#F3B9BC') }
  if (L.pat === 'blue') { r(1, 2, 10, 1, L.ink); r(1, 10, 13, 1, L.ink); r(2, 1, 1, 11, L.ink); r(12, 5, 1, 7, L.ink) }
  if (L.pat === 'note') { r(2, 2, 5, 1, L.shade); r(9, 10, 3, 1, L.shade); r(3, 11, 1, 1, L.shade) }
  if (L.pat === 'plain') { r(2, 2, 6, 1, L.ink) }
  r(13, 5, 1, 7, L.shade); r(1, 11, 13, 1, L.shade)
  // 접힌 귀
  r(10, 1, 1, 4, K); r(10, 4, 5, 1, K); r(11, 1, 1, 1, K); r(12, 2, 1, 1, K); r(13, 3, 1, 1, K)
  r(11, 2, 1, 2, L.shade); r(12, 3, 1, 1, L.shade)
  if (L.mark === 'seal') { r(11, 9, 2, 2, '#D8434B') }
  if (L.mark === 'coin') { r(11, 9, 2, 2, '#F2B33C'); r(11, 9, 1, 1, '#FFE9A8') }
  if (L.mark === 'tick') { r(10, 10, 1, 1, '#3E9B5F'); r(11, 9, 1, 1, '#3E9B5F'); r(12, 8, 1, 1, '#3E9B5F') }
  if (L.mark === 'band') { r(2, 1, 5, 2, '#EBC08A'); r(4, 1, 1, 2, '#C08552'); r(2, 3, 1, 1, '#D9A466') }
  if (L.mark === 'clip') { r(3, -2, 3, 1, '#7B84A6'); r(3, -1, 1, 4, '#7B84A6'); r(5, -1, 1, 3, '#7B84A6') }
}

function face(g: Px, L: Look, x: number, y: number, e: Expr) {
  const ink = DARK.includes(L.head) ? '#FFF1CF' : K, cy = L.head === 'stamp' ? 1 : 0
  const l = x + 4, r = x + 10, Y = y + 6 + cy
  const two = (dx: number, dy: number, w: number, h: number) => { g.r(l + dx, Y + dy, w, h, ink); g.r(r + dx, Y + dy, w, h, ink) }
  if (e === 'happy') { two(0, 0, 1, 1); two(-1, 1, 1, 1); two(1, 1, 1, 1) }
  else if (e === 'blink' || e === 'sleep') two(-1, 1, 3, 1)
  else if (e === 'tired') { two(-1, 1, 3, 1); two(-1, 0, 1, 1); if (!DARK.includes(L.head)) { g.r(l - 1, Y + 2, 3, 1, L.shade); g.r(r - 1, Y + 2, 3, 1, L.shade) } }
  else if (e === 'shock') { two(-1, -1, 3, 3); g.p(l, Y, DARK.includes(L.head) ? K : '#fff'); g.p(r, Y, DARK.includes(L.head) ? K : '#fff') }
  else if (e === 'focus') { two(0, 0, 1, 2); g.r(l - 1, Y - 2, 2, 1, ink); g.p(l + 1, Y - 1, ink); g.r(r, Y - 2, 2, 1, ink); g.p(r - 1, Y - 1, ink) }
  else if (e === 'worry' || e === 'sad') { two(0, 0, 1, 2); g.p(l - 1, Y - 1, ink); g.p(l, Y - 2, ink); g.p(r + 1, Y - 1, ink); g.p(r, Y - 2, ink) }
  else two(0, 0, 1, 2)
  const mx = x + 7, my = Y + 3, lip = L.head === 'mask' ? K : ink
  if (e === 'happy') { g.r(mx - 1, my, 3, 1, lip); g.r(mx - 1, my + 1, 3, 1, '#D8434B') }
  else if (e === 'talk') g.r(mx - 1, my, 3, 2, DARK.includes(L.head) ? '#5A1C22' : '#8A2B34')
  else if (e === 'talk2') g.r(mx - 1, my + 1, 3, 1, lip)
  else if (e === 'shock') { g.r(mx - 1, my, 2, 2, lip) }
  else if (e === 'tired' || e === 'worry' || e === 'sad') { g.p(mx - 1, my + 1, lip); g.p(mx, my, lip); g.p(mx + 1, my + 1, lip) }
  else if (e === 'focus' || e === 'sleep') g.r(mx - 1, my, 2, 1, lip)
  else { g.p(mx - 1, my, lip); g.p(mx + 1, my, lip); g.p(mx, my + 1, lip) }
  if ((e === 'happy' || e === 'ok') && L.head === 'paper') { g.r(x + 2, Y + 2, 1, 1, '#F7A6B0'); g.r(x + 12, Y + 2, 1, 1, '#F7A6B0') }
  if (e === 'sad') { g.r(l - 1, Y + 2, 1, 2, '#8CC7F2') }
  if (L.specs) { for (const q of [l, r]) { g.r(q - 2, Y - 1, 5, 1, K); g.r(q - 2, Y + 2, 5, 1, K); g.r(q - 2, Y - 1, 1, 4, K); g.r(q + 2, Y - 1, 1, 4, K) } g.r(l + 3, Y, 1, 1, K) }
}

const HATS: Partial<Record<Hat, { rows: string[]; dx: number; dy: number }>> = {
  helmet: { dx: -1, dy: -5, rows: ['......kkkkk......', '....kkyhhyykk....', '...kyyyhhyyyyk...', '..kyyyyhhyyyyyk..', '..kyyyyhhyyyyok..', '.kkkkkkkkkkkkkkk.', '.kyyyyyyyyyyyyok.', '..kkkkkkkkkkkkk..'] },
  beanie: { dx: 0, dy: -5, rows: ['......kkk......', '.....kwwwk.....', '...kkkkkkkkk...', '..krrrrrrrrrk..', '.krrrrrrrrrrrk.', '.kpppppppppppk.', '.kkkkkkkkkkkkk.'] },
  beret: { dx: -1, dy: -4, rows: ['.......kk........', '...kkkkkkkkkk....', '.kkrrrrrrrrrrkk..', 'krrrprrrrrrrrrrk.', 'kqqrrrrrrrrrrrqk.', '.kkkkkkkkkkkkkk..'] },
  cap: { dx: 0, dy: -4, rows: ['...kkkkkkkkk...', '..knnbnnnnnnk..', '.knnbnnnnnnnnk.', '.knnnnnnnnnnnk.', '.kkkkkkkkkkkkkk', '..........kbbbk', '...........kkk.'] },
  visor: { dx: -1, dy: 1, rows: ['.kkkkkkkkkkkkkkk.', 'kfffffffffffffffk', 'keeeemmeeeeeeeeek', '.kkkkkkkkkkkkkkk.'] },
  goggles: { dx: -1, dy: 0, rows: ['..kkkkkk.kkkkkk..', 'kkkcwcck.kcwcckkk', 'kkkccckkkkkccckkk'.slice(0, 17), '..kkkkkk.kkkkkk..'] },
  sprout: { dx: 2, dy: -5, rows: ['.kkk...kkk.', 'kemek.kemek', 'keeeekeeeek', '.kkeekeekk.', '...kkekk...', '.....k.....'] },
  party: { dx: 3, dy: -7, rows: ['....r....', '...kyk...', '...kbk...', '..kyyyk..', '..kbbbk..', '.kyyyyyk.', '.kbbbbbk.', 'kkkkkkkkk'] },
  crown: { dx: 2, dy: -5, rows: ['k....k....k', 'kk..kyk..kk', 'kyk.kyk.kyk', 'kyykyyykyyk', 'kyyyyryyyyk', 'kkkkkkkkkkk'] },
}
function hat(g: Px, L: Look, x: number, y: number, h?: Hat) {
  if (!h) return
  const m = HATS[h]
  if (m) { g.art(m.rows, x + m.dx, y + m.dy, h === 'beanie' ? { r: L.top2 === '#2B3A8C' ? '#2B3A8C' : '#F08A3C', p: '#FFD25E' } : h === 'cap' ? { n: L.top2 === '#8CC7F2' ? '#2E3558' : '#2B3A8C', b: '#8CC7F2' } : undefined); return }
  if (h === 'headset' || h === 'phones') {
    const c = h === 'headset' ? '#F08A3C' : '#D8434B'
    g.r(x + 2, y - 3, 11, 1, K); g.r(x + 1, y - 2, 13, 1, c); g.r(x + 2, y - 1, 11, 1, K); g.r(x, y - 2, 1, 6, K); g.r(x + 14, y - 2, 1, 6, K)
    for (const q of [x - 2, x + 13]) { g.soft(q, y + 3, 4, 6, c); g.r(q + 1, y + 4, 1, 2, '#FFE9D6') }
    if (h === 'headset') { g.r(x - 1, y + 9, 1, 2, K); g.r(x, y + 10, 4, 1, K); g.r(x + 3, y + 9, 2, 2, c) }
  }
}

/* ───────── 몸 ───────── */
function torso(g: Px, L: Look, x: number, y: number) {
  const T = L.top, U = L.top2
  g.r(x + 4, y, 7, 1, K)
  g.r(x + 3, y + 1, 9, 7, K); g.r(x + 4, y, 7, 7, T); g.r(x + 4, y + 7, 7, 1, K)
  g.r(x + 9, y + 1, 2, 6, shadeOf(T))
  if (L.cut === 'hood') { g.r(x + 4, y, 7, 2, U); g.r(x + 6, y, 3, 1, L.paper); g.r(x + 6, y + 2, 1, 2, '#fff'); g.r(x + 8, y + 2, 1, 2, '#fff'); g.r(x + 5, y + 5, 5, 1, U) }
  else if (L.cut === 'suit') { g.r(x + 6, y, 3, 3, '#fff'); g.p(x + 6, y + 2, T); g.p(x + 8, y + 2, T); g.r(x + 7, y, 1, 5, U); g.p(x + 7, y + 5, T); g.p(x + 5, y + 1, shadeOf(T)); g.p(x + 5, y + 3, '#fff') }
  else if (L.cut === 'coat') { g.r(x + 4, y, 7, 7, '#fff'); g.r(x + 9, y + 1, 2, 6, '#DCE0EE'); g.r(x + 6, y, 3, 7, T); g.r(x + 7, y + 1, 1, 1, U); g.p(x + 5, y + 4, '#9AA2BD') }
  else if (L.cut === 'vest') { g.r(x + 4, y, 7, 7, T); g.r(x + 6, y, 3, 2, '#DCE0EE'); g.r(x + 4, y + 3, 7, 1, U); g.r(x + 4, y + 5, 7, 1, U); g.r(x + 7, y + 2, 1, 5, K) }
  else if (L.cut === 'turtle') { g.r(x + 5, y - 1, 5, 2, shadeOf(T)); g.r(x + 5, y + 4, 2, 2, U) }
  else if (L.cut === 'shirt') { g.r(x + 5, y, 2, 1, '#fff'); g.r(x + 8, y, 2, 1, '#fff'); g.r(x + 7, y + 1, 1, 6, U); g.p(x + 5, y + 3, U) }
  else if (L.cut === 'apron') { g.r(x + 5, y + 2, 5, 5, U); g.p(x + 5, y, U); g.p(x + 5, y + 1, U); g.p(x + 9, y, U); g.p(x + 9, y + 1, U); g.r(x + 6, y + 4, 3, 1, '#fff') }
  else if (L.cut === 'cardi') { g.r(x + 6, y, 3, 7, U); g.p(x + 7, y + 2, K); g.p(x + 7, y + 4, K) }
  else { g.r(x + 6, y, 3, 1, L.paper); g.r(x + 6, y + 3, 3, 2, U) }
}
const shades = new Map<string, string>()
const shadeOf = (c: string) => { let v = shades.get(c); if (!v) { v = '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.8).toString(16).padStart(2, '0')).join(''); shades.set(c, v) } return v }
const sleeve = (L: Look) => (L.cut === 'coat' ? '#FFFFFF' : L.cut === 'vest' ? '#565E7D' : L.top)
const skin = (L: Look) => (L.head === 'paper' ? L.paper : '#FFF1CF')

function arm(g: Px, L: Look, x: number, y: number, h: number, up = false) {
  const c = sleeve(L), short = L.cut === 'tee' ? Math.min(2, h - 1) : h - 1
  g.r(x, y, 3, h + 1, K); g.r(x + 1, y + (up ? h - short : 0), 1, short, c); g.r(x + 1, y + (up ? 0 : short), 1, h - short, skin(L))
  if (!up) g.r(x, y + h, 3, 1, K)
}
function legs(g: Px, L: Look, x: number, y: number, step: 0 | 1 | 2) {
  const P = L.pants, leg = (lx: number, h: number, dx = 0) => { g.r(lx, y, 4, h + 1, K); g.r(lx + 1, y, 2, h - 1, P); g.r(lx + dx, y + h - 1, 4, 2, K); g.r(lx + 1 + dx, y + h - 1, 2, 1, '#565E7D') }
  if (step === 1) { leg(x + 3, 3); leg(x + 8, 4, 1) } else if (step === 2) { leg(x + 3, 4, 1); leg(x + 8, 3) } else { leg(x + 3, 4); leg(x + 8, 4) }
}

export const PW = 27, PH = 36
/** 사람 한 명. 발끝이 (13, 35)에 오도록 27×36 칸에 그린다. */
export function person(L: Look, pose: Pose = 'stand', expr: Expr = 'ok', o: { hat?: Hat | null; prop?: boolean; flip?: boolean; sit?: boolean } = {}): HTMLCanvasElement {
  const h = o.hat === null ? undefined : o.hat ?? L.hat
  return sprite(`p|${L.id}|${pose}|${expr}|${h ?? ''}|${o.prop ? 1 : 0}|${o.sit ? 1 : 0}`, PW, PH, g => {
    const walk = pose === 'walk1' || pose === 'carry1' ? 1 : pose === 'walk2' || pose === 'carry2' ? 2 : 0
    const bob = walk ? (walk === 1 ? 0 : -1) : pose === 'type2' || pose === 'write2' || pose === 'wave2' ? 0 : 0
    const x = 6, y = 9 + bob + (pose === 'bow' ? 3 : 0), by = y + 13
    if (!o.sit) legs(g, L, x, 31 + 0, walk as 0 | 1 | 2)
    const back = pose === 'cheer' || pose === 'wave' || pose === 'wave2' || pose === 'call'
    if (pose === 'stand' || pose === 'bow') { arm(g, L, x + 1, by + 1, 6); arm(g, L, x + 11, by + 1, 6) }
    if (walk && !pose.startsWith('carry')) { arm(g, L, x + 1, by + 1, walk === 1 ? 6 : 5); arm(g, L, x + 11, by + 1, walk === 1 ? 5 : 6) }
    if (pose === 'call') arm(g, L, x + 1, by + 1, 6)
    if (pose === 'wave' || pose === 'wave2') arm(g, L, x + 1, by + 1, 6)
    if (pose === 'write' || pose === 'write2') arm(g, L, x + 1, by + 1, 6)
    if (back && pose !== 'cheer' && pose !== 'call') { const w = pose === 'wave2' ? 1 : 0; g.r(x + 11, by - 4, 3, 7, K); g.r(x + 12, by - 1, 1, 3, sleeve(L)); g.r(x + 12 + w, by - 6, 3, 4, K); g.r(x + 13 + w, by - 5, 1, 2, skin(L)) }
    if (pose === 'cheer') { for (const q of [x - 2, x + 14]) { g.r(q, by - 5, 3, 8, K); g.r(q + 1, by - 2, 1, 4, sleeve(L)); g.r(q + 1, by - 4, 1, 2, skin(L)) } }
    torso(g, L, x, by)
    if (L.head === 'paper') paperHead(g, L, x, y)
    else g.art(HEADS[L.head], x, y)
    face(g, L, x, y, expr)
    hat(g, L, x, y, h)
    if (pose === 'type' || pose === 'type2') { const a = pose === 'type' ? 0 : 1; g.r(x + 2, by + 3 + a, 4, 3, K); g.r(x + 3, by + 3 + a, 2, 1, sleeve(L)); g.r(x + 3, by + 4 + a, 2, 1, skin(L)); g.r(x + 9, by + 4 - a, 4, 3, K); g.r(x + 10, by + 4 - a, 2, 1, sleeve(L)); g.r(x + 10, by + 5 - a, 2, 1, skin(L)) }
    if (pose === 'call') { g.r(x + 12, by - 3, 3, 7, K); g.r(x + 13, by, 1, 3, sleeve(L)); g.r(x + 13, by - 1, 1, 1, skin(L)); g.soft(x + 12, by - 9, 4, 8, '#565E7D'); g.r(x + 13, by - 8, 2, 2, '#9AA2BD') }
    if (pose === 'write' || pose === 'write2') { const a = pose === 'write' ? 0 : 1; g.r(x + 8 + a, by + 3, 5, 3, K); g.r(x + 11 + a, by + 4, 1, 1, sleeve(L)); g.r(x + 9 + a, by + 4, 2, 1, skin(L)); g.line(x + 7 + a, by + 5, x + 9 + a, by + 1, '#FFD25E') }
    if (pose === 'hold' || pose.startsWith('carry')) {
      const p = pose.startsWith('carry') ? ART.box : ART[L.prop], w = p[0].length
      g.art(p, x + 7 - Math.floor(w / 2), Math.max(by, by + 8 - p.length))
      for (const q of [x + 1, x + 11]) { g.r(q, by + 1, 3, 6, K); g.r(q + 1, by + 1, 1, 3, sleeve(L)); g.r(q + 1, by + 4, 1, 2, skin(L)) }
    }
    if (o.prop && pose === 'stand') { const p = ART[L.prop]; g.art(p, 0, 35 - p.length) }
  }, o.flip)
}
