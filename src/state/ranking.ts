import copy from '../../data/copy.ko.json' with { type: 'json' }
import { DIFFICULTIES, SECTORS } from '../engine/data'
import type { DifficultyId, EndingId, GameConfig, GameState, SectorId } from '../engine/types'
import { initialInvestmentOnly } from '../engine/outcome'
import type { Kv } from './storage'

const KEY = 'runway.ranking.v1'
const LIMIT = 10
export type Mode = 'long' | 'short' | 'daily'
export const modeOf = (c: GameConfig): Mode => c.daily ? 'daily' : c.months === 12 ? 'short' : 'long'

export interface Result {
  id: string
  engine: string
  scenario: string
  mode: Mode
  difficulty: DifficultyId
  sector: SectorId
  score: number
  month: number
  ending: EndingId
  initialOnly?: true
}

const version = (x: unknown) => typeof x === 'string' && /^[a-zA-Z0-9._-]{1,40}$/.test(x)
/** 저장소에서 읽은 값은 범위와 목록을 확인하고 필요한 항목만 남긴다. */
function parse(x: unknown): Result | null {
  if (!x || typeof x !== 'object') return null
  const { id, engine, scenario, mode, difficulty, sector, score, month, ending, initialOnly } = x as Result
  if (typeof id !== 'string' || !/^[A-Za-z0-9@:+_-]{1,40}$/.test(id) || !version(engine) || !version(scenario)) return null
  if (!['long', 'short', 'daily'].includes(mode) || !DIFFICULTIES.some(d => d.id === difficulty) || !SECTORS.some(s => s.id === sector)) return null
  if (!Number.isInteger(score) || score < 0 || score > 1000 || !Number.isInteger(month) || month < 1 || month > (mode === 'long' ? 60 : 12)) return null
  if (typeof ending !== 'string' || !Object.hasOwn(copy.ending, ending)) return null
  return { id, engine, scenario, mode, difficulty, sector, score, month, ending, ...(ending === 'bootstrap' && initialOnly === true ? { initialOnly: true } : {}) }
}

/** 동점이면 오래 버틴 판, 그마저 같으면 먼저 기록한 판이 앞선다. 정렬은 안정 정렬이다. */
function best(rows: Result[]): Result[] {
  const seen = new Set<string>(), counts = new Map<string, number>()
  return rows.sort((a, b) => b.score - a.score || b.month - a.month).filter(row => {
    if (seen.has(row.id)) return false
    seen.add(row.id)
    const group = row.mode + row.difficulty, n = counts.get(group) ?? 0
    if (n >= LIMIT) return false
    counts.set(group, n + 1)
    return true
  })
}
export const topTen = (rows: Result[], mode: Mode, level: DifficultyId | 'all') =>
  rows.filter(r => r.mode === mode && (level === 'all' || r.difficulty === level)).slice(0, LIMIT)

export class Ranking {
  failedId?: string
  constructor(private kv: Kv) {}

  private read(): Result[] {
    const raw = this.kv.getItem(KEY)
    if (!raw || raw.length > 65536) return []
    let rows: unknown
    try { rows = JSON.parse(raw) } catch { return [] }
    return Array.isArray(rows) ? best(rows.map(parse).filter(r => r !== null)) : []
  }

  list(): Result[] {
    try { return this.read() } catch { return [] }
  }

  /** 월말 결산에서만 부른다. 지난 기록이나 가져온 파일을 열 때는 점수를 추가하지 않는다. */
  record(id: string, s: GameState) {
    const o = s.outcome
    if (s.phase !== 'ended' || !o || s.turn !== o.month || s.config.tutorial) return
    const row = parse({ id, engine: s.engineVersion, scenario: s.scenarioVersion, mode: modeOf(s.config), difficulty: s.config.difficulty, sector: s.sector, score: o.score, month: o.month, ending: o.ending, initialOnly: initialInvestmentOnly(s) })
    if (!row) return
    try {
      const rows = this.read()
      if (rows.some(r => r.id === id)) return
      const next = best([...rows, row])
      if (next.includes(row)) this.kv.setItem(KEY, JSON.stringify(next))
      this.failedId = undefined
    } catch { this.failedId = id }
  }

  clear(): boolean {
    try {
      this.kv.removeItem(KEY)
      this.failedId = undefined
      return true
    } catch { return false }
  }
}
