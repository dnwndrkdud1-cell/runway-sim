/** 팀 구성 전략 비교: 같은 시드·같은 월 운영(신중 봇)에서 뽑는 기준만 바꾼다. */
import { dealDeck, estimateSkills, resolveCandidate, roleSkill, seedFromNumber, startGame, suggestAlloc, founderSkills, SCENARIO, tick, type GameConfig, type SetupPlan, type SkillVec } from '../src/engine'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../src/engine/policies'
const N = Number(process.argv[2] ?? 250), ops = (process.argv[3] ?? 'balanced') as PolicyId
type Pick = (deck: string[], cfg: GameConfig, sector: SetupPlan['sector']) => string[]
const pay = (x: string) => resolveCandidate(x)!.salary
const fam = (x: string) => resolveCandidate(x)!.family
const by = (f: (x: string) => number) => (d: string[]) => d.slice().sort((a, b) => f(b) - f(a))
const S: Record<string, Pick> = {
  '봇이 고른 조합': (d, c, s) => policySetup('balanced', c, s).hires.map(h => h.id),
  '가장 싼 2명': d => by(x => -pay(x))(d).slice(0, 2),
  '가장 싼 3명': d => by(x => -pay(x))(d).slice(0, 3),
  '가장 비싼 2명': d => by(pay)(d).slice(0, 2),
  '가장 비싼 3명': d => by(pay)(d).slice(0, 3),
  '개발자만 2명': (d, c, s) => by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'build'))(d.filter(x => fam(x) === 'dev')).slice(0, 2),
  '개발자만 3명': (d, c, s) => by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'build'))(d.filter(x => fam(x) === 'dev')).slice(0, 3),
  '개발 없이 영업·기획 2명': (d, c, s) => by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'sell'))(d.filter(x => fam(x) !== 'dev')).slice(0, 2),
  '개발1+영업·기획1': (d, c, s) => [by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'build') - pay(x) * 0.04)(d.filter(x => fam(x) === 'dev'))[0], by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'sell') - pay(x) * 0.04)(d.filter(x => fam(x) !== 'dev'))[0]],
  '개발1+영업1+검증1': (d, c, s) => [by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'build') - pay(x) * 0.04)(d.filter(x => fam(x) === 'dev'))[0], by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'sell') - pay(x) * 0.04)(d.filter(x => fam(x) !== 'dev' && fam(x) !== 'ops'))[0], by(x => roleSkill(estimateSkills(c.seed, x, 0), s, 'secure') - pay(x) * 0.04)(d.filter(x => fam(x) === 'ops'))[0]],
  '직접 경험자만': d => by(x => (resolveCandidate(x)!.grade === 'fit' ? 1000 : 0) - pay(x))(d).slice(0, 2),
  '전원 채용': d => d,
}
for (const name in S) {
  let m12 = 0, m60 = 0, ok = 0; const t: number[] = []; const sec: Record<string, [number, number]> = {}
  for (let i = 0; i < N; i++) {
    const config: GameConfig = { scenarioVersion: 'x', seed: seedFromNumber(9000 + i), difficulty: 'normal', capital: 10000 }
    const sector = sectorForSeed(i), base = policySetup('balanced', config, sector)
    const ids = S[name](dealDeck(config, base.context).ids, config, sector)
    const f = founderSkills(SCENARIO.founderBase as SkillVec, base.founderPoints, 85)
    const setup: SetupPlan = { ...base, hires: ids.map(id => ({ id, offer: 'standard' })), alloc: suggestAlloc({ sector }, [{ id: 'founder', founder: true, skills: f }, ...ids.map(id => ({ id, founder: false, skills: estimateSkills(config.seed, id, 0) }))]) }
    let { state: s } = startGame(config, setup)
    while (s.phase !== 'ended') s = tick(s, policyMonth(ops, s))
    t.push(s.turn); if (s.turn >= 12) m12++; if (s.turn >= 60) m60++; if (s.outcome!.ending !== 'insolvent') { ok++ } ; (sec[sector] ??= [0, 0])[1]++; if (s.outcome!.ending !== 'insolvent') sec[sector][0]++
  }
  t.sort((a, b) => a - b)
  console.log(name.padEnd(16), '중앙', String(t[N >> 1]).padStart(2), '12개월', Math.round(100 * m12 / N) + '%', '60개월', Math.round(100 * m60 / N) + '%', '비폐업', Math.round(100 * ok / N) + '%', Object.entries(sec).map(([k, [a, b]]) => k + ' ' + Math.round(100 * a / b)).join(' '))
}
