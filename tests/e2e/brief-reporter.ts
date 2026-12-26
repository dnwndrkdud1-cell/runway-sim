import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import type { FullResult, Reporter, Suite, TestCase, TestResult } from '@playwright/test/reporter'

/** 시험 이름, 결과, 걸린 시간만 남긴다. Playwright의 JSON 보고서는 실행한 컴퓨터의 환경 변수까지 통째로 적으므로 저장소에 두지 않는다.
 *  한 기기의 시험을 모두 돌렸을 때만 docs/qa/e2e-results.json의 그 기기 칸을 새로 쓴다. */
const OUT = 'docs/qa/e2e-results.json', FULL = 60
interface Line { file: string; title: string; status: TestResult['status']; ms: number; note?: string }
export default class Brief implements Reporter {
  private planned: Record<string, number> = {}
  private lines: Record<string, Line[]> = {}
  onBegin(_: unknown, suite: Suite) { for (const t of suite.allTests()) { const p = this.name(t); this.planned[p] = (this.planned[p] ?? 0) + 1 } }
  onTestEnd(t: TestCase, r: TestResult) { (this.lines[this.name(t)] ??= []).push({ file: t.location.file.split(/[\\/]/).pop()!, title: t.title, status: r.status, ms: r.duration, ...(t.annotations.length ? { note: t.annotations.map(a => a.description ?? a.type).join(', ') } : {}) }) }
  onEnd(r: FullResult) {
    if (r.status === 'interrupted') return
    const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {}, out: Record<string, unknown> = { note: '브라우저 시험 결과. 기기마다 마지막으로 모두 돌린 것' }
    for (const p of ['pc', 'phone']) if (old[p]?.tests) out[p] = old[p]
    for (const [p, l] of Object.entries(this.lines)) {
      if (this.planned[p] < FULL || l.length < this.planned[p]) continue
      const n = (s: Line['status'][]) => l.filter(x => s.includes(x.status)).length
      out[p] = { passed: n(['passed']), failed: n(['failed', 'timedOut', 'interrupted']), skipped: n(['skipped']), minutes: Math.round(l.reduce((a, x) => a + x.ms, 0) / 6000) / 10, tests: l }
    }
    writeFileSync(OUT, JSON.stringify(out, null, 1) + '\n')
  }
  private name(t: TestCase) { return t.parent.project()?.name ?? '' }
}
