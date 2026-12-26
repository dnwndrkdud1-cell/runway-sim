/**
 * 긴 글을 작게 싣는 방법. 빌드할 때 pack으로 묶고, 게임에는 open만 들어간다.
 * 1) 모양이 같은 자료를 칸마다 세로로 묶어 같은 자리의 글끼리 붙인다.
 * 2) 자주 나오는 음절일수록 짧은 글자로 바꿔 적는다. (한글 한 자는 원래 세 바이트다)
 * 묶었다 푼 것이 처음과 같은지는 빌드와 tests/unit/pack.test.ts가 확인한다.
 */
type Shape = 0 | unknown[] | { o: string[]; c: Shape[] } | { p: string[]; m: (string | 1)[]; c: Shape[] } | { a: number | number[]; c: Shape }
type Obj = Record<string, unknown>
/** 음절 대신 쓰는 글자. 글에 이 글자가 그대로 나오면 앞에 ~를 붙인다. */
const POOL = '#&*;<=>@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz|'
export interface Packed { /** 덩이마다 [모양, 개수] */ shapes: [Shape, number][]; text: string; /** 자주 나온 순서의 음절 */ table: string; /** 한 글자로 적는 음절 수, 앞 글자 수 */ one: number; lead: number }

const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x)
/** size: 줄였을 때의 크기. 앞 글자와 뒤 글자의 수를 바꿔 보며 가장 작은 쪽을 고른다. */
export function pack(lists: unknown[][], size: (s: string) => number = s => s.length): Packed {
  const lines: string[] = []
  const go = (l: unknown[]): Shape => {
    if (l.length && l.every(isObj)) {
      const keys = [...new Set(l.flatMap(x => Object.keys(x)))], same = l.every(x => Object.keys(x).join() === keys.join())
      if (same) return { o: keys, c: keys.map(k => go(l.map(x => x[k]))) }
      const has = keys.map(k => l.map(x => (k in x ? 1 : 0)).join(''))
      return { p: keys, m: has.map(m => (m.includes('0') ? m : 1)), c: keys.map(k => go(l.filter(x => k in x).map(x => x[k]))) }
    }
    if (l.length && l.every(Array.isArray)) { const n = l.map(x => x.length); return { a: n.every(v => v === n[0]) ? n[0] : n, c: go(l.flat()) } }
    if (l.length && l.every(x => typeof x === 'string')) {
      if (l.some(x => x.includes('\n'))) throw new Error('줄바꿈이 든 글은 묶을 수 없다')
      lines.push(...l)
      return 0
    }
    return l
  }
  const shapes = lists.map((l): [Shape, number] => [go(l), l.length]), raw = lines.join('\n')
  const seen = new Map<string, number>()
  for (const c of raw) if (c >= '가' && c <= '힣') seen.set(c, (seen.get(c) ?? 0) + 1)
  const table = [...seen].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(x => x[0])
  let best: Packed & { size: number } | null = null
  for (const one of [0, 5, 10]) for (let lead = 16; lead <= POOL.length - one - 8; lead += 3) {
    const rest = POOL.length - one - lead
    if (one + lead * rest < table.length) continue
    const to = new Map(table.map((c, i) => [c, i < one ? POOL[i] : POOL[one + Math.floor((i - one) / rest)] + POOL[one + lead + ((i - one) % rest)]]))
    const text = [...raw].map(c => to.get(c) ?? (c === '~' || POOL.includes(c) ? '~' + c : c)).join(''), n = size(text)
    if (!best || n < best.size) best = { shapes, text, table: table.join(''), one, lead, size: n }
  }
  if (!best) throw new Error('음절 종류가 너무 많아 두 글자로 적을 수 없다')
  const { size: _, ...out } = best
  return out
}

export function open({ shapes, text, table, one, lead }: Packed): unknown[][] {
  const at = new Map([...POOL].map((c, i) => [c, i])), rest = POOL.length - one - lead
  let raw = ''
  for (let i = 0; i < text.length; i++) {
    const c = text[i], j = at.get(c)
    raw += c === '~' ? text[++i] : j === undefined ? c : table[j < one ? j : one + (j - one) * rest + at.get(text[++i])! - one - lead]
  }
  const lines = raw.split('\n')
  let k = 0
  const go = (x: Shape, n: number): unknown[] => {
    if (x === 0) return lines.slice(k, (k += n))
    if (Array.isArray(x)) return x
    if ('a' in x) {
      const len = typeof x.a === 'number' ? Array<number>(n).fill(x.a) : x.a, all = go(x.c, len.reduce((a, v) => a + v, 0))
      let q = 0
      return len.map(v => all.slice(q, (q += v)))
    }
    const out: Obj[] = Array.from({ length: n }, () => ({})), keys = 'o' in x ? x.o : x.p
    x.c.forEach((c, j) => {
      const m = 'p' in x ? x.m[j] : 1, on = out.filter((_, i) => m === 1 || m[i] === '1')
      go(c, on.length).forEach((v, i) => { on[i][keys[j]] = v })
    })
    return out
  }
  return shapes.map(([x, n]) => go(x, n))
}
