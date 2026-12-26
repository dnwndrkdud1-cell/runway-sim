import { RNG_VERSION } from './version'

/**
 * 순서에 의존하지 않는 해시 난수.
 * 상태를 가진 난수열을 쓰지 않으므로 클릭 순서나 다른 선택이 이후 난수를 밀어내지 않는다.
 * 같은 (시드, 이름공간, 키)면 언제 불러도 같은 값이 나온다.
 */
export function hash53(str: string, salt = 0): number {
  let h1 = 0xdeadbeef ^ salt
  let h2 = 0x41c6ce57 ^ salt
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507)
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507)
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}

const DENOM = 2 ** 53

/** 월말 예상 전용 시드. 주사위를 굴리지 않고 늘 한가운데 값을 준다. 사용자가 넣을 수 없는 글자라 진짜 시드와 겹치지 않는다. */
export const PREVIEW = '?'

/** [0,1) 균등 난수 */
export function u(seed: string, ...keys: (string | number)[]): number {
  if (seed === PREVIEW) return 0.5
  return hash53(`${RNG_VERSION}|${seed}|${keys.join('|')}`) / DENOM
}

/**
 * 삼각·지수·로그·거듭제곱은 브라우저마다 마지막 자리가 다를 수 있다.
 * 소수 9자리로 맞춰 쓰면 휴대폰과 PC에서 같은 시드가 같은 판이 된다. 엔진에서는 이 함수들만 쓴다.
 */
const q9 = (x: number) => Math.round(x * 1e9) / 1e9
export const powq = (a: number, b: number) => q9(Math.pow(a, b))
export const sinq = (x: number) => q9(Math.sin(x))
export const expq = (x: number) => q9(Math.exp(x))
export const log10q = (x: number) => q9(Math.log10(x))

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const clamp = (x: number, lo: number, hi: number) => (Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo)
export const between = (a: number, b: number, r: number) => a + Math.floor(r * (b - a + 1))
export const pick = <T,>(arr: readonly T[], r: number): T => arr[Math.min(arr.length - 1, Math.floor(r * arr.length))]
export const roundTo = (x: number, step: number) => Math.round(x / step) * step

export function weightedIndex(weights: number[], r: number): number {
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return -1
  let acc = r * total
  for (let i = 0; i < weights.length; i++) {
    acc -= weights[i]
    if (acc < 0) return i
  }
  return weights.length - 1
}

/** 기대값이 x인 정수 (소수부는 난수로 올림 여부 결정) */
export const stochasticRound = (x: number, r: number) => Math.floor(x) + (r < x - Math.floor(x) ? 1 : 0)

/** 시드 입력값 정리. 허용: 영문 대문자·숫자·하이픈, 4~16자 */
export function normalizeSeed(raw: string): string | null {
  const s = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
  return /^[A-Z0-9][A-Z0-9-]{2,14}[A-Z0-9]$/.test(s) ? s : null
}

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export function seedFromNumber(n: number): string {
  let s = ''
  let x = hash53('seed' + n)
  for (let i = 0; i < 8; i++) {
    s += ALPHA[x % 32]
    x = Math.floor(x / 32)
  }
  return s.slice(0, 4) + '-' + s.slice(4)
}
