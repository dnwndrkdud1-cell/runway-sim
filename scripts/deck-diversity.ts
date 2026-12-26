/** 1,000개 시드의 덱 다양성·제약·실현 가능성 측정 */
import { writeFileSync } from 'node:fs'
import { ARCHETYPES, coreAt, dealDeck, seedFromNumber, viableCombos, type GameConfig } from '../src/engine'
const N = Number(process.argv[2] ?? 1000)
const decks = Array.from({ length: N }, (_, i) => dealDeck({ seed: seedFromNumber(i), difficulty: 'normal', capital: 10000 } as GameConfig, 1))
const key = (d: string[]) => d.map(x => x.split('@')[0]).sort().join(',')
const unique = new Set(decks.map(d => key(d.ids))).size
const bad: string[] = []
const arche: Record<string, number> = {}, person: Record<string, number> = {}, fam: Record<string, number[]> = {}
const via: number[] = [], pay: number[] = []
for (const d of decks) {
  const cs = d.ids.map(x => coreAt(Number(x.slice(3, 6)) - 1))
  if (new Set(d.ids.map(x => x.split('@')[0])).size !== 10) bad.push('중복 인물')
  const by: Record<string, number> = {}, f: Record<string, number> = { dev: 0, biz: 0, ops: 0, domain: 0, fin: 0, ux: 0 }
  for (const c of cs) { by[c.arche.id] = (by[c.arche.id] ?? 0) + 1; f[c.arche.family]++; arche[c.arche.id] = (arche[c.arche.id] ?? 0) + 1; person[c.id] = (person[c.id] ?? 0) + 1 }
  if (Object.values(by).some(n => n > 2)) bad.push('같은 직무 3명')
  if (f.dev < 3 || f.dev > 5 || f.biz < 1 || f.biz > 3 || f.ops < 1 || f.ops > 3 || f.domain < 1 || f.domain > 3 || f.fin > 2 || f.ux > 2) bad.push('직무 분포 위반 ' + JSON.stringify(f))
  for (const k in f) (fam[k] ??= []).push(f[k])
  via.push(viableCombos(cs, 10000)); pay.push(cs.reduce((a, c) => a + c.salary, 0) / 10)
}
const q = (a: number[], p: number) => a.slice().sort((x, y) => x - y)[Math.floor(p * (a.length - 1))]
// 직무 쌍 상관: 관측 동시 등장 ÷ 독립일 때 기대값
let maxLift = 0, liftPair = ''
const present = decks.map(d => new Set(d.ids.map(x => coreAt(Number(x.slice(3, 6)) - 1).arche.id)))
const pa = Object.fromEntries(ARCHETYPES.map(a => [a.id, present.filter(s => s.has(a.id)).length / N]))
for (let i = 0; i < 24; i++) for (let j = i + 1; j < 24; j++) {
  const a = ARCHETYPES[i].id, b = ARCHETYPES[j].id, o = present.filter(s => s.has(a) && s.has(b)).length / N, l = o / (pa[a] * pa[b])
  if (Math.abs(Math.log(l)) > Math.abs(Math.log(maxLift || 1))) { maxLift = l; liftPair = `${ARCHETYPES[i].name}×${ARCHETYPES[j].name}` }
}
const report = {
  decks: N, uniqueDecks: unique, violations: bad.length, fallback: decks.filter(d => d.fallback).length, resamples: { mean: decks.reduce((a, d) => a + d.resamples, 0) / N, max: Math.max(...decks.map(d => d.resamples)) },
  viable: { min: Math.min(...via), p10: q(via, 0.1), median: q(via, 0.5), max: Math.max(...via) }, avgPay: { p5: Math.round(q(pay, 0.05)), median: Math.round(q(pay, 0.5)), p95: Math.round(q(pay, 0.95)) },
  peopleSeen: Object.keys(person).length, personMax: Math.max(...Object.values(person)), familyMean: Object.fromEntries(Object.entries(fam).map(([k, v]) => [k, Math.round(100 * v.reduce((a, b) => a + b, 0) / N) / 100])),
  archetypeShare: Object.fromEntries(ARCHETYPES.map(a => [a.name, Math.round(1000 * (arche[a.id] ?? 0) / (N * 10)) / 10])), strongestPair: { pair: liftPair, lift: Math.round(maxLift * 100) / 100 },
}
console.log(JSON.stringify(report, null, 1))
writeFileSync('datasets/deck-report.json', JSON.stringify(report, null, 2) + '\n')
if (bad.length) { console.log(bad.slice(0, 5)); process.exit(1) }
