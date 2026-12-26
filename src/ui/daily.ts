import { dailyOf, difficultyOf, weekday, type GameState } from '../engine'
import { cardData } from '../share/card'
import type { Vault } from '../state/storage'

/** 오늘의 한 판 기록. 날짜마다 첫 판과 가장 잘한 판을 이 브라우저에만 남긴다. */
export interface Mark { month: number; score: number; ok: boolean; grid: string }
export type DailyLog = Record<string, { n: number; first: Mark; best: Mark }>
const two = (v: number) => String(v).padStart(2, '0')
export const dayKey = (d: Date) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
export const DAYS = ['일', '월', '화', '수', '목', '금', '토']
export const dayName = (key: string) => { const [y, m, d] = key.split('-').map(Number); return `${m}월 ${d}일(${DAYS[weekday(y, m, d)]})` }
/** 하루씩 거슬러 올라간 날짜 */
export const back = (key: string, n: number) => { const [y, m, d] = key.split('-').map(Number); return dayKey(new Date(y, m - 1, d - n)) }

const good = (x: unknown): x is Mark => !!x && typeof x === 'object' && typeof (x as Mark).month === 'number' && typeof (x as Mark).score === 'number' && typeof (x as Mark).grid === 'string'
export function readDaily(v: Vault): DailyLog {
  const raw = v.read<unknown>('daily', {})
  if (!raw || typeof raw !== 'object') return {}
  return Object.fromEntries(Object.entries(raw as DailyLog).filter(([k, x]) => /^\d{4}-\d\d-\d\d$/.test(k) && x && good(x.first) && good(x.best)))
}
export const markOf = (s: GameState): Mark => ({ month: s.outcome!.month, score: s.outcome!.score, ok: s.outcome!.ending !== 'insolvent', grid: cardData(s, '', []).grid.map(c => ({ up: 'u', down: 'd', cris: 'c', dead: 'x', none: 'n' })[c]).join('') })
/** 끝난 판을 적는다. 예순 날까지만 남긴다. */
export function recordDaily(v: Vault, s: GameState): void {
  const day = s.config.daily
  if (!day || !s.outcome) return
  const log = readDaily(v), m = markOf(s), was = log[day]
  log[day] = was ? { n: was.n + 1, first: was.first, best: m.score > was.best.score ? m : was.best } : { n: 1, first: m, best: m }
  v.write('daily', Object.fromEntries(Object.entries(log).sort(([a], [b]) => (a < b ? 1 : -1)).slice(0, 60)))
}
/** 오늘까지 며칠째 이어서 했는가. 오늘 아직 안 했으면 어제까지를 센다. */
export function streakOf(log: DailyLog, today: string): number {
  let n = 0
  for (let k = log[today] ? 0 : 1; log[back(today, k)]; k++) n++
  return n
}
const SQ: Record<string, string> = { u: '🟦', d: '🟧', c: '🟥', x: '⬛\uFE0F', n: '⬜\uFE0F' }
/** 메신저에 붙이는 글. 어떤 결정을 했는지는 담지 않는다. */
export function dailyText(day: string, m: Mark, duels: { won: number; all: number } | null, link?: string): string {
  const row = [...m.grid].map(c => SQ[c] ?? SQ.n).join('')
  return [`RUNWAY(가칭) 오늘의 한 판, ${dayName(day)} ${difficultyOf(dailyOf(day).config.difficulty).name}`, row, `${m.ok ? '열두 달을 넘겼습니다' : `${m.month}개월 버텼습니다`}, ${m.score}점${duels?.all ? `, 맞대결 ${duels.won}승 ${duels.all - duels.won}패` : ''}`, ...(link ? [link] : [])].join('\n')
}
