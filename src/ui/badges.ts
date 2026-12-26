import { calm, chancesMet, isOld, lastOf, metPeople, setsOf, stormTally, waveOf, wavesMet, type GameState } from '../engine'
import type { ArtId } from './pixel/art'
import { wonShort } from './text'

/** 훈장. 장부와 기록에서 확인되는 일에만 준다. 게임 계산에는 아무 영향이 없다. */
export interface Badge { id: string; name: string; desc: string; todo: string; art: ArtId; got: (s: GameState) => boolean }
const run = (s: GameState, n: number, ok: (m: GameState['months'][number]) => boolean) => { let k = 0; for (const m of s.months) { k = ok(m) ? k + 1 : 0; if (k >= n) return true } return false }
const SIGNED = ['signed', 'review', 'accepted', 'closed']
const alive = (s: GameState, n: number) => s.turn >= n && !(s.outcome?.ending === 'insolvent' && s.turn === n)
export const BADGES: Badge[] = [
  { id: 'payday', name: '첫 급여일', desc: '첫 달 급여를 모두 지급했다', todo: '첫 달 급여를 모두 지급하기', art: 'coin', got: s => s.turn >= 1 && s.months[0].payable === 0 },
  { id: 'sign', name: '첫 서명', desc: '고객과 첫 계약을 맺었다', todo: '고객이 보낸 계약 제안에 서명하기', art: 'mail', got: s => [...s.contracts, ...s.closed].some(c => c.kind !== 'side' && SIGNED.includes(c.stage)) },
  { id: 'accept', name: '검수 통과', desc: '첫 결과물이 검수를 통과했다', todo: '결과물을 검수에 통과시키기', art: 'stamp', got: s => s.paidWins > 0 },
  { id: 'black', name: '첫 흑자 달', desc: '벌어서 통장이 늘어난 달', todo: '한 달이라도 통장 늘리기', art: 'bank', got: s => s.months.some(m => m.opNet > 0) },
  { id: 'black3', name: '석 달 연속 흑자', desc: '석 달 이어서 통장이 늘었다', todo: '석 달 이어서 통장 늘리기', art: 'star', got: s => run(s, 3, m => m.opNet > 0) },
  { id: 'launch', name: '이륙', desc: '제품을 세상에 내놓았다', todo: '기준을 채워 제품 내놓기', art: 'plane', got: s => s.product.released },
  { id: 'repeat', name: '다시 찾은 손님', desc: '한 번 만난 고객이 또 왔다', todo: '한 번 만난 고객이 또 오게 하기', art: 'heart', got: s => s.repeatWins > 0 },
  { id: 'five', name: '다섯이 한 방에', desc: '팀원이 다섯 명이 되었다', todo: '팀원 다섯 명 채우기', art: 'paper', got: s => s.staff.length >= 5 },
  { id: 'mix5', name: '손발이 맞는다', desc: '한 판에서 조합식 5개를 이뤘다', todo: '한 판에서 조합식 5개 이루기', art: 'puzzle', got: s => s.seenSynergies.length >= 5 },
  { id: 'triple', name: '세 배의 통장', desc: '통장이 시작 자본의 세 배가 되었다', todo: '통장을 시작 자본의 세 배로', art: 'gem', got: s => s.cash >= s.config.capital * 3 },
  { id: 'back', name: '돌아온 급여일', desc: '밀린 돈을 갚고 석 달을 더 버텼다', todo: '밀린 돈을 갚고 석 달 버티기', art: 'shield', got: s => s.months.some((m, i) => m.payable > 0 && s.months.length >= i + 4 && s.months.slice(i + 1, i + 4).every(x => x.payable === 0)) },
  { id: 'y1', name: '1년 생존', desc: '열두 번의 급여일을 넘겼다', todo: '열두 번의 급여일 넘기기', art: 'cal', got: s => alive(s, 12) },
  { id: 'y3', name: '3년 생존', desc: '서른여섯 번의 급여일을 넘겼다', todo: '서른여섯 번의 급여일 넘기기', art: 'flame', got: s => alive(s, 36) },
  { id: 'y5', name: '5년 생존', desc: '예순 번의 급여일을 모두 넘겼다', todo: '예순 번의 급여일 넘기기', art: 'trophy', got: s => alive(s, 60) },
  { id: 'wave', name: '파도를 넘은 해', desc: '파도가 온 해에도 작년만큼 남겼다', todo: '파도가 온 해에 작년만큼 남기기', art: 'wave', got: s => wavesMet(s).won > 0 },
  { id: 'wave4', name: '네 번의 파도', desc: '한 판에서 파도 네 번을 모두 넘었다', todo: '한 판에서 파도 네 번을 모두 넘기', art: 'sail', got: s => wavesMet(s).won === 4 },
  { id: 'ride', name: '막차를 탔다', desc: '걸어 본 기회가 통했다', todo: '이번 달만 열리는 기회를 타서 통하기', art: 'ticket', got: s => chancesMet(s).won > 0 },
  { id: 'cool', name: '잘 보냈다', desc: '보낸 기회 두 번이 빈손으로 끝났다', todo: '빗나갈 기회를 두 번 알아보고 보내기', art: 'umbrella', got: s => chancesMet(s).dodged >= 2 },
  { id: 'sharp', name: '사기를 피했다', desc: '모임에서 만난 사기꾼을 알아보았다', todo: '모임에서 만난 사기꾼 알아보기', art: 'glass', got: s => metPeople(s).dodged > 0 },
  { id: 'fee', name: '수업료', desc: '사기를 당하고도 한 해를 더 버텼다', todo: '사기를 당하고도 한 해 더 버티기', art: 'mask', got: s => s.log.some(l => l.kind === 'scammed' && alive(s, l.month + 12)) },
  { id: 'wide', name: '발이 넓은 대표', desc: '모임에서 만난 진짜 두 사람과 손을 잡았다', todo: '모임에서 진짜인 사람 두 명과 손잡기', art: 'card', got: s => metPeople(s).real >= 2 },
  { id: 'seat', name: '제자리를 찾아 주었다', desc: '한 판에서 세 사람을 가고 싶던 자리로 보냈다', todo: '인사이동에서 세 사람을 희망 자리로 보내기', art: 'swap', got: s => s.log.filter(l => l.kind === 'moved' && Number(l.p.want)).length >= 3 },
  { id: 'chief', name: '첫 팀장', desc: '함께 버틴 사람을 팀장으로 세웠다', todo: '인사 시즌에 팀장 세우기', art: 'crown', got: s => s.log.some(l => l.kind === 'hrPromote') },
  { id: 'stay', name: '남아 준 사람', desc: '스카우트 제의를 받은 사람이 남았다', todo: '스카우트 제의를 받은 사람 붙잡기', art: 'rosette', got: s => s.log.some(l => l.kind === 'scoutStay') },
  { id: 'storm1', name: '첫 폭풍', desc: '악재와 기회가 몰려온 달들을 지나왔다', todo: '첫 폭풍을 끝까지 넘기기', art: 'storm', got: s => stormTally(s).storms > 0 },
  { id: 'storm5', name: '비가 그칠 때까지', desc: '한 판에서 폭풍 다섯 번을 모두 지났다', todo: '한 판에서 폭풍 다섯 번을 모두 넘기기', art: 'umbrella', got: s => stormTally(s).storms >= 5 },
  { id: 'duel1', name: '한 판 승', desc: '맞수와의 맞대결에서 처음 이겼다', todo: '맞수와의 맞대결에서 이기기', art: 'duel', got: s => stormTally(s).won > 0 },
  { id: 'duel4', name: '맞수가 고개를 숙였다', desc: '한 판에서 맞대결을 네 번 이겼다', todo: '한 판에서 맞대결 네 번 이기기', art: 'horn', got: s => stormTally(s).won >= 4 },
  { id: 'race', name: '올해는 우리가', desc: '맞수보다 많이 번 해가 있다', todo: '한 해 동안 맞수보다 많이 벌기', art: 'purse', got: s => stormTally(s).races > 0 },
  { id: 'set', name: '한 벌', desc: '같은 무늬 비법 셋을 모았다', todo: '같은 무늬 비법 셋 모으기', art: 'scroll', got: s => setsOf(s).length > 0 },
  { id: 'rope', name: '줄을 놓지 않았다', desc: '동아줄을 잡고 여섯 달을 더 버텼다', todo: '동아줄을 잡고 여섯 달 버티기', art: 'rope', got: s => s.log.some(l => l.kind === 'rope' && alive(s, l.month + 6)) },
  { id: 'brink', name: '벼랑 끝에서', desc: '마지막 승부로 밀린 돈을 모두 갚았다', todo: '마지막 승부로 살아 돌아오기', art: 'siren', got: s => stormTally(s).stood > 0 },
  { id: 'price', name: '값을 아는 대표', desc: '값을 20% 넘게 더 불러 계약했다', todo: '계약 금액을 20% 넘게 더 불러 서명하기', art: 'pay', got: s => s.log.some(l => l.kind === 'haggled' && Number(l.p.pct) >= 20) },
  { id: 'ult', name: '기세 폭발', desc: '가득 찬 기세를 터뜨렸다', todo: '기세를 가득 채워 한 번 쓰기', art: 'bolt', got: s => (s.flags.ults ?? 0) > 0 },
  { id: 'night', name: '악몽을 넘다', desc: '악몽 난이도에서 1년을 버텼다', todo: '악몽 난이도에서 1년 버티기', art: 'moon', got: s => s.config.difficulty === 'nightmare' && alive(s, 12) },
  { id: 'daily', name: '오늘도 출근', desc: '오늘의 한 판을 끝까지 넘겼다', todo: '오늘의 한 판에서 열두 달 넘기기', art: 'early', got: s => !!s.config.daily && alive(s, 12) },
  { id: 'own', name: '우리 힘으로', desc: '외부 투자 없이 3년을 버텼다', todo: '외부 투자 없이 3년 버티기', art: 'flag', got: s => alive(s, 36) && s.config.capital < 100000 && !s.ledger.some(r => r.category === 'invest' && r.in > 0) },
  { id: 'clean', name: '깨끗한 마무리', desc: '빚 없이 스스로 문을 닫았다', todo: '빚 없이 스스로 마무리하기', art: 'box', got: s => s.outcome?.ending === 'windDown' },
]
/** 이 판에서는 더 이룰 수 없게 된 훈장 */
const STORMY = ['storm1', 'storm5', 'duel1', 'duel4', 'race', 'set', 'rope', 'brink', 'price', 'ult', 'night', 'daily'], LONG = ['storm5', 'duel4', 'y3', 'y5', 'wave', 'wave4', 'own', 'race']
const closed = (s: GameState, id: string) =>
  (calm(s.config) && STORMY.includes(id)) || (lastOf(s.config) <= 12 && LONG.includes(id)) || (id === 'night' && s.config.difficulty !== 'nightmare') || (id === 'daily' && !s.config.daily) || id === 'rope' || id === 'brink' ||
  id === 'clean' || id === 'back' || id === 'fee' || (isOld(s.config) && ['sharp', 'wide', 'seat'].includes(id)) || (id === 'wave4' && wavesMet(s).won < wavesMet(s).met) || (id === 'own' && (s.config.capital >= 100000 || s.cap.some(h => h.id !== 'founder' && h.id !== 'team'))) || (id === 'payday' && s.turn > 0)
/** 이 판에서 아직 이루지 못한 것 가운데 가까운 목표. 처음 받는 훈장을 먼저, 진열장에 이미 있는 것은 뒤에 둔다. */
export const goalsOf = (s: GameState, n: number, have: string[] = []) => {
  const list = BADGES.filter(b => !closed(s, b.id) && !b.got(s)), fresh = list.filter(b => !have.includes(b.id))
  // 파도가 온 해에는 그해의 목표가 맨 앞에 선다
  const w = waveOf(s), year = w ? [{ id: 'year', name: `‘${w.name}’ 넘기`, todo: `올해 ${wonShort(w.got)}, 목표는 ${w.goal ? wonShort(w.goal) : '흑자'}`, art: 'wave' as ArtId }] : []
  return [...year, ...fresh, ...list.filter(b => have.includes(b.id))].slice(0, n)
}
