import { available, fixedCosts, receivableOf, type Book } from './economy'
import type { BoardCase, BoardChoice, Holds } from './governance'
import { log } from './log'
import { marketSeedOf } from './market'
import { addJob } from './pipeline'
import { clamp, PREVIEW, u } from './rng'
import type { GameState, Person } from './types'

/** 검수와 실제 수금을 구분한다. 조기회수하거나 미수로 남은 건은 완납 실적으로 잡지 않는다. */
export function fieldMetrics(s: GameState) {
  const accepted = s.closed.filter(c => c.accepted > 0 && (c.stage === 'accepted' || c.stage === 'closed'))
  const paid = accepted.filter(c => c.received >= c.amount)
  const trained = accepted.some(c => c.sideKind === 'education' || c.id.endsWith('-lesson'))
  const proof = paid.length + Math.floor(s.docs / 25) + Math.floor(s.evidence / 30)
  const ready = paid.length > 0 && s.product.secure >= 35 && s.product.modules >= 12 && proof >= 4
  const reserve = available(s) - fixedCosts(s).total - s.taxAccrued
  const pressure = s.staff.filter(p => p.fatigue >= 55 || p.morale < 50).length
  return { accepted: accepted.length, paid: paid.length, trained, proof, ready, reserve, pressure }
}

const ADVICE = {
  S0: ['한 번에 한 과업만 끝내죠.', '범위 명확도 +4'],
  S1: ['검수표부터 대조해요.', '제품 신뢰도 +3'],
  S2: ['실제로 쓰는 사람과 한 번 더 맞춰 볼게요.', '고객 근거 +3'],
  S3: ['작게 시험하고 배운 걸 공유하죠.', '시장 적합도 +2'],
  S4: ['다음 팀도 쓸 수 있게 절차를 남길게요.', '재사용 모듈 +3'],
} as const
export const counsel = (p: Person) => ADVICE[p.style as keyof typeof ADVICE] ?? ADVICE.S0
const skip = { id: 'pass', title: '이번에는 보류', desc: '추가 비용 없이 현재 일에 집중합니다.' }
const calendar: Record<number, string> = {
  1: 'lesson', 4: 'pilot', 6: 'scope', 9: 'collect', 11: 'people', 14: 'proof', 18: 'module',
  22: 'secure', 26: 'care', 30: 'tender', 34: 'reuse', 40: 'scope', 45: 'people',
  48: 'collect', 51: 'secure', 54: 'tender', 57: 'reuse',
}
const pilots = { lesson: { title: '업무 기록 실습 교육', amount: 320, build: 0, deliver: 1.5, direct: 0.12, lag: 1, advance: 0, evidence: 2 },
  pilot: { title: '반복 입력 유상 검증', amount: 820, build: 2.4, deliver: 2, direct: 0.26, lag: 2, advance: 20, evidence: 3 },
  reuse: { title: '기관 간 모듈 적용', amount: 1100, build: 2.8, deliver: 3, direct: 0.31, lag: 2, advance: 10, evidence: 2 } }
function jobChoice(key: keyof typeof pilots) {
  const j = pilots[key]
  return { id: key, title: j.title + ' 맡기', desc: `${j.amount}만원 · 개발 ${j.build}, 납품 ${j.deliver}점 · 기본 원가 ${Math.round(j.direct * 100)}%. 선금 ${j.advance}%, 검수 후 ${j.lag}개월 뒤 잔금 예정. 지연될 수 있습니다.` }
}
function tenderOdds(s: GameState) {
  const m = fieldMetrics(s)
  return Math.min(65, 15 + Math.min(4, m.proof) * 5 + (m.ready ? 20 : 0) + (s.governance!.lessons >= 2 ? 10 : 0))
}

export function fieldBrief(s: GameState): BoardCase | null {
  const t = s.turn + 1, key = calendar[t], g = s.governance
  if (!key || !g) return null
  const m = fieldMetrics(s), p = s.staff.find(x => x.id === g.seat?.id)
  const canAdvise = g.advisedSeason !== Math.floor(s.turn / 12) + 1 && g.trust >= 40
  function card(title: string, story: string, action: BoardChoice, other: BoardChoice = skip): BoardCase {
    const choices = [action, other]
    if (p && canAdvise && !p.away && p.fatigue < 80 && p.morale >= 40) {
      const [line, gain] = counsel(p)
      choices.push({ id: 'advise', title: `${p.alias}의 대안 · 미션 점검`, desc: `“${line}” 이번 제안은 보류. 연 1회 · 35만원 · 이사 피로 +4 · ${gain}, 범위 명확도 +1.` })
    }
    return { id: `field-${key}-${t}`, title, story, choices }
  }
  switch (key) {
    case 'lesson': return card('교육이 끝나고 남은 질문', '매번 같은 자료를 옮겨 적는다는 문의가 왔습니다. 실습을 맡아 과정을 볼까요?', jobChoice('lesson'),
      { id: 'listen', title: '작업자와 문제만 정리', desc: '영업 노력 0.5점 사용 · 고객 근거 +2. 유상 검증을 제안할 단서가 생깁니다.' })
    case 'pilot': return card('현장에서 유상 검증으로', m.trained ? '교육 검수가 끝났습니다. 반복 입력 한 단계만 줄여 달라는 요청입니다.' : '작업 기록으로 검증할 범위를 정해야 합니다. 교육 검수나 현장 조사 기록이 있으면 작은 유상 검증을 맡을 수 있습니다.',
      m.trained || g.lessons > 0 || s.interviews >= 2 ? jobChoice('pilot') : { id: 'listen', title: '먼저 현장 조사', desc: '영업 노력 0.5점 사용 · 고객 근거 +2.' })
    case 'scope': return card('검수 전에 늘어난 과업', `진행 중인 납품 ${s.contracts.filter(c => c.stage === 'signed').length}건. 추가 요청을 표준 범위에 넣으면 다른 납품이 밀릴 수 있습니다.`,
      { id: 'scope', title: '변경 범위와 검수 기준 기록', desc: '45만원 · 문서화 +3, 범위 명확도 +3.' },
      { id: 'extend', title: '추가 요청도 시연', desc: '납품 노력 1점 사용 · 평판 +2, 유지보수 빚 +3.' })
    case 'collect': return card('급여일과 엇갈린 잔금', `미수금 ${receivableOf(s)}만원. 한 달 고정비와 세금 준비액을 빼면 ${m.reserve}만원입니다. 검수가 끝나도 지급일이 늦어질 수 있습니다.`,
      { id: 'collect', title: '청구·지급 일정 재확인', desc: '재무 노력 0.5점 사용 · 다음 석 달 잔금 지연 위험 배율 ×0.65. 이미 밀린 입금일은 그대로입니다.' })
    case 'people': return card('다음 납품도 같은 팀으로?', `팀원 ${s.staff.length}명 중 피로 55 이상 또는 의욕 50 미만이 ${m.pressure}명입니다. 새 채용에는 급여와 적응 기간이 따릅니다.`,
      s.staff.length ? { id: 'retain', title: '업무를 나눠 인수인계', desc: `${s.staff.length * 25}만원 · 전체 노력 1점 사용 · 팀원 피로 −5, 의욕 +3.` } :
        { id: 'scope', title: '채용 전 역할과 인계 기준 기록', desc: '45만원 · 문서화 +3, 범위 명확도 +3.' })
    case 'proof': return card('제안서에 무엇을 쓸까', `검수 ${m.accepted}건 중 전액 수금 ${m.paid}건. 입금 기록과 납품 자료를 대조할 수 있는 만큼만 사례로 남깁니다.`,
      { id: 'proof', title: '실적 증빙 묶기', desc: `60만원 · 문서화 +3, 고객 근거 +${Math.min(4, m.paid)}.` })
    case 'module': return card('다음에도 다시 만들까', `검수한 일 ${m.accepted}건. 반복 기능을 묶는 동안 새 개발은 느려집니다.`,
      { id: 'module', title: '공통 부분을 제품으로 분리', desc: `90만원 · 개발 노력 1점 사용 · 재사용 모듈 +${m.accepted ? 6 : 2}.` })
    case 'secure': return card('공공 도입 전 보안 점검', `보안 근거 ${Math.floor(s.product.secure)}/35. 다음 조달 시점에 검수 자료와 운영 기록도 필요합니다.`,
      { id: 'secure', title: '권한과 변경 이력 점검', desc: '85만원 · 보안 근거 +5, 문서화 +2.' })
    case 'care': return card('납품 다음 날의 운영', `유지관리 ${s.maintenance.length}건. 공통 장애에 대응하는 일과 새 기능 개발이 겹칩니다.`,
      { id: 'care', title: '복구 절차 연습', desc: '70만원 · 개발 노력 0.5점 사용 · 유지보수 빚 −4, 제품 신뢰도 +3.' })
    case 'tender': return card('공동 조달 접수 마감', `이번 달이 접수 기회입니다. 실적·문서·고객 근거 합산 ${m.proof}점. 심사를 통과해도 계약은 별도입니다.`,
      { id: 'bid', title: '제안서 제출', desc: `105만원 · 영업 노력 1점 사용. ${tenderOdds(s)}%로 신규 문의 1건. 미선정 시 준비비를 돌려받지 못합니다.` })
    default: return card('다른 기관에서도 쓸 수 있을까', `완납 ${m.paid}/1건 · 보안 ${Math.floor(s.product.secure)}/35 · 모듈 ${Math.floor(s.product.modules)}/12 · 증빙 ${m.proof}/4. 모두 충족하면 적용 용역을 맡을 수 있습니다.`,
      m.ready ? jobChoice('reuse') : { id: 'secure', title: '부족한 기록 보완', desc: '85만원 · 보안 근거 +5, 문서화 +2.' })
  }
}

const plus = (v: number, add: number) => clamp(v + add, 0, 100)
export function resolveField(s: GameState, prev: GameState, card: BoardCase, choice: string | undefined, book: Book, holds: Holds) {
  const action = card.choices.find(x => x.id === choice)
  if (!action) return
  const g = s.governance!, t = s.turn, prod = s.product
  const cost = (amount: number) => book.pay({ id: `field:${t}`, category: 'event', label: action.title, amount }, 12)
  const hold = (k: keyof Holds, v: number) => { holds[k] = (holds[k] ?? 0) + v }
  let result = action.title
  switch (choice) {
    case 'lesson': case 'pilot': case 'reuse':
      addJob(s, t, pilots[choice], choice)
      break
    case 'listen': g.lessons++; hold('sell', 0.5); s.evidence = plus(s.evidence, 2); break
    case 'scope': cost(45); s.docs = plus(s.docs, 3); s.clarity = plus(s.clarity, 3); break
    case 'extend': hold('deliver', 1); s.reputation = plus(s.reputation, 2); prod.debt = plus(prod.debt, 3); break
    case 'collect':
      hold('finance', 0.5)
      s.mods.push({ key: 'payDelay', mul: 0.65, from: t + 1, until: t + 3, source: 'collect' })
      break
    case 'retain':
      cost(prev.staff.length * 25); hold('all', 1)
      for (const p of s.staff.filter(x => prev.staff.some(y => y.id === x.id))) { p.fatigue = plus(p.fatigue, -5); p.morale = plus(p.morale, 3) }
      break
    case 'proof': cost(60); s.docs = plus(s.docs, 3); s.evidence = plus(s.evidence, Math.min(4, fieldMetrics(prev).paid)); break
    case 'module': cost(90); hold('build', 1); prod.modules = plus(prod.modules, fieldMetrics(prev).accepted ? 6 : 2); break
    case 'secure': cost(85); prod.secure = plus(prod.secure, 5); s.docs = plus(s.docs, 2); break
    case 'care': cost(70); hold('build', 0.5); prod.debt = plus(prod.debt, -4); prod.reliability = plus(prod.reliability, 3); break
    case 'bid': {
      cost(105); hold('sell', 1)
      const seed = marketSeedOf(s.config)
      if (seed === PREVIEW) break
      if (u(seed, 'tender', t) < tenderOdds(prev) / 100) {
        s.flags.bonusLeads = (s.flags.bonusLeads ?? 0) + 1
        result += ' · 문의 도착'
      } else result += ' · 미선정'
      break
    }
    case 'advise': {
      const p = s.staff.find(x => x.id === g.seat?.id)
      if (!p || p.away || p.id !== prev.governance?.seat?.id) { result = '이사 부재로 보류'; break }
      cost(35); g.advice++; g.advisedSeason = g.season
      p.fatigue = plus(p.fatigue, 4)
      s.clarity = plus(s.clarity, 1)
      if (p.style === 'S1') prod.reliability = plus(prod.reliability, 3)
      else if (p.style === 'S2') s.evidence = plus(s.evidence, 3)
      else if (p.style === 'S3') s.fit = plus(s.fit, 2)
      else if (p.style === 'S4') prod.modules = plus(prod.modules, 3)
      else s.clarity = plus(s.clarity, 4)
      break
    }
  }
  log(s, t, 'board', 'info', { text: `${card.title} · ${result}` })
}
