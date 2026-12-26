import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { replay, scheduleOf, eventOf, movesOf, stormsOf, type Run } from '../../src/engine'
import { ledgerProblems } from './helpers'

type Kept = Run & { cash: number[]; score: number; ending: string; logs: number }
const load = (f: string) => (JSON.parse(readFileSync(new URL(`../fixtures/${f}`, import.meta.url), 'utf8')) as { runs: Kept[] }).runs
/** 1.5 이전의 판, 1.6의 판 */
const runs = load('old-rules.json'), calm = load('old-rules-13.json')

describe('옛 시나리오로 두던 판', () => {
  it('새 엔진에서도 달마다 같은 잔액, 같은 결말, 같은 점수가 나온다', () => {
    for (const r of [...runs, ...calm]) {
      const s = replay({ config: r.config, setup: r.setup, plans: r.plans })
      expect(s.months.map(m => m.closing)).toEqual(r.cash)
      expect([s.outcome?.ending, s.outcome?.score, s.log.length]).toEqual([r.ending, r.score, r.logs])
      expect(ledgerProblems(s)).toEqual([])
    }
  })
  it('새 직무, 모임, 인사이동은 옛 판에 끼어들지 않는다', () => {
    for (const r of runs) {
      expect(scheduleOf(r.config).filter(Boolean).every(id => !eventOf(id!).since)).toBe(true)
      const s = replay({ config: r.config, setup: r.setup, plans: r.plans.slice(0, 6) })
      expect(movesOf(s, 7)).toBeNull()
    }
  })
  it('폭풍, 비법, 맞수, 동아줄은 1.6의 판에도 끼어들지 않는다', () => {
    for (const r of [...runs, ...calm]) {
      expect(stormsOf(r.config)).toEqual([])
      const s = replay({ config: r.config, setup: r.setup, plans: r.plans })
      expect([s.rival, s.relics.length, s.duels.length, s.heat]).toEqual([null, 0, 0, 0])
      expect(s.eventHistory.some(h => /^(V\d|L0)/.test(h.id))).toBe(false)
    }
  })
})
