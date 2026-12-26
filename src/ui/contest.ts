import { u } from '../engine'

/**
 * 한 판 승부의 셈. 화면과 떼어 두어 시험하기 쉽게 한다.
 * 문제는 모두 시드에서 나오므로 같은 달의 같은 승부는 언제 열어도 같다.
 */

/** 시작한 승부의 바닥. 끝까지 하면 아무리 못해도 이만큼이고, 도중에 나가도 이만큼이다. 맡긴 점수보다 낮아서 지고 있다고 나가는 편이 이로운 일은 없다. */
export const LEAST = 35
/** 손으로 낸 점수를 적을 때 */
export const scored = (hand: number) => Math.max(LEAST, Math.min(100, Math.round(hand)))

/* ───────── 박수 맞추기 ───────── */
/** 전구의 수, 차례마다 만점으로 쳐 주는 폭(전구 수) */
export const BULBS = 29, EASY = [1.3, 0.9, 0.6, 0.35]
/** 불빛이 한 번 건너가는 시간(천분의 일 초) */
export const SWEEP = [1200, 940, 750, 610]
export const aimsOf = (seed: string) => [0, 1, 2, 3].map(i => 4 + Math.floor(u(seed, 'beat', i) * (BULBS - 8)))
/** 과녁에서 떨어진 전구 수로 매기는 점수. 한 번에 25점까지다. */
export const beatPoint = (off: number, round: number) => Math.round(Math.max(0, 25 - Math.max(0, off - EASY[round]) * 8))

/* ───────── 불 끄기 ───────── */
export interface Spark { at: number; slot: number; cat: boolean; life: number }
/** 한꺼번에 붙는 불과 고양이의 수. 뒤로 갈수록 몰려 온다. */
const BURST: [fires: number, cats: number][] = [[1, 0], [2, 0], [1, 1], [2, 0], [2, 1], [3, 0], [2, 1], [3, 1]]
/** 불이 붙는 순서. 아직 타고 있을 자리에는 새로 붙지 않는다. */
export function sparksOf(seed: string): Spark[] {
  const out: Spark[] = []
  let at = 400
  BURST.forEach(([f, c], g) => {
    const n = f + c, cat = c ? Math.floor(u(seed, 'fire', g, 'cat') * n) : -1, life = 1230 - g * 45
    for (let i = 0; i < n; i++) {
      const t = at + i * 70, free = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(x => !out.some(o => o.slot === x && o.at + o.life + 60 > t))
      out.push({ at: t, slot: free[Math.floor(u(seed, 'fire', g, i) * free.length)], cat: i === cat, life })
    }
    at += 760 + n * 95
  })
  return out
}
export const FIRES = BURST.reduce((a, [f]) => a + f, 0), CAT_LOSS = 8
export const firePoint = (out: number, cats: number) => Math.max(0, Math.min(100, Math.round((out / FIRES) * 100) - cats * CAT_LOSS))

/* ───────── 서류 찾기 ───────── */
export interface Slip { rows: [string, string][]; no: string }
const swap = (s: string, i: number) => s.slice(0, i) + s[i + 1] + s[i] + s.slice(i + 2)
/** 이웃한 두 숫자를 바꾸거나 한 숫자를 닮은 숫자로 바꾼다 */
function twist(v: string, r: number): string {
  const d = v.replace(/,/g, ''), i = Math.floor(r * (d.length - 1)), like: Record<string, string> = { 0: '8', 1: '7', 2: '5', 3: '8', 4: '9', 5: '6', 6: '5', 7: '1', 8: '3', 9: '4' }
  const n = d[i] !== d[i + 1] ? swap(d, i) : d.slice(0, i) + like[d[i]] + d.slice(i + 1)
  return Number(n[0] === '0' ? d.slice(0, i + 1) + like[d[i + 1]] + d.slice(i + 2) : n).toLocaleString('ko-KR')
}
const comma = (v: number) => v.toLocaleString('ko-KR')
const ITEMS = ['설치', '교육', '시험', '운영', '문서', '점검', '자료', '출장']
export function slipsOf(seed: string, round: number): { list: Slip[]; bad: number } {
  const r = (k: string) => u(seed, 'find', round, k), n = round + 2, val = (k: string) => Math.floor(1100 + r(k) * 8800)
  const names = ITEMS.map((x, i) => ({ x, k: r('item' + i) })).sort((a, b) => a.k - b.k).slice(0, n).map(v => v.x), nums = names.map((_, i) => val('v' + i)), sum = nums.reduce((a, b) => a + b, 0)
  const rows: [string, string][] = [...names.map((x, i): [string, string] => [x, comma(nums[i])]), ['합계', comma(sum)]], bad = Math.floor(r('bad') * 6), at = Math.floor(r('row') * rows.length)
  const list = Array.from({ length: 6 }, (_, i) => ({ no: '가나다라마바'[i], rows: i === bad ? rows.map((x, j): [string, string] => (j === at ? [x[0], twist(x[1], r('digit'))] : x)) : rows }))
  return { list, bad }
}
const FULL = [34, 33, 33]
export const FIND_MS = 10000
/** 1할 반 안에 찾으면 만점, 그 뒤로는 줄어 끝에는 4분의 1. 잘못 누를 때마다 10점씩 깎인다. */
export const findPoint = (round: number, part: number, wrong: number) => Math.max(0, Math.round(FULL[round] * (part <= 0.15 ? 1 : 1 - ((part - 0.15) / 0.85) * 0.75)) - wrong * 10)
