import { COEF, difficultyOf } from './data'
import { clamp } from './rng'
import { bonusOf, type TeamBonus } from './synergy'
import { teamMetrics, validAlloc, type TeamMetrics } from './team'
import type { GameState, MonthPlan, Person } from './types'
import { traction } from './valuation'

/** 확률을 셈할 때 보는 회사 */
export interface Odds { s: GameState; m: TeamMetrics; b: TeamBonus }

/**
 * 화면에 적힌 확률 그대로 굴리기 위해, 이번 달에 함께 고른 다른 답과 인사이동, 서로 돕기, 새 비법이 회사를 바꾸기 전의 모습을 본다.
 * 손으로 정한 역할 배분과 일하는 방식은 고른 대로 넣는다. 화면과 엔진이 같은 함수를 부른다.
 */
export function oddsNow(prev: GameState, plan: Partial<MonthPlan> = {}): Odds {
  const re = (p: Person): Person => { const a = plan.alloc?.[p.id]; return validAlloc(a) ? { ...p, alloc: a } : p }
  const s = { ...prev, founder: re(prev.founder), staff: prev.staff.map(re), policies: { ...prev.policies, workMode: plan.workMode ?? 'normal' as const } }
  return { s, m: teamMetrics(s), b: bonusOf(prev.activeSynergies) }
}

/** 정책자금 대출 심사에 붙을 확률. 문서화와 재무, 지난 열두 달 매출을 본다. */
export function loanOdds(s: GameState, finCov: number): number {
  const n = s.loans.filter(l => l.id.startsWith('loan')).length, ttm = s.months.slice(-12).reduce((a, m) => a + m.revenue, 0)
  return clamp(COEF.loan.prob + difficultyOf(s.config.difficulty).loanProb + 0.2 * ((s.docs - 20) / 60) + 0.14 * (finCov / 100) - 0.12 * n + (n > 0 ? clamp(ttm / 60000, 0, 0.3) : 0), 0.15, 0.95)
}
/** 투자사가 조건을 내밀 확률 */
export const pitchOdds = (s: GameState): number => clamp(0.1 + 0.62 * traction(s) + 0.24 * ((s.market.funding - 40) / 60) + 0.1 * (s.docs / 100), 0.04, 0.9)
