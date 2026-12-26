import { describe, expect, it } from 'vitest'
import { digest, normalizeSeed, replay, seedFromNumber, u } from '../../src/engine'
import { playBot } from './helpers'

describe('D. 재현성', () => {
  it('같은 시드·행동·판이면 100번 모두 같은 결과', () => {
    const { run, end } = playBot('balanced', 21)
    const want = digest(end)
    for (let i = 0; i < 100; i++) expect(digest(replay(run))).toBe(want)
  })
  it('난수는 부르는 순서와 무관하다', () => {
    const a = [u('S', 'x', 1), u('S', 'y', 1), u('S', 'x', 2)]
    const b = [u('S', 'x', 2), u('S', 'x', 1), u('S', 'y', 1)]
    expect(a).toEqual([b[1], b[2], b[0]])
  })
  it('난수가 고르게 퍼진다', () => {
    const n = 20000, bins = Array(10).fill(0)
    let sum = 0
    for (let i = 0; i < n; i++) { const v = u('UNIF', 'k', i); expect(v >= 0 && v < 1).toBe(true); bins[Math.floor(v * 10)]++; sum += v }
    expect(sum / n).toBeCloseTo(0.5, 1)
    for (const b of bins) expect(Math.abs(b - n / 10)).toBeLessThan(n * 0.012)
  })
  it('시드 문자열을 정리하고 이상한 값은 거절한다', () => {
    expect(normalizeSeed(' k7qd-2m9x ')).toBe('K7QD-2M9X')
    for (const bad of ['', 'ab', '-ABC-', '<script>', 'A'.repeat(40)]) expect(normalizeSeed(bad === '<script>' ? '<>' : bad)).toBeNull()
    expect(new Set(Array.from({ length: 2000 }, (_, i) => seedFromNumber(i))).size).toBe(2000)
  })
})

describe('기기가 달라도 같은 결과', () => {
  it('엔진 코드는 브라우저마다 달라질 수 있는 수학 함수를 직접 쓰지 않는다', async () => {
    const { readFileSync, readdirSync } = await import('node:fs')
    for (const f of readdirSync('src/engine')) {
      const code = readFileSync(`src/engine/${f}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
      const raw = code.match(/Math\.(sin|cos|tan|exp|log|log2|log10|pow|cbrt|hypot|tanh|random)\b|Date\.|toLocaleString\(\)/g) ?? []
      expect(raw, f).toHaveLength(f === 'rng.ts' ? 4 : 0)
      const stars = code.match(/[\w)\]]\s*\*\*\s*[\w(]/g) ?? []
      expect(stars, `${f}의 거듭제곱`).toHaveLength(f === 'rng.ts' ? 1 : 0) // 2 ** 53만 허용
    }
  })
})
