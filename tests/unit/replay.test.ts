import { describe, expect, it } from 'vitest'
import { analyze, branch, causalChain, digest, divergence, replay } from '../../src/engine'
import { playBot } from './helpers'

const long = () => { for (let i = 0; ; i++) { const g = playBot('balanced', 40 + i); if (g.end.turn >= 14 && g.run.plans.some(p => p.month >= 4 && Object.values(p.offers ?? {}).includes('sign'))) return g } }

describe('I. 되감기', () => {
  it('한 달만 바꾸면 그 전은 같고, 원래 판은 그대로 남는다', () => {
    const { run, end } = long()
    const before = JSON.stringify(run), want = digest(end)
    const p = run.plans.find(x => x.month >= 4 && Object.values(x.offers ?? {}).includes('sign'))!
    const id = Object.keys(p.offers!).find(k => p.offers![k] === 'sign')!
    const alt = replay(branch(run, { month: p.month, plan: { offers: { [id]: 'decline' } } }))
    const d = divergence(end, alt)
    expect(d).toBeGreaterThanOrEqual(p.month)
    for (let i = 0; i < p.month - 1; i++) expect(alt.months[i]).toEqual(end.months[i])
    expect(JSON.stringify(run)).toBe(before)
    expect(digest(replay(run))).toBe(want)
  })
  it('갈림길 뒤에 쓸 수 없게 된 선택은 이유와 함께 기본값으로 처리한다', () => {
    let found = 0
    for (let i = 0; i < 30 && !found; i++) {
      const { run } = playBot('expert', 60 + i)
      if (!run.setup.hires.length) continue
      const alt = replay(branch(run, { setup: { hires: run.setup.hires.slice(1), applyLoan: !run.setup.applyLoan } }))
      found += alt.fallbacks.length
      for (const f of alt.fallbacks) expect(f.why.length).toBeGreaterThan(3)
    }
    expect(found).toBeGreaterThan(0)
  })
})

describe('부검', () => {
  it('실제 재계산에서 나온 갈림길만 보고하고, 원인 사슬은 시간순이다', () => {
    const { run, end } = playBot('balanced', 17)
    const g = analyze(run, end, { max: 12, luck: 4 })
    let r = g.next()
    while (!r.done) r = g.next()
    const a = r.value
    for (const w of a.worst) {
      expect(w.gain).toBeGreaterThan(0)
      expect(w.diverge).toBeGreaterThanOrEqual(0)
    }
    for (const w of a.best) expect(w.gain).toBeLessThan(0)
    expect(a.luck!.runs).toHaveLength(4)
    const chain = causalChain(end)
    expect(chain.map(c => c.month)).toEqual(chain.map(c => c.month).slice().sort((x, y) => x - y))
    // 사람을 원인으로 적는 단계 종류가 없다
    for (const c of chain) expect(['burn', 'release', 'firstWin', 'firstRev', 'noRev', 'hire', 'gap', 'rework', 'scouted', 'broke', 'betWon', 'betLost', 'quit', 'low', 'loan', 'bridge', 'factoring', 'invest', 'crisis', 'insolvent', 'sold', 'wind', 'beta', 'end']).toContain(c.kind)
  })
})
