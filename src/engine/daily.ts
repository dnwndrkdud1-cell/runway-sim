import { SECTORS } from './data'
import { u } from './rng'
import type { DifficultyId, GameConfig, SectorId } from './types'
import { SCENARIO_VERSION } from './version'

/** 일요일부터 토요일까지. 토요일은 악몽이다. */
const WEEK: DifficultyId[] = ['normal', 'normal', 'normal', 'hard', 'normal', 'hard', 'nightmare']
/** 요일(일요일이 0). 기기의 시계를 부르지 않고 날짜 숫자로만 셈한다. */
export function weekday(y: number, m: number, d: number): number {
  const a = m < 3 ? y - 1 : y, t = [0, 3, 2, 5, 0, 3, 5, 1, 4, 6, 2, 4]
  return (a + Math.floor(a / 4) - Math.floor(a / 100) + Math.floor(a / 400) + t[m - 1] + d) % 7
}
/** 오늘의 한 판: 날짜 하나가 시드, 업종, 난이도를 모두 정한다. 서버 없이도 같은 날에는 누구나 같은 판을 만난다. */
export function dailyOf(date: string): { config: GameConfig; sector: SectorId; context: number; day: number } {
  const [y, m, d] = date.split('-').map(Number), seed = `DAY-${date.replace(/-/g, '')}`, day = weekday(y, m, d)
  const sec = SECTORS[Math.floor(u(seed, 'daily', 'sector') * SECTORS.length)]
  return { config: { scenarioVersion: SCENARIO_VERSION, seed, difficulty: WEEK[day], capital: 10000, months: 12, daily: date }, sector: sec.id, context: sec.contexts[Math.floor(u(seed, 'daily', 'context') * sec.contexts.length)], day }
}
