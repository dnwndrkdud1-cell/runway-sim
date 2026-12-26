import { contextOf, difficultyOf, lastOf, wavesMet, type GameState } from '../engine'
import { encodeChallenge } from '../state/challenge'

export interface CardData {
  headline: string; sub: string; rows: [string, string][]; causes: string[]; grid: ('up' | 'down' | 'cris' | 'dead' | 'none')[]; code: string; scenario: string; good: boolean; scene: 'fly' | 'dark' | 'close' | 'sold'; months: number
}
export type CardSize = 'post' | 'story' | 'wide'
export const SIZES: Record<CardSize, { w: number; h: number; name: string }> = { post: { w: 1080, h: 1350, name: '게시물' }, story: { w: 1080, h: 1920, name: '스토리' }, wide: { w: 1200, h: 630, name: '링크' } }

const man = (v: number) => {
  const a = Math.abs(Math.round(v)), e = Math.floor(a / 10000), m = a % 10000
  return `${v < 0 ? '−' : ''}${e ? `${e.toLocaleString('ko-KR')}억${m ? ` ${m.toLocaleString('ko-KR')}만` : ''}` : `${m.toLocaleString('ko-KR')}만`}원`
}
const brief = (v: number) => (v >= 10000 ? `${(v / 10000).toFixed(1).replace(/\.0$/, '')}억` : `${v.toLocaleString('ko-KR')}만`)

/** 카드에 들어가는 모든 값은 엔진 결산에서만 온다. 이름, 회사 이름, 이력서, 거래처는 넣지 않는다. */
export function cardData(s: GameState, title: string, causes: string[]): CardData {
  const o = s.outcome!, dead = o.ending === 'insolvent'
  const cap = brief(s.config.capital), v = o.valuation, len = lastOf(s.config), won = s.duels.filter(d => d.won).length
  return {
    headline: dead || o.ending === 'windDown' ? `현금 ${cap}으로 ${o.month}개월 버텼습니다.` : o.ending === 'acquired' ? `${o.month}개월, 회사를 넘겼습니다.` : `현금 ${cap}으로 ${len}개월을 넘겼습니다.`,
    sub: title,
    rows: [
      [o.payable > 0 && s.restricted > 0 ? '마지막 현금(지원금 포함)' : '마지막 현금', man(o.finalCash)], ['매출 합계', man(o.totalRevenue)],
      s.duels.length ? ['맞수와의 맞대결', `${won}승 ${s.duels.length - won}패`] : wavesMet(s).met ? ['넘은 파도', `${wavesMet(s).met}번 가운데 ${wavesMet(s).won}번`] : o.raised > 0 ? ['외부 투자', man(o.raised)] : ['외부 투자', s.config.capital === 100000 ? '시작 투자만' : '0원'],
      ['추정가치(통장 빼고)', v.na ? '산정 불가' : `${brief(v.evLow)}~${brief(v.evHigh)}원`],
    ],
    causes: causes.slice(0, 2),
    grid: Array.from({ length: len }, (_, i) => { const m = s.months[i]; return !m ? 'none' : i === s.turn - 1 && dead ? 'dead' : m.payable > 0 ? 'cris' : m.opNet >= 0 ? 'up' : 'down' }),
    code: encodeChallenge({ seed: s.config.seed, difficulty: s.config.difficulty, capital: s.config.capital, ...(len === 12 ? { months: 12 as const } : {}) }),
    scenario: `${contextOf(s.context).name}, ${difficultyOf(s.config.difficulty).name}${s.config.tutorial ? ', 연습판' : ''}`, good: !dead,
    scene: dead ? 'dark' : o.ending === 'windDown' ? 'close' : o.ending === 'acquired' ? 'sold' : 'fly', months: o.month,
  }
}

const SQ = { up: '🟦', down: '🟧', cris: '🟥', dead: '⬛\uFE0F', none: '⬜\uFE0F' }
export function cardText(d: CardData, link?: string): string {
  const g = Array.from({ length: Math.ceil(d.grid.length / 12) }, (_, y) => d.grid.slice(y * 12, y * 12 + 12).map(c => SQ[c]).join('')).join('\n')
  return [`RUNWAY(가칭) 가상 창업 게임 결과`, `${d.headline} ${d.sub}`, g, d.rows.slice(0, 2).map(r => `${r[0]} ${r[1]}`).join(', '), ...(d.causes.length ? [`갈림길: ${d.causes.join(' / ')}`] : []), `같은 이력서 10장, 같은 시장으로 도전: ${d.code}`, ...(link ? [link] : [])].join('\n')
}

