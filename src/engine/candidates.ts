import { ALIASES } from '../content/roster/alias'
import { ROSTER } from '../content/roster/index'
import { PROOF_IDS, STYLE_IDS, type Archetype, type Family, type ProofId, type Ranges, type StyleId } from '../content/roster/schema'
import { CONTEXT_QA, CROSS, GRADE_NAME, PROOF_META, START_TERMS, STYLE_META, WORK_TERMS, type Grade } from '../content/roster/shared'
import { TUTORIAL } from '../content/roster/tutorial'
import { MARKET_ALT, MARKET_METRIC, MARKET_OPEN, MARKET_PLAIN, MARKET_WAY, PART, PROOF_QA, SAMPLE_WAY } from '../content/roster/voices'
import { CONTEXTS, contextOf } from './data'
import { clamp, pick, u } from './rng'
import { SKILLS, type DifficultyId, type EvidenceLevel, type GameConfig, type OfferKind, type Skill, type SkillVec } from './types'
import { OLD_JOBS, isOld } from './version'

export const ARCHETYPES: Archetype[] = ROSTER
export const CORE_COUNT = ARCHETYPES.length * STYLE_IDS.length * PROOF_IDS.length
/** 이 판에서 만날 수 있는 직무와 사람. 옛 시나리오는 그때 있던 사람들만 만난다. */
const jobsOf = (old: boolean) => (old ? ARCHETYPES.slice(0, OLD_JOBS) : ARCHETYPES)
export const peopleOf = (c: { scenarioVersion?: string }) => (isOld(c) ? OLD_JOBS * 25 : CORE_COUNT)
const GEN = 'roster-1.1' // 데이터팩 판이 바뀌면 이 값도 바꾼다

/** 엔진이 쓰는 후보 정보. 화면은 candidateView를 통해 구간만 본다. */
export interface Candidate {
  id: string
  baseId: string
  context: number
  alias: string
  archetypeId: string
  archetypeName: string
  family: Family
  style: StyleId
  proof: ProofId
  spec: string
  project: string
  skills: SkillVec
  core: Skill[]
  salary: number
  setup: number
  grade: Grade
  domainMod: number
  terms: string[]
  equityBias: number
}

export interface Claim { kind: 'fact' | 'claim'; text: string; verify: string }
export interface Resume {
  line: string
  spec: string
  roles: [string, string]
  summary: string
  claims: Claim[]
  limit: string
  weak: string
  retro: string
  questions: { q: string; a: string }[]
  sampleTask: string
  sampleResult: string
  contextNote: string
  gate: string
  terms: string[]
  /** 조건이 계산에 주는 영향. 없으면 없다고 적는다. */
  termNote: string
  styleHint: string
  proofTell: string
}

const vec = (a: number[]): SkillVec => Object.fromEntries(SKILLS.map((k, i) => [k, a[i]])) as SkillVec
const r = (id: string, ...k: (string | number)[]) => u(GEN, id, ...k)

const fmt = (n: number) => n.toLocaleString('ko-KR')
export type Josa = '을/를' | '이/가' | '은/는' | '과/와' | '으로/로' | '이었/였'
/** 받침 유무에 맞는 조사만. 따옴표로 묶은 말 뒤에 붙일 때 쓴다. 숫자는 읽는 소리로 본다: 육십으로, 칠로. */
export function particle(word: string, pair: Josa): string {
  const c = word.charCodeAt(word.length - 1), end = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : /[178]$/.test(word) ? 8 : /[036]$/.test(word) ? 1 : 0
  const [a, b] = pair.split('/')
  return end > 0 && !(pair === '으로/로' && end === 8) ? a : b
}
export const josa = (word: string, pair: Josa) => word + particle(word, pair)
/** 직무 낱말을 끼워 넣는다. {obj}, {obj|을/를} */
const weave = (t: string, noun: Archetype['noun']) => t.replace(/\{(obj|act|who|metric)(?:\|([^}]+))?\}/g, (_, k: keyof Archetype['noun'], f?: string) => (f ? josa(noun[k], f as Josa) : noun[k]))
function fill(t: string, id: string, key: string, n?: Ranges): string {
  let prev = 0
  const v = (n ?? []).map(([lo, hi, rel], i) => {
    let x = lo + Math.floor(r(id, key, i) * (hi - lo + 1))
    if (rel) x = Math.max(1, Math.round((prev * x) / 100))
    else if (hi - lo > 200) x = Math.round(x / 10) * 10
    prev = x
    return x
  })
  return t.replace(/\{(\d)\}/g, (_, i) => fmt(v[+i] ?? 0))
}

/* ───────── 기본 600명 ───────── */

interface Core {
  id: string; index: number; arche: Archetype; style: StyleId; proof: ProofId; alias: string
  skills: SkillVec; salary: number; terms: [number, number]
}
const coreCache = new Map<string, Core>()

const TECH: Family[] = ['dev', 'ops']
function styleDelta(a: Archetype, s: StyleId): Partial<SkillVec> {
  const main = a.core[0]
  const tech = TECH.includes(a.family)
  switch (s) {
    case 'S0': return { [main]: 6, [a.core[1] === 'QA' || a.core[2] === 'QA' ? 'DOC' : 'QA']: -4 }
    case 'S1': return tech ? { QA: 6, SEC: 6, DOC: 5, [main]: -2 } : { QA: 6, DOC: 6, SEC: 4, [main]: -2 }
    case 'S2': return { DOMAIN: 7, PM: 6, UX: 5, [tech ? main : 'QA']: -4 }
    case 'S3': return { LEARN: 10, [main]: -1, DOC: -2 }
    case 'S4': return tech ? { OPS: 6, DOC: 6, QA: 5, LEARN: -3 } : { DOC: 7, PM: 5, QA: 4, LEARN: -3 }
  }
}
const PROOF_DELTA: Record<ProofId, Partial<SkillVec>> = {
  P0: { OPS: 4, QA: 3 }, P1: { PM: 4, DOC: 4, DOMAIN: 2 }, P2: { FIN: 6, DOMAIN: 1 }, P3: { LEARN: 4, QA: 3 }, P4: { LEARN: 3, OPS: -4, DOC: -3 },
}
const STYLE_PAY: Record<StyleId, number> = { S0: 1.03, S1: 1.02, S2: 1.01, S3: 0.92, S4: 1.01 }
const PROOF_PAY: Record<ProofId, number> = { P0: 1.06, P1: 1.03, P2: 1.03, P3: 0.99, P4: 0.9 }

export const coreId = (i: number) => `RN-${String(i + 1).padStart(3, '0')}`

export function coreAt(index: number): Core {
  const id = coreId(index)
  const hit = coreCache.get(id)
  if (hit) return hit
  const arche = ARCHETYPES[Math.floor(index / 25)]
  const style = STYLE_IDS[Math.floor((index % 25) / 5)]
  const proof = PROOF_IDS[index % 5]
  const base = vec(arche.base)
  const sd = styleDelta(arche, style), pd = PROOF_DELTA[proof]
  const skills = {} as SkillVec
  for (const k of SKILLS) {
    const jitter = Math.round((r(id, 'jit', k) * 2 - 1) * 3.4)
    let v = base[k] + (sd[k] ?? 0) + (pd[k] ?? 0) + jitter
    // 낮은 축은 방식 때문에 갑자기 전문가가 되지 않는다
    if (base[k] < 45) v = Math.min(v, base[k] + 7)
    skills[k] = clamp(Math.round(v), 15, 96)
  }
  // 총합이 지나치게 큰 만능형을 막는다
  const sum = SKILLS.reduce((a, k) => a + skills[k], 0)
  if (sum > 770) for (const k of SKILLS) if (!arche.core.includes(k) && skills[k] > 40) skills[k] = Math.max(38, skills[k] - Math.ceil((sum - 770) / 9))
  const depth = (skills[arche.core[0]] * 2 + skills[arche.core[1]] + skills[arche.core[2]]) / 4
  const pay = arche.pay * STYLE_PAY[style] * PROOF_PAY[proof] * (1 + (depth - (base[arche.core[0]] * 2 + base[arche.core[1]] + base[arche.core[2]]) / 4) * 0.006) * (0.965 + 0.07 * r(id, 'pay'))
  const c: Core = {
    id, index, arche, style, proof, alias: ALIASES[index], skills, salary: clamp(Math.round(pay / 10) * 10, 230, 700),
    terms: [Math.floor(r(id, 'start') * START_TERMS.length), Math.floor(r(id, 'work') * WORK_TERMS.length)],
  }
  coreCache.set(id, c)
  return c
}

/* ───────── 문맥 변형 6,000종 ───────── */

const variantCache = new Map<string, Candidate>()

function gradeOf(fit: number[], transfer: number[], ctx: number, style: StyleId, proof: ProofId, id: string): Grade {
  let v = fit.includes(ctx) ? 2 : transfer.includes(ctx) ? 1 : 0
  if (v > 0 && style === 'S2') v += 0.45
  if (v > 0 && proof === 'P1' && [1, 2, 3, 8].includes(ctx)) v += 0.35
  if (proof === 'P4') v -= 0.3
  v += (r(id, 'grade', ctx) - 0.5) * 0.7
  return v >= 1.62 ? 'fit' : v >= 0.62 ? 'transfer' : 'unverified'
}

export function resolveCandidate(id: string): Candidate | null {
  const hit = variantCache.get(id)
  if (hit) return hit
  const [baseId, ctxRaw] = id.split('@')
  const ctx = ctxRaw === undefined ? 1 : Number(ctxRaw)
  if (!Number.isInteger(ctx) || ctx < 0 || ctx >= CONTEXTS.length) return null
  const tut = TUTORIAL.find(t => t.id === baseId)
  if (tut) {
    const grade = gradeOf(tut.fit, tut.transfer, ctx, tut.style, tut.proof, baseId)
    const c = vary({ id: baseId, alias: tut.alias, archetypeId: tut.id, archetypeName: tut.name, family: tut.family, style: tut.style, proof: tut.proof, spec: tut.spec, project: tut.id, skills: vec(tut.base), core: tut.core, salary: tut.pay, terms: tut.terms, start: 0.2, equityBias: 0 }, ctx, grade)
    // 튜토리얼 10명은 문서 표의 수치를 그대로 쓴다
    c.skills = vec(tut.base)
    c.salary = tut.pay
    variantCache.set(id, c)
    return c
  }
  const m = /^RN-(\d{3})$/.exec(baseId)
  if (!m) return null
  const index = Number(m[1]) - 1
  if (index < 0 || index >= CORE_COUNT) return null
  const core = coreAt(index)
  const grade = gradeOf(core.arche.fit, core.arche.transfer, ctx, core.style, core.proof, core.id)
  const st = START_TERMS[core.terms[0]], wt = WORK_TERMS[core.terms[1]]
  const c = vary({
    id: core.id, alias: core.alias, archetypeId: core.arche.id, archetypeName: core.arche.name, family: core.arche.family, style: core.style, proof: core.proof,
    spec: core.arche.styles[core.style].spec, project: core.arche.projects[core.proof].name, skills: core.skills, core: core.arche.core, salary: core.salary,
    terms: [st.text, wt.text], start: st.setup + wt.setup + (core.style === 'S4' ? 0.7 : 0), equityBias: wt.equity ?? 0,
  }, ctx, grade)
  if (variantCache.size > 10000) variantCache.clear()
  variantCache.set(id, c)
  return c
}

function vary(b: { id: string; alias: string; archetypeId: string; archetypeName: string; family: Family; style: StyleId; proof: ProofId; spec: string; project: string; skills: SkillVec; core: Skill[]; salary: number; terms: string[]; start: number; equityBias: number }, ctx: number, grade: Grade): Candidate {
  const x = r(b.id, 'ctx', ctx, 'mod'), y = r(b.id, 'ctx', ctx, 'pay'), z = r(b.id, 'ctx', ctx, 'mig')
  const domainMod = grade === 'fit' ? 3 + Math.round(x * 7) : grade === 'transfer' ? -2 + Math.round(x * 5) : -10 + Math.round(x * 6)
  const setup = grade === 'fit' ? 0 : grade === 'transfer' ? 0.6 + z * 1.2 : 2 + z * 2
  const pay = grade === 'fit' ? 1.02 + y * 0.13 : grade === 'transfer' ? 0.96 + y * 0.08 : 0.85 + y * 0.11
  const skills = { ...b.skills, DOMAIN: clamp(b.skills.DOMAIN + domainMod, 10, 98) }
  return {
    id: `${b.id}@${ctx}`, baseId: b.id, context: ctx, alias: b.alias, archetypeId: b.archetypeId, archetypeName: b.archetypeName, family: b.family, style: b.style, proof: b.proof,
    spec: b.spec, project: b.project, skills, core: b.core, salary: clamp(Math.round((b.salary * pay) / 10) * 10, 220, 760), setup: Math.round((setup + b.start) * 10) / 10,
    grade, domainMod, terms: b.terms, equityBias: b.equityBias,
  }
}

/* ───────── 이력서 글 ───────── */

export function resumeOf(id: string): Resume | null {
  const c = resolveCandidate(id)
  if (!c) return null
  const qa = CONTEXT_QA[c.context]
  const ctx = contextOf(c.context)
  const tut = TUTORIAL.find(t => t.id === c.baseId)
  const noun = tut ? tut.noun : ARCHETYPES.find(a => a.id === c.archetypeId)!.noun
  const contextNote =
    c.grade === 'fit' ? `${ctx.origin} 분야의 일을 직접 해 봤습니다. ${josa(noun.obj, '을/를')} 다룬 경험이 그대로 이어집니다.`
    : c.grade === 'transfer' ? `${ctx.origin} 분야는 처음이지만 ${josa(noun.obj, '을/를')} 다룬 방식은 옮겨 쓸 수 있습니다. 적응에 ${c.setup.toFixed(1)}점쯤 듭니다.`
    : `${ctx.origin} 분야 경험이 없습니다. ${josa(noun.who, '과/와')} 일하던 방식이 통할지 확인되지 않았습니다. 적응에 ${c.setup.toFixed(1)}점쯤 듭니다.`
  const pq = pick(PROOF_QA[c.proof], r(c.baseId, 'ask')), way = pick(SAMPLE_WAY[c.style], r(c.baseId, 'way'))
  // 같은 시장을 묻는 질문이라도 사람마다 다르게 답한다
  // 같은 직무라도 첫마디가 다르게, 절반은 일하는 방식이 드러나는 말로 답을 연다
  const said = r(c.baseId, 'market', c.context) < 0.5 ? qa[c.grade] : MARKET_ALT[c.context][c.grade], words = { ...noun, metric: MARKET_METRIC[c.context] }, turn = r(c.baseId, 'market', 'way')
  const market = r(c.baseId, 'market', 'order') < 0.5 ? `${said} ${weave(pick(MARKET_WAY[c.style], turn), words)}` : `${weave(pick(c.grade === 'unverified' ? MARKET_PLAIN : MARKET_OPEN[c.style], turn), words)} ${said}`
  const more = [{ q: pq.q, a: weave(pq.a, noun) }, { q: qa.ask, a: market }]
  const start = c.terms.reduce((a, x) => a + ([...START_TERMS, ...WORK_TERMS].find(k => k.text === x)?.setup ?? 0), 0)
  const termNote = [start > 0 ? `첫 달 적응에 노력 ${start.toFixed(1)}점이 더 듭니다.` : '', c.equityBias > 0 ? `지분을 나누는 조건을 받아들일 확률이 ${Math.round(c.equityBias * 100)}%p 높습니다.` : ''].filter(Boolean).join(' ') || '희망 사항이며 계산에는 들어가지 않습니다.'
  const meta = { contextNote, gate: qa.gate, terms: c.terms, termNote, styleHint: STYLE_META[c.style].hint, proofTell: PROOF_META[c.proof].tell, spec: c.spec }
  if (tut) return { ...meta, line: tut.line, roles: tut.roles, summary: tut.summary, claims: tut.claims, limit: tut.limit, weak: tut.weak, retro: tut.retro, questions: [{ q: tut.q, a: tut.a }, ...more], sampleTask: tut.sampleTask, sampleResult: `${tut.sampleResult} ${way}` }
  const core = coreAt(Number(c.baseId.slice(3)) - 1)
  const a = core.arche, s = a.styles[core.style], p = a.projects[core.proof], x = CROSS[core.style][core.proof]
  const cross = weave(x.t, a.noun).replace('{n}', fmt(x.n[0] + Math.floor(r(core.id, 'cross') * (x.n[1] - x.n[0] + 1))))
  const deed = fill(`${p.act} ${p.res}`, core.id, 'p', p.n)
  const lvl = a.core.reduce((v, k) => v + core.skills[k], 0) / 3 + (r(core.id, 'sample') - 0.5) * 11
  const sampleResult = (lvl >= 84.5 ? a.sample.good : lvl >= 75 ? a.sample.mid : a.sample.low).replace('{t}', String(12 + Math.floor(r(core.id, 'st') * 24)))
  return {
    ...meta, line: s.line, roles: a.roles,
    summary: `${josa(a.roles[0], '과/와')} ${josa(a.roles[1], '을/를')} 맡고 싶습니다. ${PROOF_META[core.proof].intro}`,
    claims: [
      { kind: 'fact', text: `${deed} ${pick(PART[core.proof === 'P4' ? 'short' : core.proof === 'P3' ? 'fail' : 'long'].filter(q => !q.no?.test(deed)), r(core.id, 'part')).t}`, verify: p.ver },
      { kind: 'fact', text: fill(s.proof, core.id, 's', s.n), verify: `${s.spec} 작업 기록` },
      { kind: 'claim', text: cross, verify: '' },
    ],
    limit: p.gap, weak: a.weak, retro: p.retro, questions: [{ q: s.q, a: s.a }, ...more], sampleTask: a.sample.task, sampleResult: `${sampleResult} ${way}`,
  }
}
export { GRADE_NAME, PROOF_META, STYLE_META }

/* ───────── 정보 공개 경계 ───────── */

export const EVIDENCE_WIDTH = [15, 9, 4, 4]

export interface SkillRange { skill: Skill; lo: number; hi: number; mid: number }

/** 화면에 보여줄 추정 구간. 편차는 시드로 고정되어 다시 물어봐도 바뀌지 않는다. */
export function skillRange(seed: string, id: string, skill: Skill, level: EvidenceLevel, truth?: number): SkillRange {
  const c = resolveCandidate(id)
  const t = truth ?? c?.skills[skill] ?? 0
  const w = EVIDENCE_WIDTH[level]
  const dev = (u(seed, 'evidence', id, skill) * 2 - 1) * w * 0.7
  const mid = clamp(t + dev, 0, 100)
  return { skill, lo: Math.round(clamp(mid - w, 0, 100)), hi: Math.round(clamp(mid + w, 0, 100)), mid: Math.round(mid) }
}
export function estimateSkills(seed: string, id: string, level: EvidenceLevel): SkillVec {
  return Object.fromEntries(SKILLS.map(k => [k, skillRange(seed, id, k, level).mid])) as SkillVec
}

/** 표준 조건은 항상 수락. 낮춘 조건의 수락 여부는 시드로 고정되고 능력에는 영향이 없다. */
export function offerChance(id: string, kind: OfferKind): number {
  if (kind === 'standard') return 1
  const c = resolveCandidate(id)
  return clamp((kind === 'lean' ? 0.46 : 0.55) + (kind === 'equity' ? (c?.equityBias ?? 0) + 0.05 : 0) + (c?.grade === 'unverified' ? 0.1 : c?.grade === 'fit' ? -0.06 : 0), 0.1, 0.95)
}
export const offerAccepted = (config: GameConfig, id: string, kind: OfferKind) => u(config.seed, 'offer', id.split('@')[0], kind) < offerChance(id, kind)

/* ───────── 덱 ───────── */

export interface DeckMeta { ids: string[]; resamples: number; fallback: boolean; reasons: string[] }
const FAMILY_RANGE: [Family, number, number][] = [['dev', 3, 5], ['biz', 1, 3], ['ops', 1, 3], ['domain', 1, 3], ['fin', 0, 2], ['ux', 0, 2]]
const deckCache = new Map<string, DeckMeta>()

/** 역할 5묶음 충족 여부로 보는 가벼운 실현 가능성 검사 (성공 보장이 아님) */
export function viableCombos(cores: { skills: SkillVec; salary: number }[], capital: number): number {
  const maxPay = capital <= 3000 ? 900 : capital <= 10000 ? 1650 : 2600
  const founder = { ENG: 34, AI: 36, DOMAIN: 60, SALES: 55, PM: 62, QA: 44, FIN: 48, SEC: 34, UX: 46 } as SkillVec
  let ok = 0
  const n = cores.length
  const test = (idx: number[]) => {
    const pay = idx.reduce((a, i) => a + cores[i].salary, 0)
    if (pay > maxPay) return false
    const m = (k: Skill) => Math.max(founder[k] ?? 0, ...idx.map(i => cores[i].skills[k]))
    return m('ENG') >= 70 && m('PM') >= 62 && Math.max(m('SALES'), m('DOMAIN')) >= 66 && Math.max(m('QA'), m('SEC')) >= 64
  }
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    if (test([i, j])) ok++
    for (let k = j + 1; k < n; k++) if (test([i, j, k])) ok++
  }
  return ok
}

function sampleDeck(seed: string, difficulty: DifficultyId, attempt: number, old: boolean): number[] {
  const x = (...k: (string | number)[]) => u(seed, 'deck', difficulty, attempt, ...k)
  const count: Record<Family, number> = { dev: 3, biz: 1, ops: 1, domain: 1, fin: 0, ux: 0 }
  let left = 10 - 6
  for (let i = 0; left > 0 && i < 60; i++) {
    const [f, , hi] = FAMILY_RANGE[Math.floor(x('fam', i) * FAMILY_RANGE.length)]
    if (count[f] < hi) { count[f]++; left-- }
  }
  const out: number[] = []
  const used: Record<string, number> = {}
  let slot = 0
  for (const [f] of FAMILY_RANGE) for (let k = 0; k < count[f]; k++) {
    // 열 장의 직무가 되도록 모두 다르게. 옛 시나리오는 같은 직무가 둘까지 있었다.
    const seat = (most: number) => jobsOf(old).map((a, i) => [a, i] as const).filter(([a]) => a.family === f && (used[a.id] ?? 0) < most), one = old ? [] : seat(1), pool = one.length ? one : seat(2)
    const [a, ai] = pick(pool, x('arche', slot))
    used[a.id] = (used[a.id] ?? 0) + 1
    let idx = ai * 25 + Math.floor(x('who', slot) * 25)
    while (out.includes(idx)) idx = ai * 25 + ((idx + 7) % 25)
    out.push(idx)
    slot++
  }
  // 카드 순서도 시드로 섞는다
  return out.map((v, i) => ({ v, k: x('order', i) })).sort((a, b) => a.k - b.k).map(o => o.v)
}

function deckIssues(idx: number[], capital: number): string[] {
  const cs = idx.map(coreAt)
  const out: string[] = []
  const pay = cs.map(c => c.salary)
  const avg = pay.reduce((a, b) => a + b, 0) / pay.length
  const cheap = cs.filter(c => c.salary <= 350).length
  const deep = cs.filter(c => c.salary >= 520 && c.skills[c.arche.core[0]] >= 86).length
  if (avg < 330 || avg > 560) out.push(`평균 보상 ${Math.round(avg)}`)
  if (cheap < 1 || cheap > 4) out.push(`낮은 보상 후보 ${cheap}명`)
  if (deep < 1) out.push('깊은 전문 후보 없음')
  if (!cs.some(c => c.style === 'S1')) out.push('검증형 없음')
  if (new Set(cs.map(c => c.style)).size < 3) out.push('방식 다양성 부족')
  if (new Set(cs.map(c => c.proof)).size < 3) out.push('증거 다양성 부족')
  if (viableCombos(cs, capital) < 2) out.push('현실적인 조합 2개 미만')
  return out
}

/** 한 판의 지원자 10명. 시드·난이도·자본으로 고정되고 사업 분야는 문맥(@n)만 바꾼다. */
export function dealDeck(config: Pick<GameConfig, 'seed' | 'difficulty' | 'capital' | 'tutorial'> & { scenarioVersion?: string }, context: number): DeckMeta {
  if (config.tutorial) return { ids: TUTORIAL.map(t => `${t.id}@${context}`), resamples: 0, fallback: false, reasons: [] }
  const old = isOld(config), key = `${config.seed}|${config.difficulty}|${config.capital}|${old}`
  let d = deckCache.get(key)
  if (!d) {
    const reasons: string[] = []
    let idx: number[] = []
    let n = 0
    for (; n < 20; n++) {
      idx = sampleDeck(config.seed, config.difficulty, n, old)
      const bad = deckIssues(idx, config.capital)
      if (!bad.length) break
      reasons.push(bad.join(', '))
    }
    const fallback = n >= 20
    if (fallback) idx = [3, 58, 131, 262, 303, 388, 411, 462, 487, 592]
    d = { ids: idx.map(coreId), resamples: n, fallback, reasons }
    if (deckCache.size > 3000) deckCache.clear()
    deckCache.set(key, d)
  }
  return { ...d, ids: d.ids.map(b => `${b}@${context}`) }
}

/** 새 공고로 들어오는 지원자 (시드·월로 고정, 이미 본 사람은 제외) */
export function postingIds(config: GameConfig, context: number, month: number | string, taken: string[], count = isOld(config) ? 3 : 4): string[] {
  const seen = new Set(taken.map(x => x.split('@')[0]))
  const out: string[] = []
  const fams: Family[] = ['dev', 'biz', 'ops', 'domain', 'fin', 'ux']
  const w = [0.36, 0.17, 0.17, 0.15, 0.07, 0.08]
  for (let i = 0; out.length < count && i < 60; i++) {
    let x = u(config.seed, 'posting', month, i, 'fam'), f: Family = 'dev'
    for (let k = 0; k < fams.length; k++) { x -= w[k]; if (x < 0) { f = fams[k]; break } }
    const pool = jobsOf(isOld(config)).map((a, k) => [a, k] as const).filter(([a]) => a.family === f)
    const [, ai] = pick(pool, u(config.seed, 'posting', month, i, 'arche'))
    const id = coreId(ai * 25 + Math.floor(u(config.seed, 'posting', month, i, 'who') * 25))
    if (seen.has(id)) continue
    seen.add(id)
    out.push(`${id}@${context}`)
  }
  return out
}
