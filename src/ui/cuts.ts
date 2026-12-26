import { calendar, eventOf, monthBrief, payableOf, rivalOf, stormCards, waveOf, type GameState } from '../engine'
import { josa, won, wonShort } from './text'

export type CutKind = 'crisis' | 'chance' | 'blow' | 'hr' | 'wave' | 'won' | 'lost' | 'missed' | 'dodged' | 'net' | 'card' | 'move' | 'scam' | 'safe' | 'real' | 'eve' | 'storm' | 'duel' | 'duelWon' | 'duelLost' | 'rope' | 'brink' | 'back' | 'relic' | 'set' | 'gone'
export interface Cut { kind: CutKind; sub: string }
/** 띠 하나가 지나가는 시간과, 결산이 찍힌 뒤 첫 띠까지의 틈(초) */
export const CUT_SEC = 1.7, CUT_WAIT = 0.65
const RESULT: Record<string, CutKind> = { betWon: 'won', betLost: 'lost', betMissed: 'missed', betDodged: 'dodged', scammed: 'scam', scamSeen: 'safe', netWon: 'real', netMissed: 'missed', scamGone: 'dodged', duelWon: 'duelWon', duelLost: 'duelLost', standWon: 'back', relicSet: 'set', haggleLost: 'gone' }
/** 여러 일이 겹친 달에 무엇을 먼저 외치는가 */
const LOUD: CutKind[] = ['back', 'duelWon', 'duelLost', 'scam', 'real', 'won', 'set', 'lost', 'safe', 'gone', 'missed', 'dodged']
const subOf = (l: GameState['log'][number], s: GameState): string => (l.kind === 'duelWon' || l.kind === 'duelLost' ? `${l.p.name}, ${l.p.mine} 대 ${l.p.theirs}` : l.kind === 'standWon' ? `통장에 ${wonShort(s.cash)}원` : l.kind === 'haggleLost' ? `${l.p.client}, ${wonShort(Number(l.p.amount))}원 계약` : String(l.p.name))

/** 이번 달을 열 때 치고 들어올 장면. 걸어 둔 기회의 결과가 먼저, 이번 달에 벌어진 일이 그다음이다. */
export function cutsOf(s: GameState, printed: number): Cut[] {
  const done = printed > 0 ? s.log.filter(l => l.month > s.turn - printed && RESULT[l.kind]).map(l => ({ kind: RESULT[l.kind], sub: subOf(l, s) })).sort((a, b) => LOUD.indexOf(a.kind) - LOUD.indexOf(b.kind)).slice(0, 2) : []
  if (s.phase === 'ended') return done
  // 처음 돈이 밀린 달. 이미 겪고 있는 위기는 다시 외치지 않는다.
  const b = monthBrief(s), rope = b.events.some(x => x.def.rope), storm = b.storm, e = storm ? undefined : b.events.find(x => !x.noop && (x.def.flash || x.def.wave))
  if (b.stand) return [...done.slice(0, 1), { kind: 'brink', sub: `${wonShort(b.stand.need)}원을 구하지 못하면 끝` }]
  if (s.phase === 'crisis' && s.crisisSince === s.turn) done.unshift({ kind: 'crisis', sub: `못 준 돈 ${won(payableOf(s))}` })
  if (rope) done.push({ kind: 'rope', sub: '세 가닥 가운데 하나' })
  if (b.eve) done.push({ kind: 'eve', sub: `${b.events.find(x => x.def.twist)?.def.name ?? ''}, ${calendar(b.month + 1).month}월부터` })
  if (b.duel) done.push({ kind: 'duel', sub: `${rivalOf(s)!.name}, ${b.duel.def.name}` })
  else if (storm) { const c = stormCards(s.config).get(b.month)!; done.push({ kind: 'storm', sub: `${storm.i + 1}/${storm.of}, 악재 ${c.chance ? `${josa(String(c.blows.length), '과/와')} 기회 1` : c.blows.length}` }) }
  if (b.draft) done.push({ kind: 'relic', sub: `${b.draft.length}장 가운데 하나` })
  if (e) done.push({ kind: e.def.wave ? 'wave' : e.def.card ? 'card' : e.def.flash!, sub: e.def.wave ? waveOf(s)?.name ?? eventOf(e.id).name : e.def.name })
  if (b.move) done.push({ kind: 'move', sub: `자리 희망서 ${b.move.items.length}장` })
  if (b.hr) done.push({ kind: 'hr', sub: b.hr.items.some(i => i.scout) ? '스카우트 전화가 울린다' : '한 해의 자리를 정하는 달' })
  return done.slice(0, 3)
}
