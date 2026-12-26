import evidence from '../../data/evidence.v1.json' with { type: 'json' }
import { contextOf, difficultyOf, resolveCandidate, type Autopsy } from '../engine'
import { encodeChallenge } from '../state/challenge'
import type { Game } from './store'
import { endingOf, impactLine, whenOf } from './screens/End'
import { chainText } from './text'
import { causalChain } from '../engine'

const q = (x: string | number) => `"${String(x).replace(/"/g, '""')}"`
/** 수업·워크숍용 표. 고른 이유와 다음 실험은 사람이 채운다. 참가자 이름이나 평가는 넣지 않는다. */
export function worksheetCsv(g: Game, out: Autopsy | null): string {
  const s = g.state, o = s.outcome!, rows: (string | number)[][] = [['구분', '항목', '내용', '내가 고른 이유(직접 적기)']]
  const add = (...r: (string | number)[]) => rows.push([...r, ...Array(4 - r.length).fill('')])
  add('시작', '도전 코드', encodeChallenge({ seed: s.config.seed, difficulty: s.config.difficulty, capital: s.config.capital }))
  add('시작', '사업', `${contextOf(s.context).name}, ${difficultyOf(s.config.difficulty).name}, 자본 ${s.config.capital}만원`)
  for (const h of g.run.setup.hires) { const c = resolveCandidate(h.id)!; add('첫 팀', c.archetypeName, `월 ${c.salary}만원, ${c.spec}`) }
  add('결과', '결말', `${o.month}개월, ${endingOf(s).title}`)
  add('결과', '마지막 현금(만원)', o.finalCash)
  if (o.payable > 0) add('결과', '끝내 못 준 돈(만원)', o.payable, s.restricted ? `통장의 ${s.restricted}만원은 급여로 쓸 수 없는 지원금` : '')
  add('결과', '매출 합계(만원)', o.totalRevenue)
  const m = s.months.slice().sort((a, b) => Math.abs(b.opNet) - Math.abs(a.opNet))[0]
  if (m) add('가장 큰 현금 변동', `${m.month}개월차`, `${m.opNet > 0 ? '+' : ''}${m.opNet}만원 (입금 ${m.opIn}, 지급 ${m.opOut}, 대출·투자 제외)`)
  for (const c of causalChain(s)) add('일어난 일', `${c.month}개월차`, chainText(c.kind, c.p).replace(/\u2060/g, ''))
  for (const i of out?.worst ?? []) add('결과를 가른 결정', `${whenOf(i.point)} ${i.point.title}`, `내 선택: ${i.point.chosen} / 다른 길: ${i.point.alt} / 그랬다면: ${impactLine(i, s)}`)
  add('다음 실험', '무엇을 하나만 바꿔 볼까', '')
  add('다음 실험', '무엇이 달라질 것이라 보나', '')
  for (const e of evidence.entries) add('자료 출처', `${e.id} ${e.title}`, `${e.publisher} ${e.sourceUrl}`)
  add('주의', '', '모든 인물·회사·금액은 가상이며 사람의 능력을 평가하는 표가 아닙니다')
  return '\ufeff' + rows.map(r => r.map(q).join(',')).join('\n')
}
