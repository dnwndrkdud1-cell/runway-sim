import { describe, expect, it } from 'vitest'
import { ROLES, SCENARIO, SECTORS, bottlenecks, causalChain, dealDeck, estimateSkills, resolveCandidate, startGame, teamMetrics, tick, type GameState } from '../../src/engine'
import copy from '../../data/copy.ko.json' with { type: 'json' }
import evidence from '../../data/evidence.v1.json' with { type: 'json' }
import { EVENTS } from '../../src/engine/data'
import { cardData, cardText } from '../../src/share/card'
import { decodeChallenge, encodeChallenge } from '../../src/state/challenge'
import { validateRun } from '../../src/state/save'
import { recommend, withPlan } from '../../src/ui/derive'
import { STOP_NAME, advance, configOf, deskOf, emptyPlan, newDraft, previewState, recontext, setupPlan, suggested, type Game } from '../../src/ui/store'
import { chainText, logText, reviewText, tpl, won, wonShort } from '../../src/ui/text'
import { allocSum, digest, replay } from '../../src/engine'
import { playBot } from './helpers'

describe('시작 조건', () => {
  it('도전 과제와 주간 시드는 모두 쓸 수 있는 덱과 코드를 만든다', () => {
    for (const c of [...SCENARIO.challenges.map(x => ({ seed: x.seed, difficulty: x.difficulty as 'normal', capital: x.capital })), ...SCENARIO.weekly.map(seed => ({ seed, difficulty: 'normal' as const, capital: 10000 }))]) {
      const r = decodeChallenge(encodeChallenge(c))
      expect(r.ok && r.value).toEqual(c)
      const d = dealDeck(c, 1)
      expect(d.ids.length).toBe(10)
      expect(d.fallback).toBe(false)
    }
  })
  it('10억 시나리오만 외부 지분 20%로 시작하고 지분 합은 언제나 100%', () => {
    for (const c of SCENARIO.capitals) {
      const s = startGame({ ...configOf(newDraft({ seed: 'CAP-TEST' })), capital: c.id }, setupPlan(newDraft())).state
      expect(s.cash).toBe(c.id)
      expect(s.cap.reduce((a, h) => a + h.bp, 0)).toBe(10000)
      expect(s.cap.find(h => h.id === 'founder')!.bp).toBe(c.id === 100000 ? 8000 : 10000)
    }
  })
})

describe('화면과 엔진 사이', () => {
  it('팀 짜기 미리보기는 숨은 수치가 아니라 추정치만 쓴다', () => {
    const d = newDraft({ seed: 'HIDE-0001' }), ids = deskOf(d).slice(0, 3)
    d.picks = ids.map(id => ({ id, offer: 'standard' }))
    const s = previewState(d)
    for (const p of s.staff) {
      expect(p.skills).toEqual(estimateSkills('HIDE-0001', p.id, 0))
      expect(p.skills).not.toEqual(resolveCandidate(p.id)!.skills)
    }
    for (const a of Object.values(suggested(d))) expect(allocSum(a)).toBeLessThanOrEqual(100)
  })
  it('세부 시장을 바꿔도 같은 사람의 면접 기록과 선택이 따라온다', () => {
    const d = newDraft({ seed: 'MOVE-0001' })
    const id = deskOf(d)[0]
    d.opened = [id]; d.interviews = [id]; d.picks = [{ id, offer: 'standard' }]
    const x = { ...d, sector: 'gov' as const, ...recontext(d, 2) }
    expect(x.picks[0].id).toBe(id.replace(/@\d$/, '@2'))
    expect(deskOf(x)).toContain(x.interviews[0])
  })
  it('석 달 진행은 조용한 달만 넘기고, 그 판을 다시 계산하면 같다', () => {
    for (const pace of ['standard', 'fast'] as const) for (let i = 0; i < 8; i++) {
      const { run } = playBot('balanced', i)
      let g: Game = { id: 'g', run: { ...run, plans: [] }, state: startGame(run.config, run.setup).state, pace }
      let steps = 0
      while (g.state.phase !== 'ended' && steps++ < 70) {
        const before = g.state.turn
        g = advance(g, emptyPlan(g.state), 3).game
        expect(g.state.turn).toBeGreaterThan(before)
        expect(g.state.turn - before).toBeLessThanOrEqual(3)
        expect(g.run.plans.length).toBe(g.state.turn)
      }
      expect(digest(replay(g.run))).toBe(digest(g.state))
    }
  })
  it('압축 속도는 60개월을 마흔 번 안쪽의 결재로 넘기고, 대신 고른 달에는 표시를 남긴다', () => {
    let full = 0
    for (let i = 0; i < 12; i++) {
      const { run } = playBot('expert', i, { capital: 100000 })
      let g: Game = { id: 'g', run: { ...run, plans: [] }, state: startGame(run.config, run.setup).state, pace: 'fast' }, n = 0
      while (g.state.phase !== 'ended') { const r = advance(g, { ...emptyPlan(g.state), ...(g.state.turn ? {} : { autoSign: 'capacity' as const }) }, 3); g = r.game; n++; if (r.stop) expect(STOP_NAME[r.stop].length).toBeGreaterThan(5) }
      if (g.state.turn < 60) continue
      full++
      expect(n).toBeLessThanOrEqual(40) // 파도 4, 기회와 악재 14, 인사 시즌 4, 회고 4는 대신 정해 주지 않는다
      expect(g.run.plans.filter(p => p.auto).length).toBe(60 - n)
      expect(validateRun(JSON.parse(JSON.stringify(g.run))).plans.filter(p => p.auto).length).toBe(60 - n)
    }
    expect(full).toBeGreaterThan(3)
  })
})

describe('글', () => {
  const games: GameState[] = []
  for (const id of ['random', 'balanced', 'expert', 'growth', 'vc'] as const) for (let i = 0; i < 30; i++) games.push(playBot(id, i).end)

  it('실제 판에서 나온 모든 기록에 문장이 있고 빈칸이 남지 않는다', () => {
    const kinds = new Set<string>()
    for (const s of games) for (const l of s.log) {
      kinds.add(l.kind)
      const t = logText(l)
      expect(t, l.kind).not.toMatch(/[{}]|undefined|NaN|\s{2}/)
      expect(t, l.kind).not.toBe(l.kind)
      expect(t, `${l.kind}: ${t}`).not.toMatch(/^\s*$/)
    }
    expect(kinds.size).toBeGreaterThan(38)
  })
  it('결말·회고·사슬·경고 문장도 빈칸 없이 채워진다', () => {
    for (const s of games) {
      for (const m of s.milestones) for (const a of m.answers) expect(reviewText(a.key, a.ok, a.p)).not.toMatch(/[{}]|undefined|NaN/)
      expect((copy.ending as Record<string, unknown>)[s.outcome!.ending]).toBeTruthy()
      void chainText
    }
    for (const e of EVENTS) for (const t of [e.headline, e.body, e.lesson, ...e.choices.flatMap(c => [c.label, c.trade])]) expect(t).not.toMatch(/undefined|TODO|lorem/i)
    expect(tpl('{a|이/가} {b|만}', { a: '새벽두시물류', b: 12480 })).toBe('새벽두시물류가 1억 2,480만원')
    expect([won(0), won(-350), won(20000), wonShort(12480), wonShort(131415)]).toEqual(['0만원', '−350만원', '2억원', '1.25억', '13.1억'])
  })
  it('사건의 근거 번호는 모두 출처 목록에 있고, 확인 못 한 수치는 사실로 적지 않는다', () => {
    const ids = new Set(evidence.entries.map(e => e.id))
    for (const e of EVENTS) expect(ids.has(e.ref), e.id).toBe(true)
    for (const e of evidence.entries) {
      expect(e.sourceUrl).toMatch(/^https:\/\//)
      if (e.status === 'channel') expect(e.observedFact).toBe('')
      else expect(e.sourceDate).not.toBe('')
      expect(e.scenarioAssumption.length).toBeGreaterThan(10)
    }
  })
  it('공유 카드에는 결산 수치만 있고 이름·회사·거래처가 없다', () => {
    for (const s of games) {
      const d = cardData(s, '결말', ['계약 조건: 제시 조건대로 서명']), t = cardText(d) + d.rows.flat().join(' ') + d.headline
      expect(t).toContain(String(s.outcome!.month))
      expect(d.rows[0][1]).toBe(won(s.outcome!.finalCash).replace('억원', '억원'))
      if (s.outcome!.valuation.na) expect(d.rows[3][1]).toBe('산정 불가')
      expect(d.grid.filter(x => x !== 'none').length).toBe(s.turn)
      for (const n of [s.companyName, ...s.staff.map(p => `${p.alias}님`), ...s.closed.slice(0, 20).map(c => c.client)]) expect(t).not.toContain(n)
    }
  })
  it('급여로 못 쓰는 지원금을 쥐고 문을 닫은 판은 그 까닭을 말한다', () => {
    const s = structuredClone(games.find(g => g.outcome!.ending === 'insolvent' && g.outcome!.payable > 0)!)
    s.restricted = 2857; s.cash = 2857; s.outcome!.finalCash = 2857
    const last = causalChain(s).at(-1)!
    expect(chainText(last.kind, last.p)).toContain('2,857만원은 쓸 곳이 정해진 지원금')
    expect(cardData(s, '지급불능', []).rows[0]).toEqual(['마지막 현금(지원금 포함)', '2,857만원'])
    s.restricted = 0
    expect(chainText(last.kind, causalChain(s).at(-1)!.p)).not.toContain('지원금')
  })
  it('추천 배분을 따른 팀은 곧바로 장부 없는 통장이 되지 않는다', () => {
    let n = 0
    for (const s of games.flatMap((_, i) => (i % 5 ? [] : [playBot('balanced', i).states[4]])).filter(x => x && x.phase !== 'ended')) {
      const alloc = recommend(s), next = withPlan(s, { month: s.turn + 1, alloc })
      for (const id in alloc) expect(ROLES.reduce((a, r) => a + alloc[id][r], 0)).toBeLessThanOrEqual(100)
      expect(bottlenecks(next, teamMetrics(next), 2000).map(b => b.id)).not.toContain('B07')
      n++
    }
    expect(n).toBeGreaterThan(10)
  })
  it('모든 사업 분야에 고객이 돈을 내는 이유와 진짜 위험이 적혀 있다', () => {
    for (const s of SECTORS) { expect(s.why.length).toBeGreaterThan(15); expect(s.risk.length).toBeGreaterThan(15); expect(s.contexts.length).toBe(2) }
    void tick
  })
})
