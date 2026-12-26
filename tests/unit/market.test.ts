import { describe, expect, it } from 'vitest'
import { EVENTS, WAVES, WAVE_MONTHS, eventOf, externalSchedule, eventsFor, marketPath, startGame, tick, digest, type MonthPlan } from '../../src/engine'
import { alloc, cfg, hire, setupOf } from './helpers'

const shocks = (hires: string[]) => {
  let s = startGame(cfg('TUTO-SHOK', { tutorial: true, capital: 100000 }), setupOf({ hires: hire(...hires), side: 'diagnosis' })).state
  const demand: number[] = []
  while (s.phase !== 'ended') { s = tick(s, { month: s.turn + 1 }); demand.push(marketPath('TUTO-SHOK', 'normal')[s.turn].demand) }
  const ext = new Set([...EVENTS, ...WAVES].filter(e => e.scope === 'external').map(e => e.id))
  return { ext: s.eventHistory.filter(e => ext.has(e.id)).map(e => `${e.month}:${e.id}`), demand, s }
}

describe('E. 팀을 바꿔도 시장 충격은 같다', () => {
  it('A+C+G와 A+B+D의 외부 사건 순서가 같다', () => {
    const a = shocks(['T-A@1', 'T-C@1', 'T-G@1']), b = shocks(['T-A@1', 'T-B@1', 'T-D@1'])
    const n = Math.min(a.s.turn, b.s.turn)
    expect(n).toBeGreaterThan(20)
    const cut = (l: string[]) => l.filter(x => Number(x.split(':')[0]) <= n)
    expect(cut(a.ext)).toEqual(cut(b.ext))
    expect(cut(a.ext).length).toBeGreaterThan(4)
    expect(a.s.months.map(m => m.closing)).not.toEqual(b.s.months.map(m => m.closing))
  })
  it('별칭·회사 이름을 바꿔도 결과가 같다', () => {
    const play = (rename: boolean) => {
      let s = startGame(cfg('NAME-0001'), setupOf({ companyName: rename ? '다른이름' : '시험회사', hires: hire('RN-008@1', 'RN-392@1'), side: 'diagnosis', alloc: { founder: alloc(0, 50, 30, 0, 10, 10), 'RN-008@1': alloc(80, 0, 0, 20, 0, 0), 'RN-392@1': alloc(0, 70, 30, 0, 0, 0) } })).state
      if (rename) s = { ...s, staff: s.staff.map(p => ({ ...p, alias: '무명', archetype: '비공개' })) }
      const offers = (x: typeof s): MonthPlan => ({ month: x.turn + 1, offers: Object.fromEntries(x.contracts.filter(c => c.stage === 'offer').map(c => [c.id, 'sign'])) })
      while (s.phase !== 'ended') s = tick(s, offers(s))
      return { s, d: digest(s) }
    }
    const a = play(false), b = play(true)
    expect(a.d).toBe(b.d)
    expect(a.s.outcome!.score).toBe(b.s.outcome!.score)
  })
  it('월 외부 사건은 최대 1건이고 재발 간격을 지킨다', () => {
    for (let i = 0; i < 40; i++) {
      const sch = externalSchedule('CD-' + i, 'hard')
      const last: Record<string, number> = {}
      sch.forEach((id, t) => { if (!id) return; const e = eventOf(id); if (last[id]) expect(t - last[id]).toBeGreaterThanOrEqual(e.cooldown); last[id] = t })
    }
  })
})

describe('사건 데이터팩', () => {
  it('45종이고 모든 사건에 선택지 2~4개, 기본값, 교훈이 있다', () => {
    expect(EVENTS).toHaveLength(45)
    expect(EVENTS.map(e => e.id)).toEqual(Array.from({ length: 45 }, (_, i) => `E${String(i + 1).padStart(2, '0')}`))
    for (const e of EVENTS) {
      expect(e.choices.length).toBeGreaterThanOrEqual(2)
      expect(e.choices.length).toBeLessThanOrEqual(4)
      expect(e.choices.some(c => c.id === e.def)).toBe(true)
      expect(e.lesson.length).toBeGreaterThan(8)
      if (e.scope === 'external') expect(e.signal, e.id).toBeTruthy()
      if (e.sectors) expect(e.noop, e.id).toBeTruthy()
      for (const c of e.choices) expect(c.trade.length, `${e.id} ${c.id}`).toBeGreaterThan(5)
    }
  })
  it('무단 반출이나 권한 우회 선택지는 존재하지 않는다', () => {
    const t = JSON.stringify(EVENTS.filter(e => ['E13', 'E14', 'E15'].includes(e.id)).flatMap(e => e.choices.map(c => c.label)))
    expect(t).not.toMatch(/그냥 받|몰래|우회|원문을 받/)
  })
})
