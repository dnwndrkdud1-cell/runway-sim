/** 기본 로스터 900명과 문맥 변형 9,000종을 실제로 전부 만들어 검사하고 저장한다. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { ARCHETYPES, CORE_COUNT, CONTEXTS, SKILLS, coreAt, coreId, dealDeck, resolveCandidate, resumeOf } from '../src/engine'

/** 처음 600명에게서 계산에 들어가는 값(이름, 직무, 방식, 급여, 조건, 역량)의 해시. 예전 저장이 같은 사람을 만나려면 바뀌면 안 된다. */
const FIRST = '2b5568f9f6a0ed598d5e2f23b2ece82cd388cd9db4b435c6958c4623b82ac145', N = 900
const errors: string[] = []
const must = (ok: boolean, why: string) => { if (!ok) errors.push(why) }
const BANNED = /(대학|학벌|명문|학위|나이|성별|남성|여성|남자|여자|고향|출신|장애인|종교|결혼|미혼|외모|얼굴|사진)/

const core = Array.from({ length: CORE_COUNT }, (_, i) => {
  const c = coreAt(i), id = coreId(i)
  const view = resumeOf(`${id}@${c.arche.fit[0]}`)!
  const text = [view.line, view.summary, ...view.claims.flatMap(x => [x.text, x.verify]), view.limit, view.weak, view.retro, view.questions[0].q, view.questions[0].a, view.sampleTask, view.sampleResult, ...view.terms].join(' ')
  return {
    id, alias: c.alias, archetype: c.arche.id, job: c.arche.name, style: c.style, specialization: view.spec, proof: c.proof, project: c.arche.projects[c.proof].name,
    roles: c.arche.roles, monthlyPay: c.salary, terms: view.terms, skills: c.skills, line: view.line, summary: view.summary, claims: view.claims, limit: view.limit, weakness: view.weak, retro: view.retro,
    question: view.questions[0], sample: { task: view.sampleTask, result: view.sampleResult }, length: text.length,
  }
})
must(core.length === N, `기본 로스터가 ${N}명이 아님`)
must(new Set(core.map(c => c.id)).size === N, 'ID 중복')
must(new Set(core.map(c => c.alias)).size === N, '별칭 중복')
const sig = core.map(c => [c.archetype, c.specialization, c.project, c.terms.join('/')].join('|'))
must(new Set(sig).size === N, `signature 중복 ${N - new Set(sig).size}`)
const story = core.map(c => c.claims.map(x => x.text).join('|'))
must(new Set(story).size === N, '실적 세 문장 묶음 중복')
must(new Set(core.map(c => JSON.stringify(c.skills))).size === N, '스킬 벡터 중복')
for (const c of core) {
  must(c.claims.length === 3, `${c.id} 실적 3개 아님`)
  must(c.claims.filter(x => x.kind === 'claim').length === 1, `${c.id} 미확인 주장 1개 아님`)
  must(!!c.limit && !!c.weakness && !!c.retro && !!c.question.q && !!c.question.a && !!c.sample.result, `${c.id} 빈 항목`)
  must(c.length >= 350, `${c.id} 글자 수 ${c.length}`)
  must(c.monthlyPay >= 230 && c.monthlyPay <= 700, `${c.id} 보상 ${c.monthlyPay}`)
  for (const k of SKILLS) must(Number.isInteger(c.skills[k]) && c.skills[k] >= 15 && c.skills[k] <= 96, `${c.id} ${k} ${c.skills[k]}`)
  const all = JSON.stringify([c.line, c.summary, c.claims, c.limit, c.weakness, c.retro, c.question, c.sample])
  must(!BANNED.test(all.replace(/사진(별|으로|에서|만| 묶음|이|을|의| \d)?/g, '')), `${c.id} 금지어 ${BANNED.exec(all)?.[0]}`)
  must(!/\{\d?\w*\}/.test(all), `${c.id} 채워지지 않은 자리`)
}
for (const a of ARCHETYPES) must(core.filter(c => c.archetype === a.id).length === 25, `${a.id} 25명 아님`)

const variants = core.flatMap(c => CONTEXTS.map(x => {
  const v = resolveCandidate(`${c.id}@${x.id}`)!, r = resumeOf(v.id)!
  must(Math.abs(v.domainMod) <= 10, `${v.id} 현업 보정 ${v.domainMod}`)
  must(v.setup >= 0 && v.setup <= 5.6, `${v.id} 적응 ${v.setup}`)
  must(v.salary >= c.monthlyPay * 0.84 - 10 && v.salary <= c.monthlyPay * 1.16 + 10, `${v.id} 보상 배율 ${v.salary}/${c.monthlyPay}`)
  for (const k of SKILLS) if (k !== 'DOMAIN') must(v.skills[k] === c.skills[k], `${v.id} ${k}가 기본 인물과 다름`)
  return { id: v.id, base: c.id, context: x.id, grade: v.grade, domain: v.domainMod, setup: v.setup, pay: v.salary, note: r.contextNote, answer: r.questions[2].a, gate: r.gate }
}))
must(variants.length === N * 10, `변형이 ${N * 10}종이 아님`)
must(new Set(variants.map(v => v.id)).size === N * 10, '변형 ID 중복')
const vprint = variants.map(v => [v.base, v.context, v.grade, v.domain, v.setup, v.pay, v.note].join('|'))
must(new Set(vprint).size === N * 10, '변형 내용 중복')
const grades: Record<string, number> = {}
for (const v of variants) grades[v.grade] = (grades[v.grade] ?? 0) + 1

const sha = (x: unknown) => createHash('sha256').update(JSON.stringify(x)).digest('hex')
const len = core.map(c => c.length).sort((a, b) => a - b)
const pays = core.map(c => c.monthlyPay).sort((a, b) => a - b)
const counted = (l: typeof core) => sha(l.map(c => [c.id, c.alias, c.archetype, c.style, c.specialization, c.proof, c.monthlyPay, c.terms, c.skills]))
must(counted(core.slice(0, 600)) === FIRST, `처음 600명이 바뀜 ${counted(core.slice(0, 600))}`)
const report = {
  core: core.length, variants: variants.length, errors: errors.length, coreSha256: sha(core), variantsSha256: sha(variants),
  resumeLength: { min: len[0], median: len[N / 2], max: len[N - 1] }, pay: { min: pays[0], median: pays[N / 2], max: pays[N - 1] }, grades,
  uniqueSkillVectors: new Set(core.map(c => JSON.stringify(c.skills))).size, uniqueStories: new Set(story).size,
}
mkdirSync('datasets', { recursive: true })
writeFileSync('datasets/candidates.core.v1.json', '[\n' + core.map(c => JSON.stringify(c)).join(',\n') + '\n]\n')
writeFileSync('datasets/candidates.variants.v1.json', '[\n' + variants.map(({ note, answer, gate, ...v }) => { void note; void answer; void gate; return JSON.stringify(v) }).join(',\n') + '\n]\n')
writeFileSync('datasets/roster-report.json', JSON.stringify(report, null, 2) + '\n')
// 연습판에 나오는 10명 (문서 v1.0의 A~J)
const tut = dealDeck({ seed: 'TUTO-0001', difficulty: 'story', capital: 10000, tutorial: true }, 1).ids.map(id => { const c = resolveCandidate(id)!, r = resumeOf(id)!; return { id: c.baseId, alias: c.alias, job: c.archetypeName, monthlyPay: c.salary, spec: r.spec, line: r.line, claims: r.claims, terms: r.terms, limit: r.limit, weakness: r.weak, retro: r.retro, questions: r.questions, sample: { task: r.sampleTask, result: r.sampleResult }, skills: c.skills } })
must(tut.length === 10 && new Set(tut.map(t => t.alias)).size === 10, '연습판 10명이 아님')
writeFileSync('data/candidates.v1.json', '[\n' + tut.map(t => JSON.stringify(t)).join(',\n') + '\n]\n')
console.log(report)
for (const e of errors.slice(0, 25)) console.log('✗', e)
if (errors.length) process.exit(1)
