import type { Driver, GameState, LogEntry } from './types'

export function log(s: GameState, t: number, kind: string, tone: LogEntry['tone'], p: Record<string, string | number> = {}, x: { cash?: number; ref?: string; cause?: string } = {}) {
  s.log.push({ id: s.log.length + 1, month: t, kind, tone, p, ...x })
}
export function drivers(s: GameState, key: string, list: (Driver | false | null | undefined)[]) {
  s.drivers[key] = list.filter((d): d is Driver => !!d && Math.abs(d.value) >= 0.05).map(d => ({ ...d, value: Math.round(d.value * 10) / 10 }))
}
