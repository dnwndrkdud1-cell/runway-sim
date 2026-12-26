/** 대표 결말 다섯 가지를 실제로 돌려 저장 파일·장부·요약으로 남긴다. 저장 파일은 게임의 '지난 기록 → 불러오기'로 바로 열린다. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { SCENARIO_VERSION, contextOf, digest, finishFull, seedFromNumber, startGame, tick, valuation, windDownEstimate, type GameConfig, type GameState, type MonthPlan, type Run, type SectorId } from '../src/engine'
import { policyMonth, policySetup, sectorForSeed, POLICY_NAMES, type PolicyId } from '../src/engine/policies'
import { decodeSave, encodeSave, makeSave } from '../src/state/save'
import { ledgerProblems } from '../tests/unit/helpers'

mkdirSync('docs/fixtures/endings', { recursive: true })
interface Play { run: Run; end: GameState; states: GameState[]; policy: PolicyId }
function play(policy: PolicyId, i: number, sector: SectorId = sectorForSeed(i), stop?: (s: GameState, p: MonthPlan) => MonthPlan): Play {
  const config: GameConfig = { scenarioVersion: SCENARIO_VERSION, seed: seedFromNumber(i), difficulty: 'normal', capital: 10000 }
  const setup = { ...policySetup(policy, config, sector), companyName: '견본회사' }, plans: MonthPlan[] = []
  let s = startGame(config, setup).state
  const states = [s]
  while (s.phase !== 'ended') { let p = policyMonth(policy, s); if (stop) p = stop(s, p); plans.push(p); s = tick(s, p); states.push(s) }
  return { run: { config, setup, plans }, end: s, states, policy }
}
const peak = (g: Play) => g.states.slice(0, -1).reduce((a, s) => { const v = valuation(s); const mid = v.na ? 0 : (v.equityLow + v.equityHigh) / 2; return mid > a.mid ? { mid, month: s.turn } : a }, { mid: 0, month: 0 })
function find(name: string, policies: PolicyId[], ok: (g: Play) => boolean, better: (a: Play, b: Play) => boolean, stop?: (s: GameState, p: MonthPlan) => MonthPlan): Play {
  let best: Play | null = null
  for (const p of policies) for (let i = 0; i < 160; i++) { const g = play(p, i, sectorForSeed(i), stop); if (ok(g) && (!best || better(g, best))) best = g }
  if (!best) throw new Error(`${name} 결말을 찾지 못함`)
  return best
}
const list: { file: string; title: string; why: string; g: Play }[] = [
  { file: '1-insolvent-high-value', title: '기업가치는 높았지만 급여일을 넘기지 못한 회사', why: '추정 기업가치가 높았던 판도 통장이 비면 끝난다', g: find('고평가 지급불능', ['vc', 'growth', 'expert', 'balanced'], g => g.end.outcome!.ending === 'insolvent', (a, b) => peak(a).mid > peak(b).mid) },
  { file: '2-bootstrap', title: '투자도 없이 고객 계약으로 60개월을 버틴 회사', why: '추정가치는 낮아도 현금이 끊기지 않으면 산다', g: find('부츠트랩', ['balanced', 'service'], g => g.end.turn >= 60 && g.end.funding.raised === 0 && ['bootstrap', 'cashflow'].includes(g.end.outcome!.ending), (a, b) => a.end.staff.length < b.end.staff.length || (a.end.staff.length === b.end.staff.length && a.end.outcome!.score > b.end.outcome!.score)) },
  { file: '3-acquired', title: '새 주인을 만난 회사', why: '검증된 계약과 기록이 있어야 제안이 온다', g: find('인수', ['balanced', 'service', 'vc'], g => g.end.outcome!.ending === 'acquired', (a, b) => a.end.outcome!.exitPrice > b.end.outcome!.exitPrice) },
  { file: '4-wind-down', title: '갚을 돈을 다 갚고 스스로 닫은 회사', why: '같은 시드를 끝까지 끌면 지급불능이 되는 판에서, 갚을 수 있을 때 멈췄다',
    g: (() => {
      for (let i = 0; i < 300; i++) {
        const base = play('random', i)
        if (base.end.outcome!.ending !== 'insolvent' || base.end.turn < 8) continue
        const g = play('random', i, sectorForSeed(i), (s, p) => (s.turn >= base.end.turn - 6 && windDownEstimate(s).net > 0 && windDownEstimate(s).net < 2500 ? { ...p, windDown: true } : p))
        if (g.end.outcome!.ending === 'windDown') return g
      }
      throw new Error('정리 결말을 찾지 못함')
    })() },
  { file: '5-recurring', title: '매달 결제하는 고객으로 산 회사', why: '납품이 아니라 구독으로 살아남은 다른 길', g: find('반복매출', ['balanced', 'expert'], g => g.end.turn >= 60 && g.end.sector === 'consumer' && g.end.outcome!.ending === 'recurring', (a, b) => a.end.outcome!.score > b.end.outcome!.score) },
]
const rows: string[] = []
for (const x of list) {
  const { run, end } = x.g, o = end.outcome!, bad = ledgerProblems(end), pk = peak(x.g), full = finishFull(run, end)
  if (bad.length || digest(full.state) !== digest(end)) throw new Error(`${x.file}: 장부나 재계산이 맞지 않음 ${bad[0] ?? ''}`)
  const text = encodeSave(makeSave(run, end, `sample-${x.file.slice(0, 1)}`, '2026-12-25T00:00:00Z')), back = decodeSave(text)
  if (!back.ok || back.changed) throw new Error(`${x.file}: 저장 파일을 다시 읽지 못함`)
  writeFileSync(`docs/fixtures/endings/${x.file}.save.json`, text + '\n')
  writeFileSync(`docs/fixtures/endings/${x.file}.ledger.csv`, '\ufeff월,일,적요,들어온 돈,나간 돈,남은 돈\n' + end.ledger.map(r => [r.month, r.day, `"${r.label}"`, r.in, r.out, r.balance].join(',')).join('\n') + '\n')
  const v = o.valuation
  rows.push(`| ${x.title} | ${o.ending} | ${contextOf(end.context).name} | ${POLICY_NAMES[x.g.policy]} | ${run.config.seed} | ${o.month} | ${o.finalCash.toLocaleString()} | ${o.totalRevenue.toLocaleString()} | ${pk.mid ? `${Math.round(pk.mid).toLocaleString()} (${pk.month}개월차)` : '산정 불가'} | ${v.na ? '산정 불가' : `${v.equityLow.toLocaleString()}~${v.equityHigh.toLocaleString()}`} | ${end.funding.raised.toLocaleString()} | ${end.ledger.length} | ${digest(end)} |`)
  console.log(x.file, o.ending, o.month, '현금', o.finalCash, '가치 정점', Math.round(pk.mid), `M${pk.month}`, '투자', end.funding.raised, contextOf(end.context).name)
}
writeFileSync('docs/fixtures/endings/README.md', `# 대표 결말 다섯 판

\`npm run endings\`으로 다시 만든다. 정책 봇이 실제 엔진으로 끝까지 둔 판이고, 손으로 고친 숫자는 없다. 금액 단위는 만원.
\`.save.json\`은 게임의 "지난 기록 → 파일 불러오기"로 열어 부검·되감기까지 볼 수 있다. \`.ledger.csv\`는 그 판의 전체 장부다.

| 이야기 | 결말 | 시장 | 둔 봇 | 시드 | 개월 | 마지막 현금 | 매출 합계 | 끝나기 전 추정가치 정점 | 끝날 때 주주 몫 | 투자금 | 전표 수 | 요약값 |
|---|---|---|---|---|---:|---:|---:|---|---|---:|---:|---|
${rows.join('\n')}

${list.map(x => `- **${x.title}.** ${x.why}.`).join('\n')}
`)
