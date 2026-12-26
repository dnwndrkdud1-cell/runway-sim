/** 같은 이력서 10장에서 2~4명을 뽑는 375가지를 모두 돌려 본다. 월 운영은 신중 봇으로 똑같이 둔다. */
import { writeFileSync } from 'node:fs'
import { SCENARIO_VERSION, SCENARIO, backlogOf, dealDeck, estimateSkills, founderSkills, receivableOf, resolveCandidate, startGame, suggestAlloc, tick, type GameConfig, type GameState, type SectorId, type SetupPlan, type SkillVec } from '../src/engine'
import { policyMonth, policySetup } from '../src/engine/policies'
const seeds = (process.argv[2] ?? 'DAWN-1001,WEEK-A7Q2,WEEK-F9H3').split(','), sectors = (process.argv[3] ?? 'b2b,gov,consumer').split(',') as SectorId[]
const out: Record<string, unknown>[] = []
for (const seed of seeds) for (const sector of sectors) {
  const config: GameConfig = { scenarioVersion: SCENARIO_VERSION, seed, difficulty: 'normal', capital: 10000 }
  const base = policySetup('balanced', config, sector), deck = dealDeck(config, base.context).ids
  const f = founderSkills(SCENARIO.founderBase as SkillVec, base.founderPoints, 85)
  const rows: { ids: string[]; pay: number; m12: number; cash12: number; work12: number; end: number; ok: boolean; ending: string; first: number }[] = []
  let ref: GameState | null = null
  const rec = (start: number, cur: string[]) => {
    if (cur.length >= 2) {
      const setup: SetupPlan = { ...base, hires: cur.map(id => ({ id, offer: 'standard' as const })), alloc: suggestAlloc({ sector }, [{ id: 'founder', founder: true, skills: f }, ...cur.map(id => ({ id, founder: false, skills: estimateSkills(seed, id, 0) }))]) }
      let { state: s } = startGame(config, setup), at12: GameState | null = null
      while (s.phase !== 'ended') { s = tick(s, policyMonth('balanced', s)); if (s.turn === 12) at12 = s }
      ref ??= s
      const x = at12 ?? s
      rows.push({ ids: cur.slice(), pay: cur.reduce((a, id) => a + resolveCandidate(id)!.salary, 0), m12: Number(s.turn > 12 || (s.turn === 12 && s.outcome!.ending !== 'insolvent')), cash12: at12 ? x.cash : 0, work12: at12 ? receivableOf(x) + backlogOf(x) : 0, end: s.turn, ok: s.outcome!.ending !== 'insolvent', ending: s.outcome!.ending, first: 0 })
    }
    if (cur.length < 4) for (let i = start; i < deck.length; i++) rec(i + 1, [...cur, deck[i]])
  }
  rec(0, [])
  const pct = (l: typeof rows, k: (r: (typeof rows)[number]) => boolean) => Math.round((100 * l.filter(k).length) / Math.max(1, l.length))
  const by = (n: number) => rows.filter(r => r.ids.length === n)
  const cash = rows.filter(r => r.m12).map(r => r.cash12).sort((a, b) => a - b)
  const uses = Object.fromEntries(deck.map(d => [d, pct(rows.filter(r => r.ids.includes(d)), r => r.ok)]))
  const row = {
    seed, sector, teams: rows.length, survive12: pct(rows, r => !!r.m12), survive12by: [2, 3, 4].map(n => pct(by(n), r => !!r.m12)), okEnd: pct(rows, r => r.ok), okBy: [2, 3, 4].map(n => pct(by(n), r => r.ok)),
    cash12: { p10: cash[Math.floor(cash.length * 0.1)] ?? 0, mid: cash[cash.length >> 1] ?? 0, p90: cash[Math.floor(cash.length * 0.9)] ?? 0 }, distinctEnd: new Set(rows.map(r => `${r.ending}/${r.end}/${r.cash12}`)).size, endings: Object.fromEntries([...new Set(rows.map(r => r.ending))].map(e => [e, rows.filter(r => r.ending === e).length])),
    // 한 사람만 있으면 이기는 덱인지: 그 사람이 든 팀의 비폐업률
    withPerson: { lowest: Math.min(...Object.values(uses)), highest: Math.max(...Object.values(uses)) },
  }
  out.push(row)
  console.log(JSON.stringify(row))
}
writeFileSync('datasets/all-teams.json', JSON.stringify({ note: '같은 덱 375팀 전수, 월 운영은 신중 봇. 정답 목록이 아니라 조합에 따라 결과가 얼마나 달라지는지 보는 자료', rows: out }, null, 1) + '\n')
