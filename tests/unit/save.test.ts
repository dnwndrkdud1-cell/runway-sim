import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { digest, replay } from '../../src/engine'
import { decodeChallenge, encodeChallenge, weeklySeed } from '../../src/state/challenge'
import { MAX_BYTES, cleanName, decodeSave, encodeSave, makeSave } from '../../src/state/save'
import { Vault, type Kv } from '../../src/state/storage'
import { changedText } from '../../src/ui/text'
import { playBot } from './helpers'

class Mem implements Kv { m = new Map<string, string>(); fail = ''; getItem(k: string) { return this.m.get(k) ?? null } setItem(k: string, v: string) { if (this.fail && k.includes(this.fail)) throw new Error('quota'); this.m.set(k, v) } removeItem(k: string) { this.m.delete(k) } }
const at12 = () => { for (let i = 0; ; i++) { const g = playBot('balanced', 90 + i); if (g.end.turn >= 12) { const run = { ...g.run, plans: g.run.plans.slice(0, 12) }; return { run, state: replay(run) } } } }

describe('N. 저장과 복원', () => {
  it('12개월차를 저장하고 되살리면 상태가 같다', () => {
    const { run, state } = at12()
    const r = decodeSave(encodeSave(makeSave(run, state, 's1', '2026-12-25T00:00:00Z')))
    expect(r.ok).toBe(true)
    if (r.ok) { expect(digest(r.state)).toBe(digest(state)); expect(r.changed).toBe(false); expect(r.state.turn).toBe(12) }
  })
  it('진행 속도도 함께 저장되고, 이상한 값이면 버린다', () => {
    const { run, state } = at12(), text = encodeSave(makeSave(run, state, 's1', '', undefined, 'fast'))
    const r = decodeSave(text), odd = decodeSave(text.replace('"pace":"fast"', '"pace":"warp"')), old = decodeSave(encodeSave(makeSave(run, state, 's1', '')))
    expect([r.ok && r.save.pace, odd.ok && odd.save.pace, old.ok && old.save.pace]).toEqual(['fast', undefined, undefined])
  })
  it('1판 저장 파일을 2판으로 옮겨 읽는다', () => {
    const r = decodeSave(readFileSync('docs/fixtures/save.v1.json', 'utf8'))
    expect(r.ok, r.ok ? '' : r.why).toBe(true)
    if (r.ok) { expect(r.save.schema).toBe(2); expect(r.changed).toBe(true); expect(r.state.turn).toBeGreaterThan(0) }
  })
  it('계산식이 바뀐 예전 판이 더 일찍 끝나면 그때까지의 결정으로 되살리고, 같은 판이면 손상으로 본다', () => {
    let i = 0, g = playBot('random', i)
    while (g.end.turn >= 50) g = playBot('random', ++i)
    const longer = { ...g.run, plans: [...g.run.plans, ...[1, 2, 3].map(k => ({ month: g.end.turn + k }))] }
    const file = JSON.parse(encodeSave(makeSave(longer, g.end, 'old', '')))
    expect(decodeSave(JSON.stringify(file)).ok).toBe(false)
    const r = decodeSave(JSON.stringify({ ...file, engine: '1.0.9', digest: 'x' }))
    expect(r.ok, r.ok ? '' : r.why).toBe(true)
    if (r.ok) { expect(r.changed).toBe(true); expect(r.save.run.plans.length).toBe(r.state.turn); expect(decodeSave(encodeSave(r.save)).ok).toBe(true) }
  })
  it('규칙이 바뀌어 위기를 맞게 된 진행 중인 판은 닫지 않고, 위기 석 달 전으로 되돌려 이어 하게 한다', () => {
    let seen = 0
    for (let i = 0; i < 120 && seen < 6; i++) {
      const g = playBot('random', i), at = g.states.findIndex(s => s.phase !== 'running')
      if (g.end.outcome!.ending !== 'insolvent' || at < 6) continue
      seen++
      // 예전 규칙에서는 아직 돌아가던 판이라고 치자
      const file = JSON.parse(encodeSave(makeSave(g.run, g.states[at], 'live', '', undefined, 'fast')))
      const r = decodeSave(JSON.stringify({ ...file, engine: '1.3.0', turn: g.run.plans.length, ending: undefined, digest: 'x' }))
      expect(r.ok, r.ok ? '' : r.why).toBe(true)
      if (!r.ok) continue
      expect(r.back).toEqual({ crisis: at, to: Math.max(0, at - 3) })
      expect(r.state.phase).toBe('running')
      expect(r.state.turn).toBe(Math.max(0, at - 3))
      expect(r.save.run.plans.length).toBe(r.state.turn)
      expect(r.save.pace).toBe('fast')
      expect(changedText(r)).toContain(`${r.back!.to + 1}개월차부터 이어 합니다`)
      // 끝난 판은 되돌리지 않고 지금 규칙의 결과를 보여 준다
      const done = decodeSave(JSON.stringify({ ...file, engine: '1.3.0', ending: 'insolvent', turn: g.run.plans.length, digest: 'x' }))
      expect(done.ok && done.back).toBeFalsy()
      expect(done.ok && done.state.phase).toBe('ended')
      expect(done.ok && changedText(done, { turn: 40, score: 700 })).toContain('그때 40개월, 700점')
    }
    expect(seen).toBeGreaterThan(3)
  })
  it('예전 엔진의 저장이라도 다시 계산한 결과가 똑같으면, 위기 중이던 판까지 그 달 그대로 잇고 바뀌었다고 말하지 않는다', () => {
    let crisis = 0
    for (let i = 0; i < 80; i++) {
      const g = playBot('random', i), at = g.states.findIndex(s => s.phase === 'crisis')
      if (at < 4) continue
      const s = g.states[at], run = { ...g.run, plans: g.run.plans.slice(0, s.turn) }
      const r = decodeSave(JSON.stringify({ ...JSON.parse(encodeSave(makeSave(run, s, 'mid', ''))), engine: '1.5.0' }))
      expect(r.ok, r.ok ? '' : r.why).toBe(true)
      if (!r.ok) continue
      crisis++
      expect([r.changed, r.back, r.state.turn, r.state.phase, r.state.cash]).toEqual([false, undefined, s.turn, 'crisis', s.cash])
    }
    expect(crisis).toBeGreaterThan(5)
  })
  it('망가진 파일·너무 큰 파일·이상한 값은 거절한다', () => {
    const { run, state } = at12()
    const good = JSON.parse(encodeSave(makeSave(run, state, 's1', '')))
    const bad = (f: (x: any) => void) => { const c = structuredClone(good); f(c); return decodeSave(JSON.stringify(c)) }
    expect(decodeSave('{')).toMatchObject({ ok: false })
    expect(decodeSave('[]')).toMatchObject({ ok: false })
    expect(decodeSave('{"app":"other"}')).toMatchObject({ ok: false })
    expect(decodeSave(' '.repeat(MAX_BYTES + 1))).toMatchObject({ ok: false, why: expect.stringContaining('2MB') })
    expect(bad(x => { x.schema = 99 }).ok).toBe(false)
    expect(bad(x => { x.run.config.seed = '<img onerror=1>'; }).ok).toBe(false)
    expect(bad(x => { x.run.config.capital = 1e99 }).ok).toBe(false)
    expect(bad(x => { x.run.setup.alloc.founder.build = 500 }).ok).toBe(false)
    expect(bad(x => { x.run.setup.founderPoints = { SALES: 15, PM: 15, FIN: 15 } }).ok).toBe(false)
    expect(bad(x => { x.run.setup.hires = [{ id: 'RN-999@1', offer: 'standard' }] }).ok).toBe(false)
    expect(bad(x => { x.run.plans[3].month = 9 }).ok).toBe(false)
    expect(bad(x => { x.run.plans[2].ad = -100 }).ok).toBe(false)
    expect(bad(x => { x.run.plans[2].events = JSON.parse('{"__proto__x y":"a"}') }).ok).toBe(false)
  })
  it('회사 이름의 태그와 제어 문자를 지운다', () => {
    expect(cleanName('<b>"좋은"회사</b>\n')).toBe('b좋은회사/b')
    expect(cleanName('가'.repeat(80))).toHaveLength(30)
  })
  it('본 저장이 깨지면 백업으로 되살리고, 쓰기에 실패하면 이전 저장을 지킨다', () => {
    const kv = new Mem(), v = new Vault(kv), { run, state } = at12()
    const run2 = { ...run, plans: run.plans.slice(0, 6) }
    expect(v.put(makeSave(run2, replay(run2), 'a', ''))).toBe(true)
    expect(v.put(makeSave(run, state, 'a', ''))).toBe(true)
    kv.m.set('runway.save.a', '{"broken"')
    const r = v.get('a')
    expect(r.ok && r.restored && r.state.turn).toBe(6)
    kv.fail = '.tmp'
    expect(v.put(makeSave(run, state, 'b', ''))).toBe(false)
    expect(v.list().map(x => x.id)).toEqual(['a'])
  })
  it('다른 판에 영향을 주지 않고 지운다', () => {
    const v = new Vault(new Mem()), { run, state } = at12()
    v.put(makeSave(run, state, 'a', '')); v.put(makeSave(run, state, 'b', ''))
    v.remove('a')
    expect(v.list().map(x => x.id)).toEqual(['b'])
    expect(v.get('b').ok).toBe(true)
  })
})

describe('도전 코드', () => {
  it('왕복 변환되고 시드·판·난이도·자본금만 담는다', () => {
    const c = { seed: 'K7QD-2M9X', difficulty: 'hard' as const, capital: 30000 }
    const t = encodeChallenge(c)
    expect(t).toBe('R4-K7QD-2M9X-H2')
    expect(encodeChallenge({ ...c, difficulty: 'nightmare', months: 12 })).toBe('R4-K7QD-2M9X-X2Y')
    expect(decodeChallenge('r4-k7qd-2m9x-x2y')).toEqual({ ok: true, value: { ...c, difficulty: 'nightmare', months: 12 } })
    expect(decodeChallenge(t)).toEqual({ ok: true, value: c })
    expect(decodeChallenge('https://x.test/run#' + t)).toEqual({ ok: true, value: c })
    expect(decodeChallenge('#s=' + t.toLowerCase())).toEqual({ ok: true, value: c })
  })
  it('잘못된 코드는 이유를 알려 준다', () => {
    for (const bad of ['', 'hello', 'R1-K7QD-2M9X-N1', 'R9-K7QD-2M9X-N1', 'R3-K7QD-2M9X-N1', 'R4-K7QD-2M9X-N7', 'R4-K7QD-2M9X-N1Z', 'R4-<script>-N1', '%E0%A4%A', 'R4-' + 'A'.repeat(60) + '-N1']) {
      const r = decodeChallenge(bad)
      expect(r.ok).toBe(false)
      if (!r.ok) expect(r.why.length).toBeGreaterThan(4)
    }
  })
  it('주간 시드는 시간대와 무관하게 ISO 주차로 정해진다', () => {
    expect(weeklySeed(new Date('2026-12-28T00:30:00Z')).week).toBe(53)
    expect(weeklySeed(new Date('2027-01-04T00:00:00Z')).week).toBe(1)
    expect(weeklySeed(new Date('2026-12-21T00:00:00Z')).seed).toBe(weeklySeed(new Date('2026-12-27T23:59:00Z')).seed)
  })
})
