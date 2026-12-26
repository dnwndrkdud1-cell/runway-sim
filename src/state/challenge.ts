import { GOVERNANCE_SCENARIO } from '../engine/version'
import { SCENARIO } from '../engine/data'
import { normalizeSeed } from '../engine/rng'
import type { DifficultyId } from '../engine/types'

/** 도전 코드: 시드·시나리오 판·난이도·초기 자금만 담는다. 이력서나 개인 정보는 들어가지 않는다. */
export interface Challenge { scenarioVersion?: string; seed: string; difficulty: DifficultyId; capital: number; /** 열두 달짜리 판이면 코드 끝에 Y가 붙는다 */ months?: 12 }
const BOARD = 5
const SCN = 4 // 시장 경로가 달라지면 올린다 (1판: 경쟁이 더 느리게 오르던 판, 2판: 모임과 인사이동이 없던 판, 3판: 폭풍이 없던 판)
const D: Record<string, DifficultyId> = { S: 'story', N: 'normal', H: 'hard', X: 'nightmare' }

export function encodeChallenge(c: Challenge): string {
  const d = Object.keys(D).find(k => D[k] === c.difficulty) ?? 'N'
  const cap = SCENARIO.capitals.findIndex(x => x.id === c.capital)
  return `R${c.scenarioVersion === GOVERNANCE_SCENARIO ? BOARD : SCN}-${c.seed}-${d}${Math.max(0, cap)}${c.months ? 'Y' : ''}`
}

export function decodeChallenge(raw: string): { ok: true; value: Challenge } | { ok: false; why: string } {
  const text = decodeSafe(raw).trim().replace(/^.*#/, '').replace(/^s=/i, '').toUpperCase()
  if (text.length > 40) return { ok: false, why: '코드가 너무 깁니다' }
  const m = /^R(\d{1,2})-([A-Z0-9-]{4,16})-([SNHX])([0-3])(Y?)$/.exec(text)
  if (!m) return { ok: false, why: `도전 코드 모양이 아닙니다. 예: R${SCN}-K7QD-2M9X-N1` }
  if (![SCN, BOARD].includes(Number(m[1]))) return { ok: false, why: `시나리오 ${m[1]}판 코드입니다. 이 게임은 ${SCN}판과 ${BOARD}판을 읽습니다` }
  const seed = normalizeSeed(m[2])
  if (!seed) return { ok: false, why: '시드에 쓸 수 없는 글자가 있습니다' }
  return { ok: true, value: { ...(Number(m[1]) === BOARD ? { scenarioVersion: GOVERNANCE_SCENARIO } : {}), seed, difficulty: D[m[3]], capital: SCENARIO.capitals[Number(m[4])].id, ...(m[5] ? { months: 12 as const } : {}) } }
}
const decodeSafe = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

/** ISO 주차 기준 주간 시드. 보는 사람의 시간대에 따라 달라지지 않도록 UTC로 센다. */
export function weeklySeed(now: Date): { week: number; year: number; seed: string } {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
  const day = d.getUTCDay() || 7
  d.setUTCDate(d.getUTCDate() + 4 - day)
  const start = Date.UTC(d.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((d.getTime() - start) / 86400000 + 1) / 7)
  const list = SCENARIO.weekly
  return { week, year: d.getUTCFullYear(), seed: list[(week - 1 + d.getUTCFullYear()) % list.length] }
}
