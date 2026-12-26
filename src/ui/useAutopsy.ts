import { useEffect, useState } from 'react'
import { analyze, digest, type Autopsy } from '../engine'
import type { Game } from './store'

interface Job { key: string; pct: number; out: Autopsy | null; subs: Set<() => void> }
const jobs = new Map<string, Job>()

/** 한 판씩 다시 계산하고 화면에 자리를 내준다. 한 번에 붙잡는 시간은 길어도 재계산 한 번이다. */
function start(g: Game, key: string): Job {
  const j: Job = { key, pct: 0, out: null, subs: new Set() }
  jobs.set(key, j)
  if (jobs.size > 6) jobs.delete(jobs.keys().next().value as string)
  const it = analyze(g.run, g.state, { max: 46, luck: 20 })
  const step = () => {
    const t0 = performance.now()
    for (;;) {
      const r = it.next()
      if (r.done) { j.out = r.value; j.pct = 1; j.subs.forEach(f => f()); return }
      j.pct = r.value
      if (performance.now() - t0 > 28) break
    }
    j.subs.forEach(f => f())
    setTimeout(step, 0)
  }
  setTimeout(step, 60)
  return j
}
export function useAutopsy(g: Game): { pct: number; out: Autopsy | null } {
  const key = `${g.id}:${digest(g.state)}`
  const [, tick] = useState(0)
  useEffect(() => {
    const j = jobs.get(key) ?? start(g, key)
    const f = () => tick(x => x + 1)
    j.subs.add(f)
    f()
    return () => { j.subs.delete(f) }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  const j = jobs.get(key)
  return { pct: j?.pct ?? 0, out: j?.out ?? null }
}
