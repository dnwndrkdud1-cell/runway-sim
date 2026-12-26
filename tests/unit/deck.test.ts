import { describe, expect, it } from 'vitest'
import { ARCHETYPES, CORE_COUNT, EVIDENCE_WIDTH, SKILLS, coreAt, coreId, dealDeck, offerAccepted, postingIds, resolveCandidate, resumeOf, seedFromNumber, skillRange } from '../../src/engine'
import { TUTORIAL } from '../../src/content/roster/tutorial'
import { FORMS, formOf } from '../../src/ui/components/forms'
import { cfg } from './helpers'

describe('인재 900명과 변형 9,000종', () => {
  it('36직무 × 5방식 × 5증거가 모두 다르다', () => {
    expect(ARCHETYPES).toHaveLength(36)
    expect(CORE_COUNT).toBe(900)
    const all = Array.from({ length: 900 }, (_, i) => coreAt(i))
    expect(new Set(all.map(c => c.alias)).size).toBe(900)
    expect(new Set(all.map(c => JSON.stringify(c.skills))).size).toBe(900)
    expect(new Set(all.map(c => resumeOf(c.id + '@1')!.claims.map(x => x.text).join())).size).toBe(900)
  })
  it('문맥 변형은 현업 지식·보상·적응만 바꾸고 다른 역량은 건드리지 않는다', () => {
    let n = 0
    for (let i = 0; i < 900; i++) for (let x = 0; x < 10; x++) {
      const v = resolveCandidate(`${coreId(i)}@${x}`)!, b = coreAt(i)
      n++
      for (const k of SKILLS) if (k !== 'DOMAIN') { if (v.skills[k] !== b.skills[k]) throw new Error(v.id + k) }
      if (Math.abs(v.domainMod) > 10 || v.setup < 0) throw new Error(v.id)
      if (v.grade === 'fit' && v.domainMod < 0) throw new Error(v.id)
    }
    expect(n).toBe(9000)
  })
  it('모르는 ID는 만들지 않는다', () => {
    for (const bad of ['RN-000@1', 'RN-901@1', 'RN-001@10', 'RN-001@x', 'hack', '__proto__']) expect(resolveCandidate(bad)).toBeNull()
  })
})

describe('덱', () => {
  const decks = Array.from({ length: 300 }, (_, i) => dealDeck(cfg(seedFromNumber(i)), 1))
  it('10명, 같은 인물 없음, 같은 직무 최대 2명, 직무 분포를 지킨다', () => {
    for (const d of decks) {
      const cs = d.ids.map(x => resolveCandidate(x)!)
      expect(new Set(cs.map(c => c.baseId)).size).toBe(10)
      const n: Record<string, number> = {}, f: Record<string, number> = {}
      for (const c of cs) { n[c.archetypeId] = (n[c.archetypeId] ?? 0) + 1; f[c.family] = (f[c.family] ?? 0) + 1 }
      expect(Math.max(...Object.values(n))).toBeLessThanOrEqual(2)
      expect(f.dev).toBeGreaterThanOrEqual(3); expect(f.dev).toBeLessThanOrEqual(5)
      for (const k of ['biz', 'ops', 'domain']) { expect(f[k]).toBeGreaterThanOrEqual(1); expect(f[k]).toBeLessThanOrEqual(3) }
      expect((f.fin ?? 0) <= 2 && (f.ux ?? 0) <= 2).toBe(true)
      expect(cs.some(c => c.style === 'S1')).toBe(true)
    }
  })
  it('새 직무 열둘과 새 사람 삼백 명도 책상에 온다. 옛 시나리오의 판에는 그때의 사람만 온다', () => {
    const jobs = new Set(decks.flatMap(d => d.ids.map(x => resolveCandidate(x)!.archetypeId)))
    expect(jobs.size).toBe(36)
    // 한 책상에 같은 직무는 두 번 오르지 않는다
    for (const d of decks) expect(new Set(d.ids.map(x => resolveCandidate(x)!.archetypeId)).size).toBe(10)
    for (let i = 0; i < 120; i++) for (const x of dealDeck(cfg(seedFromNumber(i), { scenarioVersion: 'season1-v1.2' }), 1).ids) expect(Number(x.slice(3, 6))).toBeLessThanOrEqual(600)
  })
  it('같은 시드면 같은 10명이고, 사업 분야를 바꿔도 사람은 같다', () => {
    const c = cfg('SAME-0001'), a = dealDeck(c, 1).ids, b = dealDeck(c, 2).ids
    expect(a).toEqual(dealDeck(c, 1).ids)
    expect(a.map(x => x.split('@')[0])).toEqual(b.map(x => x.split('@')[0]))
  })
  it('새 공고는 이미 본 사람을 다시 부르지 않는다', () => {
    const c = cfg('POST-0001'), deck = dealDeck(c, 1).ids, p = postingIds(c, 1, 5, deck)
    expect(p).toHaveLength(4)
    expect(p).toEqual(postingIds(c, 1, 5, deck))
    for (const x of p) expect(deck).not.toContain(x)
  })
  it('연습판 10명은 문서 표의 수치 그대로다', () => {
    const a = resolveCandidate('T-A@1')!, d = resolveCandidate('T-D@2')!
    expect(TUTORIAL).toHaveLength(10)
    expect(SKILLS.map(k => a.skills[k])).toEqual([94, 72, 68, 59, 49, 44, 24, 56, 23, 73, 83, 64])
    expect([a.salary, d.salary]).toEqual([520, 570])
    expect(d.skills.SEC).toBe(96)
  })
})

describe('정보 공개', () => {
  it('같은 시장을 묻는 질문에도 열 사람이 저마다 다르게 답한다', () => {
    let same = 0
    for (let i = 0; i < 200; i++) {
      const l = dealDeck(cfg(seedFromNumber(i)), i % 10).ids.map(x => resumeOf(x)!.questions[2].a)
      expect(l.join(' ')).not.toMatch(/[{}]|undefined/)
      same += 10 - new Set(l).size
    }
    expect(same / 200).toBeLessThan(1)
  })
  it('구간은 실제 값을 늘 포함하고, 확인할수록 좁아지고, 다시 물어도 같다', () => {
    for (let i = 0; i < 80; i++) for (const k of SKILLS) {
      const id = `${coreId(i * 7)}@1`, t = resolveCandidate(id)!.skills[k]
      const w = ([0, 1, 2] as const).map(l => skillRange('SEED', id, k, l))
      for (const r of w) { expect(r.lo).toBeLessThanOrEqual(t); expect(r.hi).toBeGreaterThanOrEqual(t) }
      expect(w[2].hi - w[2].lo).toBeLessThanOrEqual(w[0].hi - w[0].lo)
      expect(skillRange('SEED', id, k, 1)).toEqual(w[1])
    }
    expect(EVIDENCE_WIDTH.slice(0, 3)).toEqual([15, 9, 4])
  })
  it('표준 조건은 모두 수락하고, 낮춘 조건은 능력을 바꾸지 않는다', () => {
    const c = cfg()
    let yes = 0
    for (let i = 0; i < 200; i++) { expect(offerAccepted(c, `${coreId(i)}@1`, 'standard')).toBe(true); if (offerAccepted(c, `${coreId(i)}@1`, 'lean')) yes++ }
    expect(yes).toBeGreaterThan(50); expect(yes).toBeLessThan(150)
  })
  it('이력서에 학력·나이·성별·출신 항목이 없다', () => {
    for (let i = 0; i < 900; i += 3) { const r = JSON.stringify(resumeOf(`${coreId(i)}@2`)); expect(r).not.toMatch(/대학교|학벌|명문|나이|성별|고향/) }
  })
})

describe('이력서 서식', () => {
  it('열 가지를 모두 쓰고, 직무마다 셋이고, 첫 판의 열 명은 하나씩이다', () => {
    const used: Record<string, number> = {}, byJob: Record<string, Set<string>> = {}
    for (let n = 0; n < CORE_COUNT; n++) {
      const c = coreAt(n), f = formOf(c.id)
      expect(FORMS[f], c.id).toBeTruthy()
      expect(formOf(c.id + '@3')).toBe(f) // 문맥 변형도 같은 종이를 쓴다
      used[f] = (used[f] ?? 0) + 1
      ;(byJob[resolveCandidate(c.id + '@0')!.archetypeId] ??= new Set()).add(f)
    }
    expect(Object.keys(used).sort()).toEqual(Object.keys(FORMS).sort())
    expect(Math.min(...Object.values(used))).toBeGreaterThan(CORE_COUNT * 0.05)
    expect(Object.keys(byJob)).toHaveLength(ARCHETYPES.length)
    for (const s of Object.values(byJob)) expect(s.size).toBe(3)
    expect(new Set(TUTORIAL.map(c => formOf(c.id))).size).toBe(10)
  })
})
