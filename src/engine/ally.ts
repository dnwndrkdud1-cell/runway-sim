import type { Book } from './economy'
import type { BoardCase, Governance, Holds } from './governance'
import { log } from './log'
import { marketSeedOf } from './market'
import { clamp, pick, PREVIEW, u } from './rng'
import type { GameState } from './types'
import { lastOf } from './version'

type Check = 'records' | 'terms' | 'both'
export interface Contact {
  at: number
  name: string
  stage: 'waiting' | 'partial' | 'verified' | 'risk' | 'committed'
  warned?: boolean
  check?: Check
  clue: string
}
const checks = [
  { id: 'records', title: '사업·과거 실적과 추천인 대조', cost: 15 },
  { id: 'terms', title: '계약·지급일과 선입금 요구 확인', cost: 15 },
  { id: 'both', title: '두 경로로 교차 확인', cost: 40 },
] as const
const stake = 260
const pass = { id: 'pass', title: '관계 맺지 않기', desc: '비용도 후속 도움도 없습니다.' }
const trust = { id: 'trust', title: '확인 전에 함께하기', desc: `준비비 ${stake}만원. 기만이면 비용 전액 손실과 평판 −3. 결과는 다음 달 이후에 옵니다.` }
const profiles = [
  ['현장 코치', '다른 팀의 업무 기록과 비교해 보면 제안의 빈틈을 찾을 수 있어요.'],
  ['운영 멘토', '검수부터 잔금까지 같이 점검할까요?'],
  ['제품 자문역', '여러 곳에서 함께 쓸 수 있도록 납품 문서를 다듬어 봅시다.'],
] as const

/** 시드와 처음 만난 달로 고정한다. 조사 순서나 이번 달 선택으로 정체를 바꿀 수 없다. */
function background(s: GameState, at: number) {
  const seed = s.config.pathSeed ?? marketSeedOf(s.config)
  const roll = (k: string) => u(seed, 'ally', at, k)
  const bad = roll('record') < 0.38
  const slow = !bad && roll('delay') < 0.32
  const gap = roll('gap') < 0.5 ? 'terms' : 'records'
  const polish = roll('surface') < (bad ? 0.42 : 0.7)
  const profile = pick(profiles, roll('role'))
  return { bad, slow, gap, polish, profile }
}

export function allyBrief(s: GameState): BoardCase | null {
  const g = s.governance, t = s.turn + 1
  if (!g || t > lastOf(s.config)) return null
  const c = g.contact
  if (!c) {
    const y = Math.floor(s.turn / 12)
    const at = y * 12 + (y === 0 ? 2 : u(s.config.seed, 'allyMonth', y) < 0.5 ? 3 : 7)
    if (t !== at) return null
    const { profile, polish } = background(s, at)
    const clue = polish ? '정돈된 소개 자료가 왔습니다. 추천인의 답은 아직입니다.' : '일정이 촉박하다고 합니다. 지급일은 문서에 없습니다.'
    return {
      id: `ally${at}`, title: `귀인 후보 · ${profile[0]}`, story: `“${profile[1]}” ${clue} 가상의 새 조력자입니다. 첫인상만으로는 알 수 없습니다.`,
      choices: [...checks.map(x => ({ id: x.id, title: x.title, desc: `${x.cost}만원 · 영업 노력 0.25점 사용. 다음 달 다시 판단하며 회신이 한 달 더 늦을 수 있습니다.` })), trust, pass],
    }
  }
  if (c.stage === 'waiting' || c.stage === 'committed') return null
  const verified = c.stage === 'verified', risk = c.stage === 'risk'
  const other = checks.find(x => x.id !== c.check)!
  return {
    id: `ally${c.at}-${c.stage}`,
    title: `${verified ? '검증된 귀인' : risk ? '기만 위험 경고' : '귀인 후보 · 추가 확인'} · ${c.name}`,
    story: c.clue,
    choices: verified ? [
      { id: 'accept', title: '점검을 부탁한다', desc: '협업비 55만원 · 문서화 +3, 범위 명확도 +2. 다음 달부터 석 달간 잔금 지연 위험 배율 ×0.8.' }, pass,
    ] : risk ? [{ ...pass, title: '협업 중단 · 손실 예방' }, { ...trust, title: '경고를 무시하고 함께하기' }] : [
      { id: other.id, title: other.title, desc: '15만원 · 영업 노력 0.25점 사용. 다음 달 교차 확인 결과가 옵니다.' }, trust, pass,
    ],
  }
}

function support(s: GameState) {
  s.docs = clamp(s.docs + 3, 0, 100)
  s.clarity = clamp(s.clarity + 2, 0, 100)
  s.mods.push({ key: 'payDelay', mul: 0.8, from: s.turn + 1, until: s.turn + 3, source: 'ally' })
  log(s, s.turn, 'board', 'good', { text: '검증된 귀인이 검수 절차를 정리했습니다. 문서화 +3, 범위 명확도 +2, 다음 석 달 잔금 지연 위험 배율 ×0.8.' })
}

function answer(s: GameState, g: Governance, c: Contact) {
  const { bad, slow, gap } = background(s, c.at)
  if (slow && s.turn === c.at + (c.stage === 'committed' ? 1 : 0)) {
    g.contact = { ...c, clue: '회신이 한 달 늦어집니다. 지연만으로 정체를 단정할 수 없습니다.' }
    log(s, s.turn, 'board', 'info', { text: g.contact.clue })
    return
  }
  if (c.stage === 'committed') {
    if (bad) {
      g.losses += stake
      if (!c.warned) g.warnings++
      s.reputation = Math.max(0, s.reputation - 3)
      log(s, s.turn, 'board', 'bad', { text: `사기꾼으로 확인됐습니다. 추천과 계약 내역이 일치하지 않아 협업이 무산됐습니다. 준비비 ${stake}만원 손실, 평판 −3.` })
    } else { g.verified++; support(s) }
    g.contact = null
    return
  }
  const risk = bad && (c.check === 'both' || gap === c.check)
  const verified = !risk && c.check === 'both'
  if (risk) g.warnings++
  if (verified) g.verified++
  const clue = risk ? (gap === 'records' ? '추천인이 참여를 부인했고 적힌 실적도 확인되지 않았습니다.' : '선입금 요구와 서면 지급 조건이 모순됩니다. 거래를 멈추는 편이 안전합니다.')
    : verified ? '사업 기록과 추천이 일치합니다. 계약 범위와 지급일을 확인했고 선입금 요구도 없습니다.'
    : c.check === 'records' ? '사업과 추천은 일치합니다. 지급 조건은 미확인입니다.' : '지급일이 명확하고 선입금 요구가 없습니다. 실적은 미확인입니다.'
  g.contact = { ...c, stage: risk ? 'risk' : verified ? 'verified' : 'partial', clue }
  log(s, s.turn, 'board', risk ? 'warn' : verified ? 'good' : 'info', { text: (risk ? '기만 위험 경고 · ' : verified ? '검증된 귀인 · ' : '일부 확인 · ') + clue })
}

export function resolveAlly(s: GameState, card: BoardCase | null, choice: string | undefined | null, book: Book, holds: Holds) {
  const g = s.governance!, c = g.contact, t = s.turn, preview = marketSeedOf(s.config) === PREVIEW
  if (c && (c.stage === 'waiting' || c.stage === 'committed')) {
    if (!preview) answer(s, g, c)
    return
  }
  if (!card || !choice || !card.choices.some(x => x.id === choice)) { if (card && !preview) g.contact = null; return }
  const pay = (label: string, amount: number) => book.pay({ id: `ally:${t}`, category: 'event', label, amount }, 12)
  if (choice === 'pass' || choice === 'accept') {
    if (choice === 'accept') { pay('귀인 협업', 55); support(s) }
    else log(s, t, 'board', 'info', { text: c?.stage === 'risk' ? '기만 위험으로 협업을 중단해 준비비를 지켰습니다.' : '협업 제안을 거절했습니다.' })
    g.contact = null
    return
  }
  const check = checks.find(x => x.id === choice)
  const name = c?.name ?? background(s, t).profile[0]
  if (!check) {
    pay('미확인 협업 준비비', stake)
    g.contact = { at: c?.at ?? t, name, stage: 'committed', warned: c?.stage === 'risk', clue: '준비비가 발생했습니다. 협업 결과를 기다립니다.' }
    return
  }
  pay(check.title, check.cost)
  holds.sell = (holds.sell ?? 0) + 0.25
  g.contact = { at: c?.at ?? t, name, stage: 'waiting', check: c ? 'both' : check.id, clue: '자료 대조 중입니다.' }
  // 예행 계산으로 정체나 지연 여부가 새지 않는다.
  if (!preview) answer(s, g, g.contact)
}
