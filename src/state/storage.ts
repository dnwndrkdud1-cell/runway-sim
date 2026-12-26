import { Ranking } from './ranking'
import { decodeSave, encodeSave, type Decoded, type SaveFile } from './save'

/** 브라우저 저장소가 막혀 있어도 게임은 돌아가야 한다. 그때는 이 창이 열려 있는 동안만 기억한다. */
export interface Kv { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void }
class Memory implements Kv {
  private m = new Map<string, string>()
  getItem(k: string) { return this.m.get(k) ?? null }
  setItem(k: string, v: string) { this.m.set(k, v) }
  removeItem(k: string) { this.m.delete(k) }
}
export function openKv(): { kv: Kv; durable: boolean } {
  try {
    const s = window.localStorage
    const k = 'runway.probe'
    s.setItem(k, '1')
    s.removeItem(k)
    return { kv: s, durable: true }
  } catch { return { kv: new Memory(), durable: false } }
}

export interface SlotInfo { id: string; name: string; turn: number; ending?: string; score?: number; seed: string; sector: string; capital: number; difficulty: string; savedAt: string; parent?: SaveFile['parent'] }
const INDEX = 'runway.index', CUR = 'runway.current'
const key = (id: string) => `runway.save.${id}`
export const MAX_SLOTS = 24
/** 저장한 판 말고 적어 두는 것들. played는 이번 달에 이미 겨룬 점수, daily는 오늘의 한 판 기록 */
export type Note = 'codex' | 'prefs' | 'draft' | 'played' | 'daily'

export class Vault {
  readonly ranking: Ranking
  constructor(public kv: Kv) { this.ranking = new Ranking(kv) }
  private json<T>(k: string, or: T): T { try { const v = this.kv.getItem(k); return v ? (JSON.parse(v) as T) : or } catch { return or } }
  list(): SlotInfo[] { const l = this.json<SlotInfo[]>(INDEX, []); return Array.isArray(l) ? l : [] }
  /** 저장을 다 풀지 않고 어떤 규칙의 판인지만 읽는다 */
  rules(id: string): { scenarioVersion?: string; tutorial?: boolean } { try { const t = this.kv.getItem(key(id)) ?? ''; return { scenarioVersion: /"scenario":"([^"]{1,40})"/.exec(t)?.[1], tutorial: /"tutorial":true/.test(t) } } catch { return {} } }
  current(): string | null { try { return this.kv.getItem(CUR) } catch { return null } }
  setCurrent(id: string | null) { try { if (id) this.kv.setItem(CUR, id); else this.kv.removeItem(CUR) } catch { /* 저장 불가 */ } }

  /** 임시 칸에 먼저 쓰고 다시 읽어 확인한 뒤, 이전 저장을 백업으로 돌리고 바꿔 끼운다. */
  put(s: SaveFile, extra: { score?: number } = {}): boolean {
    const text = encodeSave(s), k = key(s.id)
    try {
      this.kv.setItem(k + '.tmp', text)
      if (this.kv.getItem(k + '.tmp') !== text) throw new Error('verify')
      const old = this.kv.getItem(k)
      if (old) this.kv.setItem(k + '.bak', old)
      this.kv.setItem(k, text)
      this.kv.removeItem(k + '.tmp')
      const info: SlotInfo = { id: s.id, name: s.run.setup.companyName, turn: s.turn, ending: s.ending, score: extra.score, seed: s.run.config.seed, sector: s.run.setup.sector, capital: s.run.config.capital, difficulty: s.run.config.difficulty, savedAt: s.savedAt, parent: s.parent }
      const rest = this.list().filter(x => x.id !== s.id)
      const next = [info, ...rest]
      for (const x of next.slice(MAX_SLOTS)) this.drop(x.id)
      this.kv.setItem(INDEX, JSON.stringify(next.slice(0, MAX_SLOTS)))
      return true
    } catch {
      try { this.kv.removeItem(k + '.tmp') } catch { /* 무시 */ }
      return false
    }
  }
  /** 본 저장이 깨졌으면 백업으로 되돌린다. */
  get(id: string): Decoded & { restored?: boolean } {
    const main = this.kv.getItem(key(id))
    const a: Decoded = main ? decodeSave(main) : { ok: false, why: '저장이 없습니다' }
    if (a.ok) return a
    const bak = this.kv.getItem(key(id) + '.bak') ?? this.kv.getItem(key(id) + '.tmp')
    const b = bak ? decodeSave(bak) : null
    return b?.ok ? { ...b, restored: true } : a
  }
  private drop(id: string) { for (const s of ['', '.bak', '.tmp']) this.kv.removeItem(key(id) + s) }
  remove(id: string) {
    this.drop(id)
    this.kv.setItem(INDEX, JSON.stringify(this.list().filter(x => x.id !== id)))
    if (this.current() === id) this.setCurrent(null)
  }
  wipe() {
    this.ranking.clear()
    for (const x of this.list()) this.drop(x.id)
    for (const k of [INDEX, CUR, 'runway.codex', 'runway.prefs', 'runway.draft', 'runway.played', 'runway.daily']) this.kv.removeItem(k)
  }
  read<T>(k: Note, or: T): T { return this.json(`runway.${k}`, or) }
  write(k: Note, v: unknown) { try { if (v === null) this.kv.removeItem(`runway.${k}`); else this.kv.setItem(`runway.${k}`, JSON.stringify(v)) } catch { /* 저장 불가 */ } }
}
