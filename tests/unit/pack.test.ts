import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { open, pack } from '../../src/content/pack'
import { ROSTER } from '../../src/content/roster/index'
import { TUTORIAL } from '../../src/content/roster/tutorial'

const back = (l: unknown[][]) => open(JSON.parse(JSON.stringify(pack(l))))
describe('긴 글 묶기', () => {
  it('직무, 연습판, 사건, 폭풍, 문구, 출처를 묶었다 풀면 처음과 같다', () => {
    const json = (f: string) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url), 'utf8')), { events, waves, flash, contacts } = json('events.v1.json'), { vars, duels, life, stand, suits, relics, rivals } = json('storms.v1.json')
    const all = [ROSTER, TUTORIAL, events, waves, flash, contacts, vars, duels, [life], stand, suits, relics, rivals, [json('copy.ko.json')], [json('evidence.v1.json')]]
    expect(back(all)).toEqual(all)
    expect(pack(all).text.length).toBeLessThan(JSON.stringify(all).length)
  })
  it('빈 칸, 없는 칸, 길이가 다른 묶음, 섞인 값, 영문과 물결표도 그대로 돌아온다', () => {
    const odd = [[{ a: '가~나 ABC_#', b: [1, 2], c: { d: '끝' } }, { a: '', b: [], e: null }, { a: '다|라', b: [3], c: { d: '~~' }, f: true }], [['하나', '둘'], ['셋']], [], [1, '둘', null], [{}, {}]]
    expect(back(odd)).toEqual(odd)
  })
  it('줄바꿈이 든 글은 조용히 망가뜨리지 않고 멈춘다', () => { expect(() => pack([['가\n나']])).toThrow() })
})
