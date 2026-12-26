/** 밸런스 시뮬레이션: 고정 시드 × 정책.
 *  사용: npx tsx scripts/balance.ts [시드 수] [정책,…] [자본금] [난이도]      표만 본다
 *        npx tsx scripts/balance.ts suite [본 시드 수=1000] [곁 시드 수=300]   전체를 돌려 docs/qa/balance.json에 남긴다 */
import { writeFileSync } from 'node:fs'
import { ENGINE_VERSION, ROPE, SCENARIO, SCENARIO_VERSION, SECTORS, estimateSkills, dealDeck, founderSkills, resolveCandidate, roleSkill, seedFromNumber, startGame, suggestAlloc, tick, type GameConfig, type GameState, type MonthPlan, type SectorId, type SetupPlan, type SkillVec } from '../src/engine'
import { POLICY_NAMES, policyMonth, policySetup, sectorForSeed, type PolicyId } from '../src/engine/policies'
import { ledgerProblems } from '../tests/unit/helpers'

type Diff = GameConfig['difficulty']
const med = (a: number[]) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0)
const pct = (a: number, b: number) => (b ? Math.round((1000 * a) / b) / 10 : 0)
const conf = (i: number, difficulty: Diff = 'normal', capital = 10000, months?: 12): GameConfig => ({ scenarioVersion: SCENARIO_VERSION, seed: seedFromNumber(i), difficulty, capital, ...(months ? { months } : {}) })
const run = (config: GameConfig, setup: SetupPlan, month: (s: GameState) => MonthPlan) => { let { state: s } = startGame(config, setup); while (s.phase !== 'ended') s = tick(s, month(s)); return s }
export const play = (id: PolicyId, i: number, difficulty: Diff = 'normal', capital = 10000, months?: 12) => run(conf(i, difficulty, capital, months), policySetup(id, conf(i, difficulty, capital, months), sectorForSeed(i)), s => policyMonth(id, s))
const failed = (s: GameState) => s.outcome!.ending === 'insolvent'

/** 표에 쓰는 것만 남긴다. 상태를 통째로 들고 있으면 천 판에서 메모리가 모자란다 */
export interface Digest {
  turn: number; dead: boolean; full: boolean; ending: string; sector: SectorId; raised: number; minCash: number; cash: number; lastYear: number; score: number; errors: number
  waves: { month: number; ok: boolean }[]
  storm: { duels: number; won: number; ropes: number; held: number; stood: number; back: number; relics: number; ults: number; races: number; raced: number }
}
export function digest(s: GameState): Digest {
  const f = s.flags, dead = failed(s), stands = s.log.filter(l => l.kind === 'stand')
  return {
    turn: s.turn, dead, full: s.turn >= (s.config.months ?? 60) && !dead, ending: s.outcome!.ending, sector: s.sector, raised: s.funding.raised, minCash: s.minCash, cash: s.cash, lastYear: s.outcome!.lastYearRevenue, score: s.outcome!.score, errors: ledgerProblems(s).length,
    waves: s.milestones.flatMap(x => { const w = x.answers.find(a => a.key === 'wave'); return w ? [{ month: x.month, ok: w.ok }] : [] }),
    storm: {
      duels: s.duels.length, won: s.duels.filter(d => d.won).length, ropes: s.eventHistory.filter(e => e.id === ROPE.id).length, held: f.ropes ?? 0,
      stood: stands.length, back: stands.filter(l => !(dead && l.month === s.turn)).length,
      relics: s.relics.length, ults: f.ults ?? 0, races: f.races ?? 0, raced: Math.floor(s.turn / 12),
    },
  }
}
const mean = (rs: Digest[], f: (d: Digest) => number, digits = 1) => { const k = 10 ** digits; return rs.length ? Math.round((k * rs.reduce((a, d) => a + f(d), 0)) / rs.length) / k : 0 }
export function summarize(rs: Digest[]) {
  const N = rs.length, dead = rs.filter(d => d.dead), lived = rs.filter(d => d.full), ends: Record<string, number> = {}, sum = (f: (d: Digest) => number) => rs.reduce((a, d) => a + f(d), 0)
  for (const d of rs) ends[d.ending] = (ends[d.ending] ?? 0) + 1
  const sector = Object.fromEntries(SECTORS.map(x => { const g = rs.filter(d => d.sector === x.id); return [x.id, { games: g.length, nonFail: pct(g.filter(d => !d.dead).length, g.length), medianEnd: med(g.map(d => d.turn)) }] }))
  const yearly = [0, 1, 2, 3, 4].map(y => { const at = rs.filter(d => d.turn > y * 12); return pct(at.filter(d => d.dead && d.turn <= y * 12 + 12).length, at.length) })
  // 파도를 넘은 비율: 그해 말까지 온 판 가운데 작년만큼 돈을 남긴 판
  const waveWon = [24, 36, 48, 60].map(m => { const at = rs.flatMap(d => d.waves.filter(x => x.month === m)); return pct(at.filter(x => x.ok).length, at.length) })
  return {
    games: N, survive12: pct(rs.filter(d => d.turn > 12 || (d.turn === 12 && !d.dead)).length, N), survive60: pct(lived.length, N), acquired: pct(ends.acquired ?? 0, N), nonFail: pct(N - dead.length, N), medianDeath: med(dead.map(d => d.turn)), failByYear: yearly, waveWon,
    minCashSurvivors: med(lived.map(d => d.minCash)), cashSurvivors: med(lived.map(d => d.cash)), lastYearRevenue: med(lived.map(d => d.lastYear)), score: med(rs.map(d => d.score)),
    noInvestSurvivors: lived.filter(d => d.raised === 0).length, investedInsolvent: dead.filter(d => d.raised > 0).length, moneyErrors: sum(d => d.errors), endings: ends, sector,
    storm: {
      duels: mean(rs, d => d.storm.duels), won: pct(sum(d => d.storm.won), sum(d => d.storm.duels)), ropes: mean(rs, d => d.storm.ropes, 2), held: mean(rs, d => d.storm.held, 2),
      stood: pct(rs.filter(d => d.storm.stood > 0).length, N), back: pct(sum(d => d.storm.back), sum(d => d.storm.stood)), backLived: pct(rs.filter(d => d.storm.back > 0 && !d.dead).length, rs.filter(d => d.storm.back > 0).length),
      relics: mean(rs, d => d.storm.relics), ults: mean(rs, d => d.storm.ults), races: pct(sum(d => d.storm.races), sum(d => d.storm.raced)),
    },
  }
}
const line = (name: string, x: ReturnType<typeof summarize>) => console.log(name.padEnd(18), `1년 ${x.survive12}%  60개월 ${x.survive60}%  인수 ${x.acquired}%  비폐업 ${x.nonFail}%  폐업 중앙 ${x.medianDeath}개월  해마다 ${x.failByYear.join('/')}  파도 ${x.waveWon.join('/')}  장부오류 ${x.moneyErrors}  ` + Object.entries(x.sector).map(([k, v]) => `${k} ${v.nonFail}`).join(' '))

/* ───────── 팀을 뽑는 기준만 바꾸기 (월 운영은 신중 봇) ───────── */
type Pick = (deck: string[], c: GameConfig, s: SectorId) => string[]
const pay = (x: string) => resolveCandidate(x)!.salary, fam = (x: string) => resolveCandidate(x)!.family
const by = (d: string[], f: (x: string) => number) => d.slice().sort((a, b) => f(b) - f(a))
const est = (c: GameConfig, s: SectorId, role: Parameters<typeof roleSkill>[2]) => (x: string) => roleSkill(estimateSkills(c.seed, x, 0), s, role)
const TEAMS: Record<string, Pick> = {
  '봇이 맞춘 조합': (_, c, s) => policySetup('balanced', c, s).hires.map(h => h.id),
  '개발 1 + 영업·기획 1': (d, c, s) => [by(d.filter(x => fam(x) === 'dev'), x => est(c, s, 'build')(x) - pay(x) * 0.04)[0], by(d.filter(x => fam(x) !== 'dev'), x => est(c, s, 'sell')(x) - pay(x) * 0.04)[0]],
  '개발 1 + 영업 1 + 검증 1': (d, c, s) => [by(d.filter(x => fam(x) === 'dev'), x => est(c, s, 'build')(x) - pay(x) * 0.04)[0], by(d.filter(x => fam(x) !== 'dev' && fam(x) !== 'ops'), x => est(c, s, 'sell')(x) - pay(x) * 0.04)[0], by(d.filter(x => fam(x) === 'ops'), x => est(c, s, 'secure')(x) - pay(x) * 0.04)[0]],
  '개발자만 2명': (d, c, s) => by(d.filter(x => fam(x) === 'dev'), est(c, s, 'build')).slice(0, 2),
  '개발자만 3명': (d, c, s) => by(d.filter(x => fam(x) === 'dev'), est(c, s, 'build')).slice(0, 3),
  '영업·기획만 2명': (d, c, s) => by(d.filter(x => fam(x) !== 'dev'), est(c, s, 'sell')).slice(0, 2),
  '가장 싼 2명': d => by(d, x => -pay(x)).slice(0, 2),
  '가장 비싼 2명': d => by(d, pay).slice(0, 2),
  '가장 비싼 3명': d => by(d, pay).slice(0, 3),
  '무작위 2~4명': (_, c, s) => policySetup('random', c, s).hires.map(h => h.id),
  '열 명 모두': d => d,
}
function teamGame(pick: Pick, i: number, ops: PolicyId, capital = 10000): GameState {
  const c = conf(i, 'normal', capital), sector = sectorForSeed(i), base = policySetup('balanced', c, sector), ids = pick(dealDeck(c, base.context).ids, c, sector)
  const f = founderSkills(SCENARIO.founderBase as SkillVec, base.founderPoints, 85)
  const setup: SetupPlan = { ...base, hires: ids.map(id => ({ id, offer: 'standard' as const })), alloc: suggestAlloc({ sector }, [{ id: 'founder', founder: true, skills: f }, ...ids.map(id => ({ id, founder: false, skills: estimateSkills(c.seed, id, 0) }))]) }
  return run(c, setup, s => policyMonth(ops, s))
}

if (process.argv[2] === 'suite') {
  const t0 = Date.now(), N = Number(process.argv[3] ?? 1000), M = Number(process.argv[4] ?? 300), many = (n: number, f: (i: number) => GameState) => summarize(Array.from({ length: n }, (_, i) => digest(f(i))))
  const main: Record<string, ReturnType<typeof summarize>> = {}, turns: Record<string, number[]> = {}
  for (const id of ['random', 'balanced', 'expert'] as PolicyId[]) { const rs = Array.from({ length: N }, (_, i) => digest(play(id, i))); main[id] = summarize(rs); turns[id] = rs.map(s => (s.dead ? s.turn : 61)); line(POLICY_NAMES[id], main[id]) }
  const better = (a: string, b: string) => ({ longer: pct(turns[a].filter((t, i) => t > turns[b][i]).length, N), same: pct(turns[a].filter((t, i) => t === turns[b][i]).length, N), shorter: pct(turns[a].filter((t, i) => t < turns[b][i]).length, N) })
  const pairs = { '신중 대 무작위': better('balanced', 'random'), '숙련 대 신중': better('expert', 'balanced') }
  const others = Object.fromEntries((['specialist', 'bootstrap', 'growth', 'service', 'vc'] as PolicyId[]).map(id => { const x = many(M, i => play(id, i)); line(POLICY_NAMES[id], x); return [id, x] }))
  const levels = Object.fromEntries((['story', 'hard', 'nightmare'] as Diff[]).map(d => [d, Object.fromEntries((['random', 'balanced', 'expert'] as PolicyId[]).map(id => { const x = many(M, i => play(id, i, d)); line(`${d} ${POLICY_NAMES[id]}`, x); return [id, x] }))]))
  const short = Object.fromEntries((['story', 'normal', 'hard', 'nightmare'] as Diff[]).map(d => [d, Object.fromEntries((['random', 'balanced', 'expert'] as PolicyId[]).map(id => { const x = many(M, i => play(id, i, d, 10000, 12)); line(`한 해 ${d} ${POLICY_NAMES[id]}`, x); return [id, x] }))]))
  const capitals = Object.fromEntries([3000, 30000, 100000].map(k => [k, Object.fromEntries((['random', 'balanced', 'expert'] as PolicyId[]).map(id => { const x = many(M, i => play(id, i, 'normal', k)); line(`${k} ${POLICY_NAMES[id]}`, x); return [id, x] }))]))
  const teams = Object.fromEntries(Object.keys(TEAMS).map(k => { const x = many(M, i => teamGame(TEAMS[k], i, 'balanced')); line(k, x); return [k, x] }))
  const rich = { '열 명 모두, 자본 10억': many(M, i => teamGame(d => d, i, 'balanced', 100000)) }
  line('열 명 모두 10억', rich['열 명 모두, 자본 10억'])
  const out = { note: '정책 봇의 결과다. 사람의 플레이 결과도, 실제 창업 생존율도 아니다.', engine: ENGINE_VERSION, node: process.version, seedsMain: N, seedsSide: M, seconds: Math.round((Date.now() - t0) / 1000), target: { random: [5, 20], balanced: [35, 60], expert: [65, 85] }, main, pairs, others, levels, short, capitals, teams, rich }
  writeFileSync('docs/qa/balance.json', JSON.stringify(out, null, 1) + '\n')
  console.log(pairs, `${out.seconds}초`)
} else if (process.argv[1]?.endsWith('balance.ts')) {
  const N = Number(process.argv[2] ?? 200), ids = (process.argv[3]?.split(',') ?? ['random', 'balanced', 'expert']) as PolicyId[]
  for (const id of ids) line(POLICY_NAMES[id], summarize(Array.from({ length: N }, (_, i) => digest(play(id, i, (process.argv[5] ?? 'normal') as Diff, Number(process.argv[4] ?? 10000))))))
}
