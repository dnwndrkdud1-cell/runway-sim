import { COEF, sectorOf } from './data'
import { clamp } from './rng'
import type { TeamMetrics } from './team'
import type { GameState, Role, Skill } from './types'

export interface Cond { label: string; now: number; need: number; ok: boolean; unit?: string; /** 팀 구성으로 풀 수 있는 조건인지, 시작 후 실적이 필요한지 */ kind: 'team' | 'proof' }
export interface RuleView { id: string; name: string; pair: Skill[]; why: string; effect: string; conds: Cond[]; state: 'on' | 'ready' | 'near' | 'off' }

interface Rule {
  id: string; name: string; pair: Skill[]; why: string; effect: string
  conds: (s: GameState, m: TeamMetrics) => Cond[]
}

const SK: Record<string, string> = {
  ENG: '제품 구현', AI: '모델·평가', OPS: '인프라·운영', SEC: '보안·권한', UX: '사용성', DOMAIN: '현업 지식',
  SALES: '발굴·전환', PM: '범위·납기', FIN: '현금·정산', QA: '품질·시험', LEARN: '학습·적응', DOC: '문서·협업',
}
const RN: Record<Role, string> = { build: '개발', sell: '영업', deliver: '납품', secure: '보안·시험', care: '고객', finance: '재무' }
const line = (m: TeamMetrics, k: Skill, roles: Role[], need: number, min = 65): Cond => {
  const now = m.line(k, roles, min)
  return { label: `${SK[k]} ${min}+ 인력이 ${roles.map(r => RN[r]).join('·')}에 쓰는 노력`, now: Math.round(now * 10) / 10, need, ok: now >= need - 1e-9, unit: '점', kind: 'team' }
}
const proof = (label: string, now: number, need: number, unit = ''): Cond => ({ label, now: Math.round(now * 10) / 10, need, ok: now >= need, unit, kind: 'proof' })

const accepted = (s: GameState) => s.paidWins + (s.product.released && sectorOf(s.sector).model === 'saas' ? 1 : 0)

/** 조합식 18종. 특정 후보 ID·이름·학력은 조건에 쓰지 않는다. */
export const SYNERGY_RULES: Rule[] = [
  { id: 'S01', name: '결함 방파제', pair: ['ENG', 'QA'], why: '만드는 사람 옆에 시험하는 사람이 있다.', effect: '새로 쌓이는 결함 30% 감소',
    conds: (s, m) => [line(m, 'ENG', ['build'], 1.5), line(m, 'QA', ['secure', 'deliver'], 1.6), proof('인수 확인 또는 출시', accepted(s), 1, '건')] },
  { id: 'S02', name: '되돌릴 수 있는 배포', pair: ['ENG', 'OPS'], why: '배포한 사람이 되돌리는 법도 안다.', effect: '개발 속도 +6%, 장애 확률 20% 감소',
    conds: (s, m) => [line(m, 'ENG', ['build'], 1.5), line(m, 'OPS', ['secure', 'build'], 1.0), proof('재현 가능한 환경 문서(문서화)', s.docs, 35)] },
  { id: 'S03', name: '모델 채점관', pair: ['AI', 'QA'], why: '좋아 보이는 답을 점수로 바꾼다.', effect: '모델 비용 8% 감소, 신뢰도 매달 +1',
    conds: (s, m) => [line(m, 'AI', ['build'], 1.4), line(m, 'QA', ['secure', 'deliver'], 1.2), proof('제품 신뢰도', s.product.reliability, 40)] },
  { id: 'S04', name: '허가된 데이터', pair: ['AI', 'SEC'], why: '쓸 수 있는 데이터만 쓴다는 증거가 있다.', effect: '보안을 따지는 고객의 계약 확률 +4%p',
    conds: (s, m) => [line(m, 'AI', ['build'], 1.2), line(m, 'SEC', ['secure'], 1.0), proof('보안 증거', s.product.secure, 45)] },
  { id: 'S05', name: '현장 번역기', pair: ['UX', 'DOMAIN'], why: '현장 말을 화면으로 옮긴다.', effect: '시장 적합도 목표 +8',
    conds: (s, m) => [line(m, 'UX', ['care', 'sell'], 0.8), line(m, 'DOMAIN', ['sell', 'deliver', 'care'], 1.0), proof('고객 인터뷰', s.interviews, 3, '건')] },
  { id: 'S06', name: '말이 곧 범위', pair: ['SALES', 'PM'], why: '약속한 사람과 지킬 사람이 같은 문서를 본다.', effect: '범위 명확도 +10, 범위 증가 요구 감소',
    conds: (_s, m) => [line(m, 'SALES', ['sell'], 1.1), line(m, 'PM', ['deliver', 'sell'], 0.9)] },
  { id: 'S07', name: '선금 협상 테이블', pair: ['SALES', 'FIN'], why: '파는 자리에서 입금일을 함께 정한다.', effect: '선금 협상 성공률 +25%p, 지급 지연 20% 감소',
    conds: (_s, m) => [line(m, 'SALES', ['sell'], 0.9), line(m, 'FIN', ['finance'], 0.5)] },
  { id: 'S08', name: '검수 한 번에', pair: ['PM', 'QA'], why: '검수 기준을 계약 전에 정하고 그대로 시험한다.', effect: '검수 통과 확률 +10%p',
    conds: (s, m) => [line(m, 'PM', ['deliver'], 0.9), line(m, 'QA', ['secure', 'deliver'], 1.0), proof('범위 명확도', s.clarity, 50)] },
  { id: 'S09', name: '규정 통과 설계', pair: ['DOMAIN', 'SEC'], why: '규정을 아는 사람과 막을 줄 아는 사람이 함께 쓴다.', effect: '요구 보안 기준 −5, 계약 확률 +4%p',
    conds: (s, m) => [line(m, 'DOMAIN', ['sell', 'deliver'], 1.1), line(m, 'SEC', ['secure'], 1.0), proof('문서화', s.docs, 40)] },
  { id: 'S10', name: '복구 절차서', pair: ['DOC', 'OPS'], why: '장애 난 밤에 읽을 문서가 있다.', effect: '장애 비용과 평판 손실 40% 감소',
    conds: (s, m) => [line(m, 'DOC', ['deliver', 'secure', 'care'], 0.9), line(m, 'OPS', ['secure', 'build'], 0.9), proof('문서화', s.docs, 38)] },
  { id: 'S11', name: '빠른 합류', pair: ['DOC', 'LEARN'], why: '첫 주에 읽을 것과 물어볼 사람이 있다.', effect: '새 팀원 적응 속도 +12%p, 학습 +',
    conds: (s, m) => [line(m, 'DOC', ['deliver', 'care', 'secure', 'finance'], 0.8), line(m, 'LEARN', ['build', 'sell', 'deliver', 'secure', 'care', 'finance'], 1.5, 75), proof('문서화', s.docs, 45)] },
  { id: 'S12', name: '재작업 없는 구현', pair: ['ENG', 'DOMAIN'], why: '만들기 전에 현장 말로 한 번 더 확인한다.', effect: '계약 개발량 8% 감소',
    conds: (s, m) => [line(m, 'ENG', ['build'], 1.5), line(m, 'DOMAIN', ['deliver', 'care', 'sell'], 1.0), proof('고객 인터뷰', s.interviews, 5, '건')] },
  { id: 'S13', name: '첫 3분 전환', pair: ['UX', 'SALES'], why: '들어온 사람이 헤매지 않는다.', effect: '유료 전환 +12%, 유효 문의 +6%',
    conds: (_s, m) => [line(m, 'UX', ['care', 'sell'], 0.9), line(m, 'SALES', ['sell'], 0.9)] },
  { id: 'S14', name: '원가가 보이는 견적', pair: ['FIN', 'PM'], why: '견적서와 일정표의 숫자가 같다.', effect: '직접비 5% 감소',
    conds: (_s, m) => [line(m, 'FIN', ['finance'], 0.5), line(m, 'PM', ['deliver', 'finance'], 0.8)] },
  { id: 'S15', name: '추론비 관제', pair: ['AI', 'OPS'], why: '모델을 바꿀 때 비용과 속도를 같이 잰다.', effect: '모델 비용 12% 감소',
    conds: (s, m) => [line(m, 'AI', ['build'], 1.1), line(m, 'OPS', ['secure', 'build'], 1.0), proof('제품 신뢰도', s.product.reliability, 45)] },
  { id: 'S16', name: '공통 모듈 창고', pair: ['LEARN', 'QA'], why: '있는 것을 찾아 쓰고, 시험해서 넣는다.', effect: '모듈 재사용률 +8%p',
    conds: (s, m) => [line(m, 'LEARN', ['build'], 1.4, 80), line(m, 'QA', ['secure', 'deliver'], 1.0), proof('보안·라이선스 근거', s.product.secure, 35)] },
  { id: 'S17', name: '교육에서 실증으로', pair: ['DOMAIN', 'SALES'], why: '가르치러 가서 진짜 문제를 듣고 온다.', effect: '보조 상품 완료 때 본 계약 문의 추가',
    conds: (s, m) => [line(m, 'DOMAIN', ['sell', 'deliver', 'care'], 1.0), line(m, 'SALES', ['sell', 'care'], 0.8), proof('보조 상품 완료', s.sideDone, 2, '건')] },
  { id: 'S18', name: '떠나도 남는 회사', pair: ['DOC', 'PM', 'QA'], why: '일이 사람이 아니라 회사에 남는다.', effect: '이탈 손실 절반, 의욕 +3, 모듈 매달 +0.5',
    conds: (s, m) => [
      { label: '충족률 60% 이상인 역할 수', now: Object.values(m.coverage).filter(x => x >= 60).length, need: 4, ok: Object.values(m.coverage).filter(x => x >= 60).length >= 4, unit: '개', kind: 'team' },
      { label: '시험 충족률', now: Math.floor(m.qaCov), need: 50, ok: m.qaCov >= 50, kind: 'team' },
      proof('문서화', s.docs, 55)] },
]

export function ruleViews(s: GameState, m: TeamMetrics): RuleView[] {
  return SYNERGY_RULES.map(r => {
    const conds = r.conds(s, m)
    const missing = conds.filter(c => !c.ok)
    const teamMissing = missing.filter(c => c.kind === 'team')
    const state = missing.length === 0 ? 'on' : teamMissing.length === 0 ? 'ready' : teamMissing.length === 1 && teamMissing[0].now >= teamMissing[0].need * 0.35 ? 'near' : 'off'
    return { id: r.id, name: r.name, pair: r.pair, why: r.why, effect: r.effect, conds, state }
  })
}

export interface TeamBonus {
  defectMult: number; buildMult: number; incidentMult: number; recoveryMult: number; modelCostMult: number; reliabilityAdd: number
  winAdd: number; winSecureAdd: number; fitAdd: number; clarityAdd: number; advanceP: number; payDelayMult: number; acceptAdd: number
  secureNeedAdd: number; rampAdd: number; learnMult: number; buildNeedMult: number; convMult: number; leadMult: number; directMult: number
  reuseAdd: number; sideLead: number; knowledgeMult: number; moraleAdd: number; modulesAdd: number
}

export function bonusOf(active: string[]): TeamBonus {
  const has = (id: string) => active.includes(id)
  const b: TeamBonus = {
    defectMult: has('S01') ? 0.7 : 1,
    buildMult: has('S02') ? 1.06 : 1,
    incidentMult: has('S02') ? 0.8 : 1,
    recoveryMult: has('S10') ? 0.6 : 1,
    modelCostMult: (has('S03') ? 0.92 : 1) * (has('S15') ? 0.88 : 1),
    reliabilityAdd: has('S03') ? 1 : 0,
    winAdd: has('S09') ? 0.04 : 0,
    winSecureAdd: has('S04') ? 0.04 : 0,
    fitAdd: has('S05') ? 8 : 0,
    clarityAdd: has('S06') ? 10 : 0,
    advanceP: has('S07') ? 0.25 : 0,
    payDelayMult: has('S07') ? 0.8 : 1,
    acceptAdd: has('S08') ? 0.1 : 0,
    secureNeedAdd: has('S09') ? -5 : 0,
    rampAdd: has('S11') ? 0.12 : 0,
    learnMult: has('S11') ? 1.3 : 1,
    buildNeedMult: has('S12') ? 0.92 : 1,
    convMult: has('S13') ? 1.12 : 1,
    leadMult: has('S13') ? 1.06 : 1,
    directMult: has('S14') ? 0.95 : 1,
    reuseAdd: has('S16') ? 0.08 : 0,
    sideLead: has('S17') ? 0.4 : 0,
    knowledgeMult: has('S18') ? 0.5 : 1,
    moraleAdd: has('S18') ? 3 : 0,
    modulesAdd: has('S18') ? 0.5 : 0,
  }
  // 겹치는 비용 절감은 상한을 둔다
  const cap = 1 - COEF.synergyCap
  b.modelCostMult = Math.max(cap, b.modelCostMult)
  b.buildNeedMult = Math.max(cap, b.buildNeedMult)
  return b
}

export interface BottleneckView { id: string; name: string; reason: string; effect: string; fix: string; severity: number }

export const BOTTLENECK_META: Record<string, { name: string; effect: string; fix: string }> = {
  B01: { name: '고객 없는 공장', effect: '새 문의 10% 감소', fix: '영업·고객 역할에 시간을 배분하거나 현업·영업 인력을 들이세요.' },
  B02: { name: '약속만 쌓인 회사', effect: '평판 매달 −1.5', fix: '납품·검수 시간을 늘리거나 새 계약을 잠시 거절하세요.' },
  B03: { name: '끝나지 않는 실험', effect: '개발 속도 −8%, 모델 비용 +10%', fix: '제품 구현 65 이상 인력을 개발에 더하세요.' },
  B04: { name: '회의가 본업', effect: '팀 전체 노력 −5%', fix: '납품 책임을 한두 사람에게 몰아주세요.' },
  B05: { name: '내일의 장애', effect: '유지보수 빚 매달 +1.4', fix: '보안·시험 역할에 품질·시험 역량을 배치하세요.' },
  B06: { name: '낯선 현장', effect: '고객 근거 쌓이는 속도 −15%', fix: '현업 지식이 62를 넘는 사람에게 영업·납품·고객 일을 맡기세요.' },
  B07: { name: '장부 없는 통장', effect: '입금 지연 확률 35% 증가', fix: '재무·정산에 작은 시간이라도 배분하세요.' },
  B08: { name: '한 사람에게 달린 회사', effect: '누가 떠나면 일감 손실 1.5배', fix: '문서화를 30 이상으로 올리세요.' },
  B09: { name: '월급날이 무서운 팀', effect: '의욕 매달 −2', fix: '선금·대출·지출 축소로 네 달치 현금을 만드세요.' },
  B10: { name: '바쁘기만 한 외주', effect: '차별화 매달 −1', fix: '제품 우선 비중을 올리거나 보조 상품을 줄이세요.' },
}

export function bottlenecks(s: GameState, m: TeamMetrics, monthlyFixed: number): BottleneckView[] {
  const out: BottleneckView[] = []
  const add = (id: string, reason: string, severity: number) => out.push({ id, reason, severity: clamp(severity, 0, 1), ...BOTTLENECK_META[id] })
  const tot = Math.max(0.1, m.used)
  const share = (r: Role) => m.roleEffort[r] / tot
  const sector = sectorOf(s.sector)
  const active = s.contracts.filter(c => c.stage === 'signed' || c.stage === 'review')
  const pct = (x: number) => Math.round(x * 100)
  if (share('build') > 0.5 && m.coverage.sell < 48) add('B01', `노력의 ${pct(share('build'))}%가 개발, 영업 충족률 ${Math.round(m.coverage.sell)}%`, (share('build') - 0.5) * 2 + (48 - m.coverage.sell) / 80)
  if (share('sell') > 0.32 && m.coverage.deliver < 58 && active.length > 0) add('B02', `영업 ${pct(share('sell'))}%, 진행 계약 ${active.length}건, 납품 충족률 ${Math.round(m.coverage.deliver)}%`, (58 - m.coverage.deliver) / 58)
  const ai = m.line('AI', ['build'], 78), eng = m.line('ENG', ['build'], 70)
  if (!s.product.released && ai > 1.5 && eng < 1.2 && s.sector !== 'research') add('B03', `모델 연구 노력 ${ai.toFixed(1)}점, 제품 구현 전문 노력 ${eng.toFixed(1)}점`, 0.6)
  const pmPeople = m.people.filter(p => p.alloc.deliver >= 8 && p.alloc.deliver <= 30).length
  if (pmPeople >= 3 && s.clarity < 58) add('B04', `납품을 조금씩 나눠 맡은 사람 ${pmPeople}명, 범위 명확도 ${Math.floor(s.clarity)}`, 0.4)
  if (m.qaCov < 36 && m.power.build > 1.6) add('B05', `개발량 ${m.power.build.toFixed(1)}점에 시험 충족률 ${Math.floor(m.qaCov)}%`, (36 - m.qaCov) / 36 + 0.3)
  const dom = m.line('DOMAIN', ['sell', 'deliver', 'care'], 62)
  if (sector.model === 'contract' && (dom < 0.8 || m.people.some(p => p.setup > 1))) add('B06', dom < 0.8 ? dom < 0.05 ? '고객을 만나는 자리에 현장 말을 아는 사람이 없습니다' : `고객을 만나는 자리에서 현장 말을 아는 사람의 노력이 ${dom.toFixed(1)}점뿐입니다` : '새 분야에 적응 중인 팀원이 있습니다', 0.45)
  if (m.coverage.finance < 42) add('B07', `재무·정산 충족률 ${Math.round(m.coverage.finance)}%`, (42 - m.coverage.finance) / 42)
  if (s.docs < 30 && m.n >= 3 && s.turn >= 2) add('B08', `문서화 ${Math.floor(s.docs)}, 팀원 ${m.n}명`, (30 - s.docs) / 30)
  const avail = s.cash - s.restricted
  if (s.staff.length >= 2 && monthlyFixed > 0 && avail < monthlyFixed * 3.2) add('B09', `가용 현금이 고정비 ${(avail / monthlyFixed).toFixed(1)}개월치`, 1 - avail / (monthlyFixed * 3.2))
  const side = active.filter(c => c.kind === 'side' || c.kind === 'special').length
  if (side >= 2 && side >= active.length * 0.6) add('B10', `진행 중인 일 ${active.length}건 가운데 ${side}건이 단기 일감`, side / Math.max(1, active.length))
  return out.sort((a, b) => b.severity - a.severity)
}
