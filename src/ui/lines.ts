import type { GameState, Person, Role } from '../engine'

/** 팀원이 건네는 한마디. 지금 상태를 말로 옮길 뿐 계산에는 쓰이지 않는다. */
const BY_ROLE: Record<Role, string> = {
  build: '이번 달 만들 것부터 정하면 빨라집니다.', sell: '전화를 돌리고 있습니다. 근거 자료가 하나 더 있으면 좋겠어요.', deliver: '검수표를 고객과 먼저 맞춰 두었습니다.',
  secure: '시험에서 걸린 것부터 고치고 있습니다.', care: '써 본 고객이 어디서 멈추는지 보고 있어요.', finance: '들어올 돈과 나갈 돈의 날짜를 맞춰 보는 중입니다.',
}
export function lineOf(s: GameState, p: Person, role: Role): string {
  if (p.founder) return s.phase === 'crisis' ? '급여일을 못 지켰다. 이번 달 안에 마련해야 한다.' : s.turn === 0 ? '첫 출근이다. 급여일까지 25일.' : p.fatigue > 58 ? '내가 먼저 지치면 안 되는데.' : '다음 급여일부터 세어 보자.'
  if (p.away > 0) return '잠시 쉬고 있습니다. 자리는 비워 두었습니다.'
  if (s.payables.some(x => x.category === 'wage')) return '급여가 아직 안 들어왔습니다. 언제쯤 가능할까요?'
  if (p.warned === s.turn && s.turn > 0) return '일이 저에게 몰려 있습니다. 이대로는 오래 못 버팁니다.'
  if (p.fatigue > 58) return '요즘 쉬지 못했습니다. 일을 조금 나눴으면 합니다.'
  if (p.morale < 46) return '우리가 어디로 가는지 잘 모르겠습니다.'
  if (p.tenure < 2) return '아직 자료를 읽는 중입니다. 다음 달이면 속도가 날 거예요.'
  if (p.morale > 72 && p.fatigue < 25) return '이번 달은 손발이 잘 맞습니다.'
  return BY_ROLE[role]
}
