import type { ArtId } from '../pixel/art'

/**
 * 이력서 서식 열 가지. 직무마다 어울리는 셋을 정해 두고, 사람마다 그중 하나를 쓴다.
 * 보기에만 다르다. 적힌 내용의 종류와 계산은 모두 같다.
 */
export type FormId = 'table' | 'letter' | 'note' | 'pass' | 'chat' | 'slip' | 'term' | 'news' | 'poster' | 'card'
export interface Form { /** 도감에 적는 이름 */ title: string; top: string; side?: string; name: string; job: string; pay: string; spec: string; foot?: string; art?: ArtId }
export const FORMS: Record<FormId, Form> = {
  table: { title: '표준 이력서', top: '이력서', name: '성명', job: '지원 직무', pay: '희망 급여', spec: '특기' },
  letter: { title: '손편지', top: '함께 일할 분들께', name: '보내는 사람', job: '맡고 싶은 일', pay: '바라는 급여', spec: '잘하는 것', foot: '읽어 주셔서 고맙습니다. {who} 드림', art: 'heart' },
  note: { title: '작업 노트', top: '작업 노트', side: '첫 장', name: '이름', job: '하는 일', pay: '한 달에', spec: '늘 하는 것', foot: '뒷장에 계속', art: 'pencil' },
  pass: { title: '탑승권', top: '탑승권', side: '지난 회사 → 우리 회사', name: '승객', job: '좌석', pay: '운임', spec: '수하물', art: 'plane' },
  chat: { title: '메신저 대화', top: '받은 메시지', side: '방금', name: '보낸 사람', job: '찾는 자리', pay: '생각하는 급여', spec: '자신 있는 것', foot: '{who}님이 답장을 기다리고 있습니다', art: 'mail' },
  slip: { title: '영수증', top: '영수증', side: '한 달 치', name: '성명', job: '품목', spec: '덤', pay: '합계', foot: '받은 만큼 일하고, 일한 만큼 적습니다' },
  term: { title: '터미널 화면', top: '이력서 열기', name: '이름', job: '직무', pay: '급여', spec: '특기', foot: '끝' },
  news: { title: '구직 신문', top: '새자리신문', side: '구직면', name: '이 사람', job: '찾는 자리', pay: '바라는 급여', spec: '한 줄 요약', foot: '사실과 주장을 나누어 실었습니다', art: 'news' },
  poster: { title: '벽보', top: '일할 곳을 찾습니다', name: '이름', job: '할 일', pay: '월급', spec: '특징', foot: '떼어 가세요', art: 'horn' },
  card: { title: '인재 카드', top: '인재 카드', name: '이름', job: '직업', pay: '비용', spec: '특기', art: 'star' },
}
const KEY: Record<string, FormId> = { T: 'table', L: 'letter', N: 'note', B: 'pass', M: 'chat', R: 'slip', C: 'term', W: 'news', P: 'poster', K: 'card' }
/** 직무마다 쓰는 서식 셋. 순서는 ARCHETYPES와 같다. */
const OF = 'CNK CTN KCP MKC CRN NTC NCW CMK CNB CRB TCK TNW NTR NLM PKW BPM TWL LMB NTR RTW BNT PWM CKR LPK KPM NKB RWN PWK MLR WTB TLW LMN RBT NRP TLN BLW'.split(' ')
export const formOf = (id: string): FormId => {
  // 첫 판에서 만나는 열 명은 서식 열 가지를 한 번씩 보여 준다
  if (id.startsWith('T-')) return KEY['TLNBMCRWPK'[id.charCodeAt(2) - 65]]
  const n = Number(id.slice(3, 6)) - 1, i = Math.floor(n / 25), k = n % 25
  return KEY[(OF[i] ?? 'TLN')[(Math.floor(k / 5) * 2 + (k % 5)) % 3]]
}
