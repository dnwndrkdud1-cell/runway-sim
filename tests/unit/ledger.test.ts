import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { Book, dealDeck, fixedCosts, runway, startGame, tick, type GameConfig } from '../../src/engine'
import { alloc, cfg, hire, ledgerProblems, playBot, setupOf } from './helpers'

const scripted = (receipts: { month: number; amount: number; kind: 'advance' | 'balance' }[]): GameConfig => cfg('FIXT-000A', {
  capital: 15000, fixture: { fixedMonthlyCost: 4500, noEvents: true, noMarket: true, scripted: [{ id: 'FA', client: '새벽두시물류', amount: 8000, acceptMonth: 3, receipts }] },
})
const run = (c: GameConfig, n: number) => {
  let s = startGame(c, setupOf()).state
  const out = [s]
  for (let t = 1; t <= n && s.phase !== 'ended'; t++) { s = tick(s, { month: t }); out.push(s) }
  return out
}

describe('A. 같은 계약, 입금 약정만 다른 두 판', () => {
  it('선금이 없으면 M4에 3,000만원이 모자란다', () => {
    const s = run(scripted([{ month: 5, amount: 8000, kind: 'balance' }]), 5)
    expect(s.slice(1, 4).map(x => x.cash)).toEqual([10500, 6000, 1500])
    expect(s[4].cash).toBe(0)
    expect(s[4].payables.reduce((a, p) => a + p.amount, 0)).toBe(3000)
    expect(s[4].phase).toBe('crisis')
    expect(s[4].log.some(l => l.kind === 'crisis' && l.p.owed === 3000)).toBe(true)
    // 매출은 M3에 인식되고 그때 현금은 늘지 않는다
    expect(s[3].months[2].revenue).toBe(8000)
    expect(s[3].months[2].inflow).toBe(0)
    expect(s[3].months[2].receivable).toBe(8000)
    expect(s[5].cash).toBe(500)
    expect(s[5].payables).toHaveLength(0)
  })
  it('선금 4,000을 받으면 급여일을 넘기지 않는다', () => {
    const s = run(scripted([{ month: 1, amount: 4000, kind: 'advance' }, { month: 5, amount: 4000, kind: 'balance' }]), 5)
    expect(s.slice(1).map(x => x.cash)).toEqual([14500, 10000, 5500, 1000, 500])
    expect(s.every(x => x.phase === 'running')).toBe(true)
    // 검수 전에는 선수금, 매출은 0
    expect(s[1].months[0]).toMatchObject({ revenue: 0, deferred: 4000, receivable: 0 })
    expect(s[3].months[2]).toMatchObject({ revenue: 8000, deferred: 0, receivable: 4000 })
  })
  it('두 판의 계약금액·시장은 같고 처음 달라지는 달은 1개월차다', () => {
    const a = run(scripted([{ month: 5, amount: 8000, kind: 'balance' }]), 5), b = run(scripted([{ month: 1, amount: 4000, kind: 'advance' }, { month: 5, amount: 4000, kind: 'balance' }]), 5)
    expect(a[5].market).toEqual(b[5].market)
    expect(a.findIndex((x, i) => x.cash !== b[i].cash)).toBe(1)
    expect(a[5].months.reduce((x, m) => x + m.revenue, 0)).toBe(b[5].months.reduce((x, m) => x + m.revenue, 0))
  })
  it('문서에 딸린 장부 파일이 지금 엔진의 장부와 한 줄도 다르지 않다', () => {
    for (const [name, receipts] of [['no-advance', [{ month: 5, amount: 8000, kind: 'balance' as const }]], ['advance', [{ month: 1, amount: 4000, kind: 'advance' as const }, { month: 5, amount: 4000, kind: 'balance' as const }]]] as const) {
      const file = readFileSync(`docs/fixtures/ledger-A-${name}.csv`, 'utf8').replace(/^\ufeff/, '').trim().split('\n\n').map(b => b.split('\n').slice(1)), s = run(scripted([...receipts]), 5)[5]
      expect(file[0]).toEqual(s.ledger.map(r => [r.month, r.day, r.label, r.in, r.out, r.balance].join(',')))
      expect(file[1]).toEqual(s.months.map(m => [m.month, m.opening, m.inflow, m.outflow, m.closing, m.revenue, m.deferred, m.receivable, m.payable].join(',')))
    }
  })
})

describe('J. 용도 제한 지원금', () => {
  it('총현금은 늘지만 가용 현금은 그대로이고, 지정 비용에만 쓰인다', () => {
    let s = startGame(cfg('FIXT-000J', { fixture: { noEvents: true, noMarket: true, noCosts: true, grants: [{ month: 1, amount: 1000 }] } }), setupOf()).state
    s = tick(s, { month: 1 })
    expect(s.cash).toBe(11000)
    expect(s.restricted).toBe(1000)
    expect(s.months[0].available).toBe(10000)
    const b = new Book(s, 2)
    b.pay({ id: 'x-direct', category: 'direct', label: '장비', amount: 300 }, 5)
    expect([s.cash, s.restricted]).toEqual([10700, 700])
    b.pay({ id: 'x-wage', category: 'wage', label: '급여', amount: 300 }, 25)
    expect([s.cash, s.restricted]).toEqual([10400, 700]) // 급여에는 제한금을 쓰지 않는다
    s.cash = 700
    const r = b.pay({ id: 'x-wage2', category: 'wage', label: '급여', amount: 200 }, 25)
    expect(r).toEqual({ paid: 0, unpaid: 200 })
  })
})

describe('문서 5장 예시: A+C+G를 고용한 첫 달', () => {
  it('월 고정비 1,821만원, 런웨이 약 5.4개월', () => {
    const s = startGame(cfg('TUTO-0001', { tutorial: true }), setupOf({ hires: hire('T-A@1', 'T-C@1', 'T-G@1'), alloc: { founder: alloc(0, 60, 20, 0, 10, 10) } })).state
    const f = fixedCosts(s)
    expect(f).toMatchObject({ wage: 1260, founder: 250, burden: 151, rent: 80, cloud: 40, misc: 40 })
    expect(f.total).toBe(1821)
    expect((10000 - 150) / f.total).toBeCloseTo(5.41, 1)
    expect(runway(s).months!).toBeCloseTo(10000 / 1821, 2)
  })
})

describe('L. 장부 불변식', () => {
  it('봇 90판의 모든 전표와 월 합계가 맞는다', () => {
    for (const id of ['random', 'balanced', 'expert'] as const) for (let i = 0; i < 30; i++) expect(ledgerProblems(playBot(id, 300 + i).end), `${id} ${i}`).toEqual([])
  })
  it('마지막 달에 지급하지 못한 돈이 남으면 생존으로 세지 않는다', () => {
    // 한 달 168만원씩 쓰면 1억은 59개월까지만 버틴다
    let s = startGame(cfg('LAST-0060', { fixture: { fixedMonthlyCost: 168, noEvents: true, noMarket: true } }), setupOf()).state
    while (s.phase !== 'ended') s = tick(s, { month: s.turn + 1 })
    expect(s.turn).toBe(60)
    expect(s.payables.length).toBeGreaterThan(0)
    expect(s.outcome!.ending).toBe('insolvent')
  })
  it('60개월을 넘겨 진행하지 않는다', () => {
    const { end } = playBot('expert', 5)
    expect(end.turn).toBeLessThanOrEqual(60)
    expect(tick(end, { month: 61 })).toBe(end)
  })
})

describe('이상 입력', () => {
  it('같은 전표 ID는 한 번만 현금에 반영된다', () => {
    const s = startGame(cfg(), setupOf()).state
    const b = new Book(s, 1)
    expect(b.receive('pay-1', 'customer', '입금', 500, 3)).toBe(true)
    expect(b.receive('pay-1', 'customer', '입금', 500, 3)).toBe(false)
    expect(s.cash).toBe(10500)
    for (const bad of [NaN, Infinity, -5, 0]) expect(b.receive('bad' + bad, 'customer', 'x', bad, 3)).toBe(false)
    expect(s.cash).toBe(10500)
  })
  it('아무도 뽑지 않고 대표 급여를 0으로 해도 계산이 깨지지 않는다', () => {
    let s = startGame(cfg('SOLO-0001'), setupOf({ founderPay: 0, side: 'education' })).state
    for (let t = 1; t <= 60 && s.phase !== 'ended'; t++) s = tick(s, { month: t })
    expect(ledgerProblems(s)).toEqual([])
    expect(s.founder.morale).toBeLessThan(70)
  })
  it('열 명을 모두 뽑으면 몇 달 안에 급여를 못 준다', () => {
    const c = cfg('ALL1-0010')
    const ids = dealDeck(c, 1).ids
    let s = startGame(c, setupOf({ hires: hire(...ids), alloc: {} })).state
    expect(s.staff).toHaveLength(10)
    for (let t = 1; t <= 12 && s.phase !== 'ended'; t++) s = tick(s, { month: t })
    expect(s.outcome?.ending).toBe('insolvent')
    expect(ledgerProblems(s)).toEqual([])
  })
})

describe('통장 표시', () => {
  it('날짜는 기록 순서대로 뒤로만 가고, 묶어서 보여줘도 합계와 마지막 잔액이 원장과 같다', async () => {
    const { summarizeRows } = await import('../../src/ui/components/Passbook')
    const { playBot } = await import('./helpers')
    for (const id of ['random', 'balanced', 'expert'] as const) for (let i = 0; i < 6; i++) {
      const { end } = playBot(id, i)
      for (const m of end.months) {
        const rows = end.ledger.filter(r => r.month === m.month)
        for (let k = 1; k < rows.length; k++) expect(rows[k].day).toBeGreaterThanOrEqual(rows[k - 1].day)
        const lines = summarizeRows(rows)
        expect(lines.reduce((a, l) => a + l.in, 0)).toBe(m.inflow)
        expect(lines.reduce((a, l) => a + l.out, 0)).toBe(m.outflow)
        expect(new Set(lines.map(l => l.id)).size).toBe(lines.length)
      }
    }
  })
})
