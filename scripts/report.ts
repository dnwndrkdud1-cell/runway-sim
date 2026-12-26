/** 측정 결과(docs/qa/*.json, datasets/*.json)에서 보고서의 표를 만든다. 숫자를 손으로 옮기지 않는다. 사용: npm run report */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import evidence from '../data/evidence.v1.json' with { type: 'json' }
import { ARCHETYPES, BOTTLENECK_META, ENGINE_VERSION, SCENARIO_VERSION, SECTORS, SKILL_NAMES, SYNERGY_RULES, startGame, teamMetrics } from '../src/engine'
import { cfg, setupOf } from '../tests/unit/helpers'

const J = (p: string) => JSON.parse(readFileSync(p, 'utf8'))
const GEN = '<!-- 표는 scripts/report.ts가 만든다. 글을 고치려면 그 파일을 고친 뒤 npm run report -->\n'
const n = (v: number) => v.toLocaleString('ko-KR')
type Row = { games: number; survive12: number; survive60: number; acquired: number; nonFail: number; medianDeath: number; failByYear: number[]; waveWon: number[]; minCashSurvivors: number; cashSurvivors: number; score: number; noInvestSurvivors: number; investedInsolvent: number; moneyErrors: number; endings: Record<string, number>; sector: Record<string, { nonFail: number; medianEnd: number }>; storm: { duels: number; won: number; ropes: number; held: number; stood: number; back: number; backLived: number; relics: number; ults: number; races: number } }
const HEAD = '| | 판 수 | 1년 생존 | 60개월 생존 | 인수 | 폐업하지 않음 | 폐업한 판의 중앙 개월 |\n|---|---:|---:|---:|---:|---:|---:|'
const row = (name: string, x: Row) => `| ${name} | ${n(x.games)} | ${x.survive12}% | ${x.survive60}% | ${x.acquired}% | ${x.nonFail}% | ${x.medianDeath || '없음'} |`
const END: Record<string, string> = { insolvent: '지급불능', windDown: '재기형 정리', acquired: '인수', cashflow: '현금흐름형', bootstrap: '부츠트랩', moat: '기술 해자', recurring: '반복매출', publicAx: '공공 AX 연결', research: '연구 회사', funded: '자금 의존 경고', steady: '건실한 중소기업' }
const POL: Record<string, string> = { random: '무작위', balanced: '신중', expert: '숙련', specialist: '전문가 위주', bootstrap: '무차입 자력', growth: '공격 채용', service: '용역 우선', vc: '투자 우선' }
const LEVEL: Record<string, string> = { story: '입문', normal: '표준', hard: '하드코어', nightmare: '악몽' }
const SEC = Object.fromEntries(SECTORS.map(s => [s.id, s.short]))

/* ───────── 밸런스 ───────── */
if (existsSync('docs/qa/balance.json')) {
  const b = J('docs/qa/balance.json') as { engine: string; node: string; seedsMain: number; seedsSide: number; seconds: number; target: Record<string, number[]>; main: Record<string, Row>; pairs: Record<string, { longer: number; same: number; shorter: number }>; others: Record<string, Row>; levels: Record<string, Record<string, Row>>; short: Record<string, Record<string, Row>>; capitals: Record<string, Record<string, Row>>; teams: Record<string, Row>; rich: Record<string, Row> }
  const d = J('docs/qa/diversity.json'), t = J('datasets/all-teams.json').rows as { seed: string; sector: string; teams: number; survive12: number; okEnd: number; okBy: number[]; cash12: { p10: number; mid: number; p90: number }; distinctEnd: number; withPerson: { lowest: number; highest: number } }[]
  const hit = (id: string) => { const [lo, hi] = b.target[id], v = b.main[id].survive60; return v >= lo && v <= hi ? '들어옴' : v < lo ? `**${Math.round((lo - v) * 10) / 10}%p 모자람**` : `**${Math.round((v - hi) * 10) / 10}%p 넘침**` }
  const errors = [...Object.values(b.main), ...Object.values(b.others), ...Object.values(b.teams), ...Object.values(b.rich), ...Object.values(b.levels).flatMap(x => Object.values(x)), ...Object.values(b.short).flatMap(x => Object.values(x)), ...Object.values(b.capitals).flatMap(x => Object.values(x))]
  const total = errors.reduce((a, x) => a + x.games, 0), bad = errors.reduce((a, x) => a + x.moneyErrors, 0)
  const ev = J('docs/qa/events.json') as { seeds: number; perGame: Record<string, number>; rows: { id: string; kind: string; name: string; choice: string; model: string; n: number; diff: number; dead: number; shown?: number; real?: number; win?: number | null; lose?: number | null }[]; hr: Record<string, { n: number; shown: number; real: number }>; net: { byDoubt: { doubt: number; choice: 'trust' | 'check'; model: string; n: number; shown: number; real: number; diff: number; fee: number }[]; byPerson: { id: string; name: string; model: string; n: number; fee: number; win: number | null; lose: number | null }[] }; move: Record<string, { n: number; diff: number; morale: number; quit: number }> }
  const sg = (v: number) => (v > 0 ? `+${n(v)}` : v < 0 ? `−${n(-v)}` : '0'), ids = [...new Set(ev.rows.map(r => r.id))]
  const cell = (id: string, model: string) => ev.rows.filter(r => r.id === id && r.model === model).map(r => `${r.choice} ${sg(r.diff)}${r.win != null && r.lose != null && r.kind === 'chance' ? ` (통하면 ${sg(r.win)}, 빗나가면 ${sg(r.lose)})` : ''}`).join('<br>')
  const bets = ev.rows.filter(r => r.shown !== undefined), avg = (k: 'shown' | 'real') => Math.round(bets.reduce((a, r) => a + r[k]! * r.n, 0) / bets.reduce((a, r) => a + r.n, 0))
  const KIND: Record<string, string> = { chance: '기회', blow: '악재', net: '초대장' }, group = (k: string) => ids.filter(id => ev.rows.find(r => r.id === id)!.kind === k)
  const table = (k: string) => `| | 계약으로 버는 회사 | 구독으로 버는 회사 |\n|---|---|---|\n${group(k).map(id => `| ${KIND[k]}. ${ev.rows.find(r => r.id === id)!.name} | ${cell(id, '계약')} | ${cell(id, '구독')} |`).join('\n')}`
  const doubt = (q: number, choice: string) => { const l = ev.net.byDoubt.filter(r => r.doubt === q && r.choice === choice), m = l.reduce((a, r) => a + r.n, 0), w = (f: 'real' | 'diff' | 'fee') => Math.round(l.reduce((a, r) => a + r[f] * r.n, 0) / m); return { n: m, shown: l[0].shown, real: w('real'), diff: w('diff'), fee: w('fee') } }
  const person = (id: string) => { const l = ev.net.byPerson.filter(r => r.id === id), f = (model: string) => { const r = l.find(x => x.model === model); return r ? `${r.win == null ? '없음' : sg(r.win)} / ${r.lose == null ? '없음' : sg(r.lose)}` : '없음' }; return `| ${l[0].name} | ${n(Math.round(l.reduce((a, r) => a + r.fee * r.n, 0) / l.reduce((a, r) => a + r.n, 0)))} | ${f('계약')} | ${f('구독')} |` }
  const late = (id: string) => { const v = b.main[id].failByYear.slice(2); return `${Math.min(...v)}~${Math.max(...v)}%` }
  const hot = Object.entries(d.bySector as Record<string, Record<string, number>>).flatMap(([s, r]) => Object.entries(r).map(([p, v]) => ({ s, p, v }))).filter(x => x.v >= 90)
  writeFileSync('docs/BALANCE_REPORT.md', GEN + `# 밸런스 보고서

엔진 ${b.engine}, 시나리오 ${SCENARIO_VERSION}. \`npm run balance:suite\`로 다시 만든다(이번에는 ${b.seconds}초, Node ${b.node}, 한 번에 한 작업).

**읽는 법.** 여기 숫자는 정해진 규칙으로 두는 봇의 결과다. 사람이 둔 결과가 아니고, 실제 창업 생존율도 아니다. 봇도 화면에 보이는 정보만 쓴다.

## 세 가지 봇, 시드 ${n(b.seedsMain)}개

표준 난이도, 자본 1억원. 같은 시드에는 같은 지원자와 같은 시장이 나온다. 다섯 사업을 고르게 돌렸다.

${HEAD}
${['random', 'balanced', 'expert'].map(id => row(POL[id], b.main[id])).join('\n')}

| | 60개월 생존 목표 | 결과 | 판정 |
|---|---:|---:|---|
${['random', 'balanced', 'expert'].map(id => `| ${POL[id]} | ${b.target[id][0]}~${b.target[id][1]}% | ${b.main[id].survive60}% | ${hit(id)} |`).join('\n')}

- 같은 시드로 견주면 신중 봇이 무작위 봇보다 오래 간 판이 ${b.pairs['신중 대 무작위'].longer}%, 같은 판이 ${b.pairs['신중 대 무작위'].same}%, 먼저 멈춘 판이 ${b.pairs['신중 대 무작위'].shorter}%다. 숙련 봇은 신중 봇보다 ${b.pairs['숙련 대 신중'].longer}%에서 더 오래 갔고 ${b.pairs['숙련 대 신중'].shorter}%에서는 오히려 먼저 멈췄다.
- 투자 없이 60개월을 넘긴 신중 봇은 ${b.main.balanced.noInvestSurvivors}판, 투자를 받고도 지급불능이 된 판은 세 봇을 합쳐 ${['random', 'balanced', 'expert'].reduce((a, id) => a + b.main[id].investedInsolvent, 0)}판이다.
- 전체 ${n(total)}판에서 장부 검사(전표 합계, 월 이월, 계약별 입금과 환불, 지분 합, 미지급이 남은 생존)는 어긋난 것이 ${bad}건이다.

### 무작위 봇이 목표에 못 미친 이유

무작위 봇은 사람도, 계약 답변도, 근무 방식도 주사위로 정한다. 평균 급여가 한 달 1,400만원을 넘는데 첫 해 매출은 그 절반에 못 미친다. 계약 확률, 대출, 문의 수, 적응 속도를 넉넉하게 바꿔 봐도 이 봇은 거의 움직이지 않았고 숙련 봇만 목표를 넘어섰다. 사람만 무작위로 뽑고 운영을 신중하게 하면 ${b.teams['무작위 2~4명'].nonFail}%가 폐업하지 않는다. 2.0에서는 폭풍이 더해져 1.6.0의 1.5%보다도 낮아졌다. 숫자를 맞추려고 봇을 똑똑하게 고치거나 숨은 보정을 넣지는 않았다.

## 해마다 얼마나 위험한가

그해를 시작한 판 가운데 그해에 폐업한 비율이다.

| | 1년 | 2년 | 3년 | 4년 | 5년 |
|---|---:|---:|---:|---:|---:|
${['random', 'balanced', 'expert'].map(id => `| ${POL[id]} | ${b.main[id].failByYear.map(v => `${v}%`).join(' | ')} |`).join('\n')}

1.6.0까지는 첫 두 해가 고비였다. 지금은 동아줄과 마지막 승부가 첫 해를 넘겨 주는 대신, 신중하게 두는 회사도 둘째 해부터 다섯째 해까지 해마다 열에 하나꼴로 문을 닫는다. 파도만 있던 엔진 1.4.0에서는 셋째 해부터의 폐업이 신중 봇 0.8~2.6%, 숙련 봇 0.4~1.6%였다. 기회와 악재, 인사 시즌을 넣은 1.5.0에서는 신중 봇 4.9~8.4%, 숙련 봇 1.1~3%로 올랐다. 모임과 인사이동까지 넣은 1.6.0에서는 신중 봇 3.2~5.7%, 숙련 봇 0.3~2.3%로 다시 내려갔다. 폭풍을 넣은 지금은 신중 봇 ${late('balanced')}, 숙련 봇 ${late('expert')}다. 폭풍은 해가 갈수록 세지고(다섯째 해에는 첫 해의 2.6배) 가진 돈이 많을수록 더 많이 가져가므로, 통장이 두둑해진 뒤에도 마음을 놓을 수 없다.

### 해마다 오는 파도를 넘은 비율

둘째 해부터 1월마다 큰 파도가 하나 온다. 그해에 남긴 돈(받은 돈에서 쓴 돈을 뺀 값, 대출·투자 제외)이 작년만큼 되면 넘은 것이다. 작년이 적자였다면 흑자면 된다. 그해 끝까지 온 판만 셌다.

| | 2년째 | 3년째 | 4년째 | 5년째 |
|---|---:|---:|---:|---:|
${['random', 'balanced', 'expert'].map(id => `| ${POL[id]} | ${b.main[id].waveWon.map(v => `${v}%`).join(' | ')} |`).join('\n')}

숙련 봇이 첫 파도를 덜 넘는 것은 이상한 일이 아니다. 첫 해를 잘 보내 넘어야 할 목표가 더 높다.

## 폭풍과 동아줄

해마다 한 번 석 달. 봇도 폭풍 전야에 자세를 고르고, 맞대결을 직접 겨루거나 맡기고, 비법을 고른다. 손으로 내는 점수는 봇마다 정해 둔 솜씨로 흉내 낸다(무작위 20~80, 신중 45~80에 열 번 가운데 네 번은 맡김, 숙련 62~92).

| 표준 난이도 | 맞대결(판당) | 이긴 비율 | 동아줄을 잡음(판당) | 마지막 승부까지 간 판 | 그 뒤 끝까지 살아남음 | 모은 비법 | 올해의 경주를 이김 |
|---|---:|---:|---:|---:|---:|---:|---:|
${['random', 'balanced', 'expert'].map(id => { const x = b.main[id].storm; return `| ${POL[id]} | ${x.duels}번 | ${x.won}% | ${x.held}번 | ${x.stood}% | ${x.backLived}% | ${x.relics}장 | ${x.races}% |` }).join('\n')}

| 악몽 | 맞대결(판당) | 이긴 비율 | 동아줄을 잡음(판당) | 마지막 승부까지 간 판 | 그 뒤 끝까지 살아남음 | 모은 비법 | 올해의 경주를 이김 |
|---|---:|---:|---:|---:|---:|---:|---:|
${['random', 'balanced', 'expert'].map(id => { const x = b.levels.nightmare[id].storm; return `| ${POL[id]} | ${x.duels}번 | ${x.won}% | ${x.held}번 | ${x.stood}% | ${x.stood ? `${x.backLived}%` : '없음'} | ${x.relics}장 | ${x.races}% |` }).join('\n')}

"그 뒤 끝까지 살아남음"은 마지막 승부로 돌아온 판 가운데 60개월까지 갔거나 인수된 비율이다. 벼랑에서 한 번 살아 돌아온다고 회사가 나은 것은 아니다. 그래도 되돌릴 기회는 된다.

## 기회, 악재, 모임, 인사이동, 인사 시즌

신중 봇과 숙련 봇, 시드 ${ev.seeds}개. 같은 달에 답만 바꾸고 그 뒤 열두 달을 같은 봇으로 두어, 회사가 남긴 돈이 얼마나 달라지는지 쟀다(만원). 기회와 명함은 보낸 경우를, 악재와 초대장은 마지막 답을 0으로 두었다. \`npm run events\`로 다시 만든다.

- 한 판에 기회 ${ev.perGame.chances}번(그 가운데 결과를 기다리는 답 ${ev.perGame.taken}번, 통한 것 ${ev.perGame.won}번), 악재 ${ev.perGame.blows}번, 모임 초대장 ${ev.perGame.invites}번, 스카우트 전화 ${ev.perGame.calls}번. 판이 평균 ${ev.perGame.months}개월에 끝나므로 60개월을 채운 판에서는 더 많다.
- 명함을 준 사람 ${ev.perGame.met}명 가운데 진짜와 손잡은 일이 ${ev.perGame.real}번, 확인해서 사기를 피한 일이 ${ev.perGame.scamDodged}번, 사기를 당한 일이 ${ev.perGame.scams}번이다. 숙련 봇은 수상한 것이 없거나 하나면 믿고, 둘이면 확인하고, 셋이거나 돈이 빠듯하면 거절한다. 신중 봇은 절반쯤만 그렇게 하고 나머지는 기본 답을 고른다. 사람은 이보다 더 속을 수도, 덜 속을 수도 있다.
- 7월마다 자리를 옮긴 사람이 판마다 ${ev.perGame.moved}명, 그 가운데 스스로 바란 자리로 간 사람이 ${ev.perGame.moveWished}명이다. 공고 없이 우편함에 들어온 이력서는 ${ev.perGame.walkins}장이다.
- 스카우트로 떠난 사람은 판마다 ${ev.perGame.scouted}명, 지쳐서 떠난 사람은 ${ev.perGame.quit}명이다.
- 걸어 보는 답 옆에 적힌 확률은 평균 ${avg('shown')}%, 실제로 통한 비율은 ${avg('real')}%다.
- 어느 답도 모든 회사에 가장 좋지는 않다. 평균의 차이이고, 그때의 일감과 통장에 따라 뒤집힌다.

### 기회

${table('chance')}

### 악재

${table('blow')}

### 모임에서 만난 사람

명함에는 알아낸 것 셋이 적혀 있다. 그 가운데 수상한 것의 수마다 진짜일 확률이 정해져 있고, 화면에 이 표의 '적힌 확률'을 그대로 보여 준다. 지금 몇 가지가 수상한지는 말해 주지 않는다.

| 수상한 것 | 잰 횟수 | 적힌 확률 | 실제로 진짜 | 믿었을 때 | 확인부터 했을 때 |
|---|---:|---:|---:|---:|---:|
${[0, 1, 2, 3].map(q => { const a = doubt(q, 'trust'), c = doubt(q, 'check'); return `| ${q}가지 | ${n(a.n)} | ${a.shown}% | ${a.real}% | ${sg(a.diff)} | ${sg(c.diff)} |` }).join('\n')}

수상한 것이 없거나 하나일 때는 믿는 편이, 둘이면 확인하는 편이 낫거나 비슷하고, 셋이면 믿을 까닭이 없다. 한 번에 보내는 돈은 평균 ${n(Math.round([0, 1, 2, 3].reduce((a, q) => a + doubt(q, 'trust').fee, 0) / 4))}만원이다.

| 만난 사람 | 보낸 돈 | 계약 회사가 믿었을 때 (진짜 / 사기) | 구독 회사가 믿었을 때 (진짜 / 사기) |
|---|---:|---:|---:|
${[...new Set(ev.net.byPerson.map(r => r.id))].map(person).join('\n')}

초대장에 어떻게 답하느냐는 이렇게 다르다. 끝까지 남는 답의 값에는 다음 달에 만난 사람의 결과까지 들어 있다.

${table('net')}

### 7월의 인사이동

같은 7월에 자리만 다르게 정하고 열두 달을 두었다.

| 정한 방법 | 잰 횟수 | 남긴 돈의 차이 | 열두 달 뒤 팀 의욕(평균) | 그동안 떠난 사람(평균) |
|---|---:|---:|---:|---:|
${Object.entries(ev.move).map(([k, x]) => `| ${k} | ${n(x.n)} | ${sg(x.diff)} | ${x.morale} | ${x.quit}명 |`).join('\n')}

### 11월의 인사 시즌

| 스카우트 전화를 받은 사람에게 | 화면에 적힌 떠날 확률(평균) | 실제로 떠난 비율 |
|---|---:|---:|
${(['promote', 'bonus', 'train', 'keep'] as const).map(k => `| ${{ promote: '승진', bonus: '성과급', train: '교육', keep: '그대로' }[k]} | ${ev.hr[k].shown}% | ${ev.hr[k].real}% |`).join('\n')}

## 사업별 (폐업하지 않은 비율)

| | ${SECTORS.map(s => s.short).join(' | ')} |
|---|${SECTORS.map(() => '---:').join('|')}|
${['random', 'balanced', 'expert'].map(id => `| ${POL[id]} | ${SECTORS.map(s => `${b.main[id].sector[s.id].nonFail}%`).join(' | ')} |`).join('\n')}

## 다른 운영 방식, 시드 ${b.seedsSide}개

${HEAD}
${Object.entries(b.others).map(([id, x]) => row(POL[id], x)).join('\n')}

${hot.length ? `- 90%를 넘긴 칸이 있다: ${hot.map(x => `${SEC[x.s]} × ${x.p} ${x.v}%`).join(', ')}. 같은 사업에서 다른 방식은 훨씬 낮으므로 그 사업 자체가 쉬운 것은 아니다. 소비자 사업은 세 명 팀으로 투자 없이 꾸준히 가는 길이, 공공 사업은 큰 팀으로 일을 많이 받는 길이 유난히 안전하다. 사업마다 맞는 길이 다르다는 뜻이기도 하지만, 알려진 한계로 적어 둔다.` : ''}

## 난이도와 자본, 시드 ${b.seedsSide}개

${HEAD}
${Object.entries(b.levels).flatMap(([k, v]) => Object.entries(v).map(([id, x]) => row(`${LEVEL[k]}, ${POL[id]}`, x))).join('\n')}
${Object.entries(b.capitals).flatMap(([k, v]) => Object.entries(v).map(([id, x]) => row(`${k === '3000' ? '3천만원' : k === '30000' ? '3억원' : '10억원'}, ${POL[id]}`, x))).join('\n')}

### 한 해짜리 판, 시드 ${b.seedsSide}개

열두 달 안에 폭풍이 두 번 온다. "오늘의 한 판"도 이 길이다. 자본 1억원.

| | 열두 달을 버팀 | 인수 | 폐업한 판의 중앙 개월 |
|---|---:|---:|---:|
${Object.entries(b.short).flatMap(([k, v]) => Object.entries(v).map(([id, x]) => `| ${LEVEL[k]}, ${POL[id]} | ${x.survive60}% | ${x.acquired}% | ${x.medianDeath || '없음'} |`)).join('\n')}

난이도는 자본 1억원에 맞췄다. 3천만원은 많이 어렵고, 3억원부터는 살아남기보다 얼마나 키우는지를 보는 판이다. 시작 화면에도 그렇게 적었다. 악몽은 지라고 만든 난이도다. 신중하게만 두어서는 ${b.levels.nightmare.balanced.survive60}%, 손까지 빠른 숙련 봇도 ${b.levels.nightmare.expert.survive60}%만 다섯 해를 넘긴다.

## 누구를 뽑느냐만 바꾸면 (운영은 모두 신중 봇)

${HEAD}
${Object.entries(b.teams).map(([k, x]) => row(k, x)).join('\n')}
${Object.entries(b.rich).map(([k, x]) => row(k, x)).join('\n')}

- 개발자만, 영업만, 가장 비싼 사람만 뽑는 규칙은 직무를 섞은 팀보다 못하다. 가장 싼 둘(${b.teams['가장 싼 2명'].nonFail}%)은 급여가 적어 오래 버티지만, 사업에 맞춰 뽑은 조합(${b.teams['봇이 맞춘 조합'].nonFail}%)에는 크게 못 미친다. 하나로 이기는 규칙은 없다.
- 1억원으로 열 명을 모두 뽑으면 몇 달 안에 급여를 못 준다. 자본이 다르면 이야기가 달라진다.

## 같은 이력서 열 장에서 뽑을 수 있는 375가지 팀

시드 셋 × 사업 셋, 모두 ${n(t.reduce((a, r) => a + r.teams, 0))}판. 운영은 신중 봇으로 같게 두었다. 정답 명단이 아니라, 누구를 고르느냐가 결과를 얼마나 바꾸는지 보는 표다.

| 시드 | 사업 | 1년 생존 | 폐업하지 않음 | 2명 / 3명 / 4명 | 12개월차 현금 (하위 10% / 중앙 / 상위 10%) | 서로 다른 결과 | 한 사람을 넣었을 때 가장 높은 비율 |
|---|---|---:|---:|---|---|---:|---:|
${t.map(r => `| ${r.seed} | ${SEC[r.sector]} | ${r.survive12}% | ${r.okEnd}% | ${r.okBy.join(' / ')}% | ${n(r.cash12.p10)} / ${n(r.cash12.mid)} / ${n(r.cash12.p90)} | ${r.distinctEnd}가지 | ${r.withPerson.highest}% |`).join('\n')}

어느 덱에서도 한 사람만 뽑으면 이기는 경우는 없었다. 가장 높은 값이 ${Math.max(...t.map(r => r.withPerson.highest))}%다.

## 이야기의 폭

운영 방식 일곱 × 사업 다섯 × 시드 ${d.seedsPerPolicy}개, ${n(d.games)}판.

| 본 것 | 목표 | 결과 |
|---|---:|---:|
| 다섯 번 넘게 나온 살아남은 방식 | 3 | ${d.winTypesSeen5} |
| 다섯 번 넘게 나온 폐업 유형 | 5 | ${d.failureTypesSeen5} |
| 서로 다른 원인 경로 | 10 | ${n(d.causalPaths)} |
| 끝나기 전 네 단계가 같은 것끼리 묶어, 다섯 번 넘게 나온 원인 경로 | | ${d.causalTailsSeen5} |

원인 경로는 부검의 '경과'에 나오는 일의 차례다. 처음부터 끝까지 똑같은 경로가 다섯 번 넘게 나온 것은 ${d.causalPathsSeen5}가지뿐이다. 기회, 악재, 모임이 들어가며 한 판의 경과가 길어졌기 때문이다(엔진 1.4.0에서는 16가지).

- **살아남은 방식.** ${Object.entries(d.winTypes as Record<string, number>).map(([k, v]) => `${k} ${v}`).join(', ')}
- **폐업 유형.** ${Object.entries(d.failureTypes as Record<string, number>).map(([k, v]) => `${k} ${v}`).join(', ')}
- **결말.** ${Object.entries(d.endings as Record<string, number>).map(([k, v]) => `${END[k]} ${v}`).join(', ')}

운영 방식마다 겪는 일도 다르다.

| | 폐업하지 않음 | 떠난 사람(판당) | 추가 채용(판당) | 선금 받은 계약 | 사업 전환 | 투자 받음 |
|---|---:|---:|---:|---:|---:|---:|
${Object.entries(d.byPolicy as Record<string, { nonFail: number; quitPerGame: number; laterHires: number; advanceShare: number; pivots: number; raised: number }>).map(([k, x]) => `| ${k} | ${x.nonFail}% | ${x.quitPerGame} | ${x.laterHires} | ${x.advanceShare}% | ${x.pivots}% | ${x.raised}% |`).join('\n')}

## 무엇을 바꿨나

한 번에 한두 가지만 바꾸고 앞뒤를 쟀다. 사람이나 시드에 따른 숨은 보정은 없다.

| 바꾼 것 | 왜 | 앞 → 뒤 |
|---|---|---|
| 계약 일감 계수를 약 0.84배로 | 신중 봇이 첫 납품을 끝내기 전에 멈췄다 | 신중 60개월 생존이 목표 안으로 |
| 소비자 시장 체험 유입 780 → 1,300 | 어떤 팀으로도 거의 살아남지 못했다 | 375팀 가운데 1% → 약 10% |
| 소비자 시장 크기 4,200 → 2,300명 | 살아남으면 현금이 30억원 넘게 쌓였다 | 마지막 현금 약 30억 → 20억 |
| 경쟁이 달마다 0.42 → 0.5씩 오름, 가격 압력 새로 넣음 | 셋째 해부터 위험이 없었다. 문서의 "가격 압력·차별화 소멸"도 빠져 있었다 | 신중 봇의 마지막 현금 9억 → 7억 안팎 |
| 유지관리 고객 이탈을 돌봄에 맞춤 | 서른 곳이 넘는 유지관리 수입이 거의 공짜였다 | 돌봄이 모자라면 매달 1.4% → 최대 6% 안팎 |
| 해마다 오는 파도 다섯 가지와 그해의 목표를 새로 넣음 | 독립 검수에서 "둘째 해부터 긴장이 없다"는 지적을 받았다 | 셋째 해부터도 목표를 못 넘는 해가 생김(위 표) |
| 경쟁이 24에서 0.5씩 → 14에서 0.72씩 오름 | 첫 두 해의 폐업이 몰려 있었다. 마지막 해의 경쟁은 그대로 두고 처음만 낮췄다 | 파도 세기의 순서와 함께 바꿨을 때 신중 봇의 2년째 폐업 30.9% → 24.3% (시드 200개) |
| 정책 대출의 원금을 1년 뒤 → 2년 뒤부터 갚음 | 가장 위험한 둘째 해에 원금까지 겹쳤다 | 이것만 바꿨을 때 신중 봇의 2년째 폐업 30.9% → 27.6%, 숙련 봇 15% → 12.5% (시드 200개) |
| 만들고 지키고 돌볼 사람이 없으면 고객이 더 떠남 | 구독 회사에서 모두를 내보내면 오히려 돈이 더 남았다 | 구독은 매달 최대 11%p, 유지관리는 7%p 더 떠남 |
| 기회 9건, 악재 9건, 인사 시즌을 새로 넣음 (엔진 1.5.0) | 중간중간 치고 들어오는 일과 인사 시즌이 더 있었으면 하는 요청 | 신중 봇 60개월 생존 49.7% → 40%, 숙련 봇 79.7% → 75.9%. 셋째 해부터의 위험이 생김 |
| 악재에 가만히 있는 답을 덜 좋게, 쉬는 답과 고치는 답의 값을 맞춤 | 재 보니 계약 회사에서는 세 가지 악재에 가만히 있는 답이 가장 좋았다 | 위 표 |
| 이름난 사람의 값을 시세 1.15배·계약금 반달치 → 1.1배·0.4달치 | 부른 값에 모시면 어떤 회사든 손해였다 | 팀이 셋인 회사에서 열여덟 달에 −529만 → +380만원 |
| 악재에 드는 돈을 가진 돈에도 맞춤 (가용 현금 ÷ 1억 6,000만원, 12배까지) | 세 번째 독립 검수에서 현금 2,233만원일 때 290만원, 3억 4,900만원일 때 300만원이 나와 큰 회사에는 뜻이 없었다 | 가용 현금 3억원이면 약 2배, 8억원이면 5배 |
| 급여 조정이 떠날 확률을 바꿈 (동결 +6%p, 6% 인상 −6%p) | 모두의 급여를 올려도 스카우트 전화를 받은 사람의 마음이 그대로였다 | 위 인사 시즌 표 |
| 급여 줄 돈을 건드리는 계약에는 대신 서명하지 않음 | 압축 속도가 납품비를 감당하지 못할 계약에 서명해 위기를 키웠다(세 번째 독립 검수) | 봇은 제안에 직접 답하므로 위 표에는 거의 나타나지 않는다. 사람이 압축으로 둘 때의 규칙이다 |
| 직무 12가지와 사람 300명, 모임과 명함, 7월 인사이동, 기회·악재 12건, 사건 9건을 새로 넣음 (엔진 1.6.0) | 이력서, 인사이동, 모임에서 당하는 사기, 사건을 늘려 달라는 요청 | 신중 봇 60개월 생존 40% → 49.6%, 숙련 봇 75.9% → 79.3% |
| 옮긴 사람은 하던 일의 40%만 새 자리로 옮기고, 바란 자리면 두 달 뒤부터 열 달 동안 노력 1.18배, 비운 일은 남은 사람이 나눠 맡음 | 처음 넣었을 때는 누구를 옮겨도 손해였다. 그대로 두는 것이 늘 정답이면 고를 것이 없다 | 위 인사이동 표 |
| 명함에 드는 돈을 평균 1.3배로 올리고 계약 회사가 얻는 것을 더 뚜렷하게 | 수상한 단서가 셋이어도 믿는 편이 손해가 아니었다. 드는 돈이 너무 적었다 | 위 모임 표 |
| 만들고 돌볼 사람이 없는 구독 회사는 새 고객도 덜 남음 (전환율 최대 −85%, 이탈 최대 11 → 20%p) | 다섯 번째 독립 검수에서, 직원이 모두 떠난 회사의 통장이 열다섯 달 내내 늘었다 | 30개월째에 모두 내보낸 서른 판에서 그 뒤에 남긴 돈의 평균 3억 8,751만 → 3,897만원. 사람을 두는 봇의 생존율은 거의 그대로 |
| 모임에서 볼 수상한 것의 수를 해마다 따로 뽑던 것 → 다섯 해에 고루 섞음 | 60개월 판에서 다섯 번 모두 진짜가 나와 사기를 한 번도 만나지 못했다 | 모두 나갔는데 사기꾼을 한 번도 만나지 않을 확률 4.1% → 1.3% |
| 위기 때 월말 예상의 나쁜 경우를 보통 경우보다 좋게 말하지 않음 | 입금일을 미루는 협의가 있는 달에 순서가 뒤집혔다(새 시험이 찾음) | 결산과 단추의 말이 맞음 |
| 정책 대출 재심사, 역할 자동 조정, 회복 중인 회사의 폐업 판정 완화 | 다시 일어서던 회사를 규칙이 끝냈다 | 신중·숙련 봇의 2년차 폐업 감소 |
| 해마다 오는 폭풍, 맞수와 맞대결, 비법, 동아줄, 마지막 승부, 악몽 난이도를 새로 넣음 (엔진 2.0.0) | 더 악독하게, 악재와 기회가 몰리고 살려 주고 하는 게임으로 만들어 달라는 요청 | 신중 봇 60개월 생존 49.6% → ${b.main.balanced.survive60}%, 숙련 봇 79.3% → ${b.main.expert.survive60}%. 살려 주는 장치가 있어 1년 생존은 신중 봇 90.7% → ${b.main.balanced.survive12}% |
| 폭풍의 악재가 가져가는 돈을 지난달에 쓴 돈과 가진 돈에 함께 맞춤 | 가진 돈만 보면 부자 회사가 간지러워했고, 쓴 돈만 보면 작은 회사가 한 번에 끝났다 | 한 번에 지난달에 쓴 돈의 1.2배 또는 가진 돈의 14%, 많아도 2.6배까지 |
| 폭풍 달의 악재는 무엇이든 급한 돈이 먼저 나가고, 돈으로 막는 답의 값은 3분의 1로 | 재 보니 폭풍 달에는 돈으로 막는 답이 늘 가장 나빴다(열두 달 뒤 2,000만~5,500만원 손해). 통장은 돈으로 막지 않는 한 하나도 다치지 않았다 | 위 악재 표. 돈으로 막는 답과 몸으로 때우는 답의 차이가 대개 1,000만원 안쪽으로 줄어듦 |
| 폭풍의 세기를 사업마다 따로 정함 | 같은 세기로 때리면 입금이 늦은 공공 사업에서 신중 봇이 스무 판에 한 판만 살아남았고, 소비자 사업은 거의 아프지 않았다 | 위 사업별 표. 그래도 공공이 가장 어려워 사업을 고르는 화면에 그렇게 적었다 |
| 다섯째 사람(대표 포함)부터 한 자리에 한 달 350만원, 고정비가 큰 회사는 동아줄이 덜 건져 주고 마지막 승부의 점수가 높음 | 동아줄과 마지막 승부가 첫 해의 돈 가뭄을 대신 넘겨 주자, 처음부터 네댓 명을 뽑고 계속 늘리는 봇이 거의 늘 이겼다. 이기는 길이 하나면 고를 것이 없다 | 공격 채용 봇의 60개월 생존 94.7% → ${b.others.growth.survive60}%. 신중 봇과 숙련 봇은 거의 그대로 |
| 마지막 승부를 "점수만큼 돈"에서 "넘기면 살고 모자라면 끝"으로, 맡기면 55점 → 45점 | 맡기기만 해도 늘 살아나서 벼랑이 벼랑 같지 않았다 | 신중 봇이 마지막 승부 뒤 끝까지 살아남는 비율은 위 표. 1년 생존은 무작위 봇 84.2% → ${b.main.random.survive12}% |
| 투자사가 부르는 몸값을 절반으로, 구독 한 건에 드는 모델 비용을 1.8배로, 이탈을 달마다 3%p 더함 (새 시나리오만) | 자리를 잡은 회사에는 돈이 쌓여 뒤로 갈수록 폭풍이 무섭지 않았다 | 해마다의 폐업 표에서 셋째 해부터의 위험이 1.6.0보다 커짐 |
| 역할 추천이 필요한 역할마다 절반까지는 채움 (2.0.1) | 일곱 번째 검수에서, 추천을 누르면 아무도 잘하지 못하는 보안이 0%로 비었다. 봇도 같은 추천을 쓴다 | 숙련 봇 60개월 생존 76% → 82% 안팎, 신중 봇은 오차 안(시드 200~300개) |
| 동아줄은 받을 돈을 다 받아도 못 넘길 때만 내려옴 (2.0.1) | 넘길 수 있는 달에도 돈이 밀렸다는 까닭만으로 내려와, 적힌 규칙과 달랐다 | 신중 봇 60개월 생존 48% → 40% 안팎(시드 300개) |
| 세 승부를 어렵게, 맞수의 점수 +8, 살아나는 점수 +4 (표준) (2.0.1) | 검수자가 보통 반응으로 86~100점을 내고 맞대결을 여덟 번 모두 이겼다 | 봇의 손 점수는 그대로 두고 쟀다. 맞대결에서 이기는 비율은 신중 봇 61% → ${b.main.balanced.storm.won}%, 숙련 봇 93% → ${b.main.expert.storm.won}% |
| 급한 돈 60 → 50만원, 돈으로 막는 값의 배수 35 → 30%, 한 악재의 값은 모두 같은 배수로 (2.0.1) | 값이 한도에 걸리면 두 답이 같은 금액이 되고, 걸었다가 지는 편이 바로 내는 것보다 쌌다 | 위 악재 표 |

처음 계수는 문서의 초안 값이었다. 바꾼 값은 \`data/\`에 있고 커밋마다 남아 있다.
`)
}

/* ───────── 인재 ───────── */
{
  const r = J('datasets/roster-report.json'), k = J('datasets/deck-report.json')
  const F: Record<string, string> = { dev: '개발·데이터·모델', biz: '영업·고객', ops: '운영·보안·시험', domain: '기획·현장', fin: '재무', ux: '사용성' }
  const shares = Object.entries(k.archetypeShare as Record<string, number>).sort((a, b) => b[1] - a[1])
  writeFileSync('docs/ROSTER_DIVERSITY_REPORT.md', GEN + `# 인재 다양성 보고서

\`npm run candidates\`와 \`npm run decks\`가 실제로 만들고 센 결과다.

## 900명과 9,000종 (전수 검사)

| 검사 | 결과 |
|---|---|
| 기본 인물 | ${r.core}/900명, 오류 ${r.errors}건 |
| 변형 | ${n(r.variants)}/9,000종, 오류 ${r.errors}건 |
| 서로 다른 역량 벡터 | ${r.uniqueSkillVectors} |
| 서로 다른 실적 세 문장 묶음 | ${r.uniqueStories} |
| 이력서 길이 | ${r.resumeLength.min}~${r.resumeLength.max}자, 중앙 ${r.resumeLength.median}자 (목표 350~650자) |
| 월 보상 | ${r.pay.min}~${r.pay.max}만원, 중앙 ${r.pay.median}만원 |
| 문맥 등급 | 직접 해 봄 ${n(r.grades.fit)}, 옮겨 쓸 수 있음 ${n(r.grades.transfer)}, 확인되지 않음 ${n(r.grades.unverified)} |

사람마다 실적 3개(확인 2, 주장 1), 한계, 약점, 회고, 질문과 답, 샘플 결과가 모두 있는지, 학력·나이·성별 같은 금지어가 없는지, 채워지지 않은 자리가 없는지, 변형이 현업 지식 말고 다른 역량을 건드리지 않는지도 검사한다. 하나라도 어기면 생성이 실패한다.
기본 인물 해시 \`${(r.coreSha256 as string).slice(0, 16)}…\`, 변형 해시 \`${(r.variantsSha256 as string).slice(0, 16)}…\`

## 덱 ${n(k.decks)}벌 (표본)

| 잰 것 | 결과 | 기준 |
|---|---|---|
| 서로 다른 덱 | ${n(k.uniqueDecks)} | 980 이상 |
| 구성 규칙 위반 | ${k.violations} | 0 |
| 준비된 덱으로 대신한 횟수 | ${k.fallback} | 적을수록 좋음 |
| 다시 뽑은 횟수 | 평균 ${k.resamples.mean.toFixed(2)}, 최대 ${k.resamples.max} | 20 이하 |
| 덱마다 가능한 2~4명 조합 | 최소 ${k.viable.min}, 중앙 ${k.viable.median} | 2 이상 |
| 열 명 평균 보상 | 하위 5% ${k.avgPay.p5}, 중앙 ${k.avgPay.median}, 상위 5% ${k.avgPay.p95}만원 | 250~650만원 |
| 한 번이라도 나온 사람 | ${k.peopleSeen}/${r.core} | |
| 가장 자주 나온 사람 | ${k.personMax}번 (고르면 약 ${Math.round((k.decks * 10) / r.core)}번) | |

덱 한 벌의 평균 구성: ${Object.entries(k.familyMean as Record<string, number>).map(([x, v]) => `${F[x]} ${v}명`).join(', ')}.

직무별 등장 비율(고르면 ${Math.round(1000 / ARCHETYPES.length) / 10}%): ${shares.map(([a, v]) => `${a} ${v}%`).join(', ')}.

가장 잦은 직무(${shares[0][0]})와 가장 드문 직무(${shares[shares.length - 1][0]})가 갈리는 것은 덱 규칙이 직무 무리마다 자리를 정해 두기 때문이다. 자리에 견주어 직무가 적은 무리일수록 한 직무가 자주 나온다. 함께 나오는 정도가 가장 치우친 쌍은 ${k.strongestPair.pair}로, 서로 상관없을 때의 ${k.strongestPair.lift}배다. 같은 무리에서 자리를 나눠 쓰기 때문이다.

## 셀 수 있는 조합

- 열 장에서 2~4명을 고르는 방법은 45 + 120 + 210 = 375가지다. 세 덱, 세 사업에서 모두 돌려 봤다(\`BALANCE_REPORT.md\`).
- 900명에서 열 명을 고르는 이론상 가짓수는 9.1 × 10²²이다. 큰 숫자가 재미의 증거는 아니어서 게임 화면에는 쓰지 않는다.

직무 ${ARCHETYPES.length}종의 핵심 역량: ${ARCHETYPES.map(a => `${a.name}(${a.core.map(c => SKILL_NAMES[c]).join('·')})`).join(', ')}.
`)
}

/* ───────── 조합식 ───────── */
{
  const s = startGame(cfg('REPO-0001'), setupOf()).state, m = teamMetrics(s, 1)
  const u = (x?: string) => (x ? x : '')
  writeFileSync('docs/TEAM_SYNERGY.md', GEN + `# 조합식 18종과 병목 10종

조합식은 특정 사람끼리의 궁합이 아니다. **누가 어떤 일에 얼마나 시간을 쓰는지**와 **실제로 쌓은 근거**가 조건이다. 같은 사람을 뽑아도 배분이 다르면 성립하지 않는다. 이름, 학력, 후보 번호는 조건에 없다.

상태는 넷이다. **성립**은 효과가 걸린 상태, **준비됨**은 팀은 갖췄고 실적을 기다리는 상태, **가까움**은 조건 하나가 모자란 상태, 나머지는 아직 먼 상태다. 화면에 지금 값과 필요한 값이 함께 나온다.

| | 이름 | 조건 | 효과 |
|---|---|---|---|
${SYNERGY_RULES.map(r => `| ${r.id} | ${r.name} | ${r.conds(s, m).map(c => `${c.label} ${c.need}${u(c.unit)} 이상`).join('<br>')} | ${r.effect} |`).join('\n')}

"65+ 인력"은 그 역량이 65 이상인 사람을 뜻한다. 노력 5점이 직원 한 사람의 한 달이다. 겹치는 비용 절감은 28%에서 멈춘다.

## 병목 10종

사람이 나빠서가 아니라 회사의 모양 때문에 생긴다. 상태가 풀리면 바로 사라진다. 같은 직무가 셋이어도 실제 병목이 없으면 벌점은 없다.

| | 이름 | 걸리면 | 푸는 길 |
|---|---|---|---|
${Object.entries(BOTTLENECK_META).map(([id, b]) => `| ${id} | ${b.name} | ${b.effect} | ${b.fix} |`).join('\n')}

팀 화면은 이 조합의 강점 둘, 풀지 못한 병목 둘, 월 고정비와 예상 런웨이, 분야 경험, 미확인 근거를 함께 보여 준다. 몇 점짜리 팀이라고 말하지 않는다.
`)
}

/* ───────── 근거 ───────── */
{
  const ST: Record<string, string> = { verified: '원문 확인', partial: '일부만 확인', channel: '조사 경로만 적음' }
  writeFileSync('docs/EVIDENCE.md', GEN + `# 참고한 공개 자료

확인일 ${evidence.retrievedAt}. 데이터는 \`data/evidence.v1.json\`에 있고 게임의 "계산법과 출처"에 같은 내용이 나온다. 자동으로 긁어 오지 않는다. 자료가 바뀌어도 이 판의 숫자는 그대로다.

**확인한 사실과 게임의 가정을 나눠 적었다.** 게임 속 생존율, 매출, 확률은 이 통계에 맞춘 예측이 아니다.

${evidence.entries.map(e => `## ${e.id}. ${e.title}

- **상태** ${ST[e.status]}
- **낸 곳** ${e.publisher}${e.sourceDate ? `, ${e.sourceDate}` : ''}
- **원문** ${e.sourceUrl}
- **범위** ${e.scope}
${e.observedFact ? `- **확인한 사실** ${e.observedFact}\n` : ''}- **게임에서는** ${e.gameInterpretation}
- **주의** ${e.scenarioAssumption}
`).join('\n')}
## 확인하지 못한 것

${evidence.unchecked.map(x => `- ${x}`).join('\n')}

문서가 알려 준 Stanford HAI 연구개발 장 주소는 본문이 비어 있어 같은 기관의 요약 기사로 확인했다. 세종AI연구센터 홈페이지에서는 이름 글자만 확인했고, 쓸 권리가 분명한 로고 파일을 찾지 못해 글자로만 적었다.
`)
}
console.log('보고서 네 개를 만들었습니다:', ENGINE_VERSION, SCENARIO_VERSION)
