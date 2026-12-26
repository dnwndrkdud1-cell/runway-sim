import { describe, expect, it } from 'vitest'
import { SCENARIO_VERSION, dailyOf, replay } from '../../src/engine'
import { topTen } from '../../src/state/ranking'
import { makeSave } from '../../src/state/save'
import { Vault, openKv, type Kv } from '../../src/state/storage'
import { persist, type Game } from '../../src/ui/store'
import { playBot } from './helpers'

const KEY = 'runway.ranking.v1'
const { run, end } = playBot('balanced', 13, { scenarioVersion: SCENARIO_VERSION })
const game: Game = { id: 'first', run, state: end, pace: 'standard' }
const memory = () => new Vault(openKv().kv)

describe('브라우저 개인 랭킹', () => {
  it('월말에 나온 점수와 판 정보만 남기고 같은 판은 새로고침 뒤에도 한 번만 적는다', () => {
    const v = memory()
    const before = { ...run, plans: run.plans.slice(0, -1) }
    expect(persist(v, { ...game, run: before, state: replay(before) })).toBe(true)
    expect(v.ranking.list()).toEqual([])
    expect(persist(v, game)).toBe(true)
    const reloaded = new Vault(v.kv), saved = reloaded.get(game.id)
    if (!saved.ok) throw new Error(saved.why)
    expect(saved.changed).toBe(false)
    expect(saved.state.outcome).toEqual(end.outcome)
    persist(reloaded, { ...game, run: saved.save.run, state: saved.state })
    expect(reloaded.ranking.list()).toEqual([{
      id: game.id, engine: end.engineVersion, scenario: end.scenarioVersion, mode: 'long',
      sector: end.sector, difficulty: end.config.difficulty, month: end.turn, ending: end.outcome!.ending, score: end.outcome!.score,
    }])
  })

  it('지난 판 열기, 파일 가져오기, 되감기, 연습판, 미완료 상태에서는 넣지 않는다', () => {
    const v = memory()
    v.put(makeSave(run, end, 'file', ''), { score: 1000 })
    expect(v.get('file').ok).toBe(true)
    persist(v, { ...game, parent: { id: 'other', month: 1, title: '되감기' } })
    v.ranking.record('practice', { ...end, config: { ...end.config, tutorial: true } })
    v.ranking.record('open', { ...end, phase: 'running' })
    v.ranking.record('crisis', { ...end, phase: 'crisis' })
    v.ranking.record('missing', { ...end, outcome: undefined })
    v.ranking.record('mismatch', { ...end, turn: end.turn - 1 })
    expect(v.ranking.list()).toEqual([])
  })

  it('깨진 저장, 과도한 크기, 범위 밖 숫자, 중복, 알 수 없는 값과 임의 필드를 거른다', () => {
    const v = memory()
    for (const bad of ['{', 'null', '"문자열"', '{}', '[' + ' '.repeat(70000) + ']']) {
      v.kv.setItem(KEY, bad)
      expect(v.ranking.list()).toEqual([])
    }
    v.ranking.record('ok', end)
    const [row] = v.ranking.list()
    const bad = [{ score: -1 }, { score: 1001 }, { score: 5.5 }, { score: '100' }, { month: 0 }, { month: 61 },
      { mode: 'daily', month: 13 }, { mode: 'short', month: 13 }, { mode: 'bad' }, { difficulty: 'demo' },
      { sector: 'x' }, { ending: 'toString' }, { engine: '' }, { id: 'z'.repeat(41) }, { id: '<b>' }]
    v.kv.setItem(KEY, JSON.stringify([null, 123, {}, ...bad.map((x, i) => ({ ...row, id: 'bad' + i, ...x })), { ...row, name: '저장 안 함' }, row]))
    expect(v.ranking.list()).toEqual([row])
  })

  it('난이도와 판 종류별로 열 자리만 보관하며 전체 순위도 열 자리까지 보여 준다', () => {
    const v = memory()
    for (let i = 0; i < 14; i++) {
      const g = playBot('balanced', i, { scenarioVersion: SCENARIO_VERSION })
      v.ranking.record('long' + i, g.end)
    }
    const normal = v.ranking.list()
    expect(normal.length).toBe(10)
    const hard = playBot('balanced', 1, { scenarioVersion: SCENARIO_VERSION, difficulty: 'hard' })
    const short = playBot('balanced', 1, { scenarioVersion: SCENARIO_VERSION, months: 12 })
    const daily = playBot('balanced', 1, dailyOf('2026-12-28').config)
    v.ranking.record('hard', hard.end)
    v.ranking.record('short', short.end)
    v.ranking.record('daily', daily.end)
    const all = v.ranking.list()
    expect(all).toHaveLength(13)
    expect(topTen(all, 'long', 'normal')).toEqual(normal)
    expect(topTen(all, 'long', 'hard')[0].id).toBe('hard')
    expect(topTen(all, 'long', 'all')).toHaveLength(10)
    expect(topTen(all, 'short', 'all').map(r => r.id)).toEqual(['short'])
    expect(topTen(all, 'daily', 'all').map(r => r.id)).toEqual(['daily'])
    expect(all.map(r => r.score)).toEqual(all.map(r => r.score).sort((a, b) => b - a))
  })

  it('동점일 때 생존 개월 수, 기록 순서로 정하고 최하위부터 밀어낸다', () => {
    const v = memory()
    v.ranking.record('first', end)
    const [row] = v.ranking.list()
    const rows = Array.from({ length: 14 }, (_, i) => ({ ...row, id: 'g' + i, month: i === 2 ? 60 : 8, score: i === 13 ? 1000 : 0 }))
    v.kv.setItem(KEY, JSON.stringify(rows))
    expect(v.ranking.list().map(x => x.id)).toEqual(['g13', 'g2', 'g0', 'g1', 'g3', 'g4', 'g5', 'g6', 'g7', 'g8'])
  })

  it('랭킹만 지워도 저장과 설정은 유지하며 전체 초기화에는 랭킹도 포함한다', () => {
    const v = memory()
    persist(v, game)
    for (const k of ['codex', 'prefs', 'daily', 'draft', 'played'] as const) v.write(k, { keep: true })
    const keys = ['index', 'save.first', 'codex', 'prefs', 'daily', 'draft', 'played']
    const snapshot = () => keys.map(k => v.kv.getItem('runway.' + k))
    const before = snapshot()
    expect(v.ranking.clear()).toBe(true)
    expect(v.get(game.id).ok).toBe(true)
    expect(snapshot()).toEqual(before)
    expect(new Vault(v.kv).ranking.list()).toEqual([])
    v.ranking.record('again', end)
    v.remove(game.id)
    expect(v.ranking.list()).toHaveLength(1)
    v.wipe()
    expect(v.kv.getItem(KEY)).toBeNull()
  })

  it('임시 저장만 되거나 랭킹 쓰기와 삭제가 막혀도 본 저장은 정상으로 남는다', () => {
    const { kv, durable } = openKv()
    expect(durable).toBe(false)
    const temporary = new Vault(kv)
    persist(temporary, game)
    expect(temporary.ranking.list()).toHaveLength(1)
    expect(memory().ranking.list()).toEqual([])
    const fail = () => { throw new Error('저장 공간 부족') }
    const blocked: Kv = {
      getItem: k => kv.getItem(k),
      setItem: (k, x) => k === KEY ? fail() : kv.setItem(k, x),
      removeItem: k => k === KEY ? fail() : kv.removeItem(k),
    }
    const v = new Vault(blocked)
    expect(persist(v, { ...game, id: 'other' })).toBe(true)
    expect(v.get('other').ok).toBe(true)
    expect(v.ranking.failedId).toBe('other')
    expect(v.ranking.clear()).toBe(false)
    expect(v.ranking.list().map(x => x.id)).toEqual(['first'])
    blocked.getItem = fail
    expect(v.ranking.list()).toEqual([])
  })
})
