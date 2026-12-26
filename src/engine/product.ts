import { contextOf, sectorOf } from './data'
import { drivers, log } from './log'
import { buildMod } from './team'
import type { TeamMetrics } from './team'
import { hookOf } from './relic'
import { PREVIEW, clamp, u } from './rng'
import type { TeamBonus } from './synergy'
import type { Book } from './economy'
import { marketSeedOf } from './market'
import type { GameState } from './types'

export interface ReleaseCheck { items: { key: string; label: string; now: number; need: number; ok: boolean }[]; ready: boolean; beta: boolean; betaWhy: string }

/** 기능 완성률 100%와 출시 준비 완료는 다르다. 보안 기준은 건너뛸 수 없다. */
export function releaseCheck(s: GameState): ReleaseCheck {
  const d = sectorOf(s.sector), c = contextOf(s.context), p = s.product
  const needSec = d.releaseSecure + Math.round(c.secureAdd * 0.5)
  const items = [
    { key: 'progress', label: '기능 완성', now: Math.min(100, Math.floor((100 * p.progress) / p.required)), need: 100, ok: p.progress >= p.required },
    { key: 'reliability', label: '신뢰도(시험)', now: Math.floor(p.reliability), need: d.releaseReliability, ok: p.reliability >= d.releaseReliability },
    { key: 'evidence', label: '고객 근거', now: Math.floor(s.evidence), need: d.releaseEvidence, ok: s.evidence >= d.releaseEvidence },
    { key: 'secure', label: '보안 증거', now: Math.floor(p.secure), need: needSec, ok: p.secure >= needSec },
  ]
  const ready = items.every(i => i.ok)
  const beta = !ready && p.progress >= p.required * 0.8 && p.reliability >= d.releaseReliability - 12 && s.evidence >= d.releaseEvidence * 0.6 && p.secure >= needSec
  const betaWhy = p.secure < needSec ? '보안 증거가 기준 아래라 제한 공개도 할 수 없습니다' : p.progress < p.required * 0.8 ? '기능이 80%는 되어야 합니다' : p.reliability < d.releaseReliability - 12 ? '신뢰도가 너무 낮습니다' : '고객 근거가 더 필요합니다'
  return { items, ready, beta, betaWhy }
}

export function buildPoints(s: GameState, m: TeamMetrics, b: TeamBonus, t: number): number {
  const clarity = 0.65 + (0.35 * s.clarity) / 100
  const debt = 1 - s.product.debt / 180
  const focus = s.policies.focus === 'ship' ? 1.12 : s.policies.focus === 'quality' ? 0.9 : s.policies.focus === 'sales' ? 0.95 : s.policies.focus === 'docs' ? 0.95 : 1
  const exp = s.activeBottlenecks.includes('B03') ? 0.92 : 1
  const v = m.power.build * clarity * debt * b.buildMult * buildMod(s, t) * focus * exp * (1 + hookOf(s, 'build'))
  drivers(s, 'build', [
    { label: '팀 개발력', value: m.power.build, unit: '점' },
    { label: `범위 명확도 ${Math.floor(s.clarity)}`, value: m.power.build * (clarity - 1), unit: '점' },
    { label: `유지보수 빚 ${Math.floor(s.product.debt)}`, value: m.power.build * clarity * (debt - 1), unit: '점' },
    { label: s.relics.length ? '조합·사건·집중·비법' : '조합·사건·집중', value: v - m.power.build * clarity * debt, unit: '점' },
  ])
  return v
}

export function updateProduct(s: GameState, t: number, m: TeamMetrics, b: TeamBonus, points: number, productPts: number, book: Book): void {
  const p = s.product
  const seed = marketSeedOf(s.config)
  const qf = s.policies.focus === 'quality' ? 1.3 : s.policies.focus === 'ship' ? 0.85 : 1
  const qa = clamp(m.qaCov * qf, 0, 100)
  const wasReady = p.released
  p.progress += productPts
  p.version = p.released ? 1 + Math.floor(Math.max(0, p.progress - p.required) / (p.required * 0.6)) : 1
  // 결함: 시험이 감당하는 양을 넘는 개발량만큼 쌓인다
  const newDef = Math.max(0, points - qa / 15) * 0.9 * b.defectMult * (s.policies.workMode === 'crunch' ? 1.35 : 1)
  const fixed = (qa / 100) * (0.8 + 0.1 * p.defect)
  p.defect = clamp(p.defect + newDef - fixed, 0, 100)
  const gainQa = qa / 12, gainDoc = s.docs / 30, lossDef = p.defect / 4, pull = (36 - p.reliability) * 0.16
  const relBefore = p.reliability
  p.reliability = clamp(p.reliability + pull + gainQa + gainDoc - lossDef + b.reliabilityAdd, 0, 100)
  drivers(s, 'reliability', [
    { label: `시험 충족률 ${Math.round(qa)}%`, value: gainQa },
    { label: `문서화 ${Math.floor(s.docs)}`, value: gainDoc },
    { label: `남은 결함 ${Math.floor(p.defect)}`, value: -lossDef },
    { label: '시간이 지나며 낡음', value: pull },
    { label: '조합 효과', value: b.reliabilityAdd },
  ])
  void relBefore
  p.debt = clamp(p.debt + points * 0.28 * (1.15 - s.clarity / 200) - (0.35 * m.power.secure + 0.01 * s.docs + (s.policies.focus === 'quality' ? 1.3 : 0)) + (s.activeBottlenecks.includes('B05') ? 1.4 : 0), 0, 100)
  // 보안 증거는 꾸준히 쌓이고 천천히 낡는다
  const st = m.coverage.secure * 0.94
  p.secure = clamp(p.secure + (st - p.secure) * (st > p.secure ? 0.18 : 0.045), 0, 100)
  p.modules = clamp(p.modules + productPts * 0.42 * clamp(s.docs / 60, 0.25, 1.2) + b.modulesAdd, 0, 100)
  s.diff = clamp(s.diff * 0.985 + productPts * 0.34 + s.evidence * 0.006 + (p.secure > 60 ? 0.35 : 0) - (s.activeBottlenecks.includes('B10') ? 1 : 0), 0, 100)

  // 장애
  const live = p.released || s.contracts.some(c => c.stage === 'signed' || c.stage === 'review') || s.maintenance.length > 0
  if (live && !s.config.fixture?.noEvents) {
    const parts = { defect: p.defect * 0.0022, rel: Math.max(0, 58 - p.reliability) * 0.0025, sec: Math.max(0, 40 - p.secure) * 0.0013 }
    const beta = (s.flags.betaUntil ?? 0) >= t ? 1.6 : 1
    const prob = (0.012 + parts.defect + parts.rel + parts.sec) * b.incidentMult * beta
    if (seed !== PREVIEW && u(seed, 'incident', t) < prob) {
      const cost = Math.round((50 + 190 * u(seed, 'incident', t, 'cost')) * b.recoveryMult)
      const why = Math.max(parts.defect, parts.rel, parts.sec) < 0.012 ? 'rare' : parts.defect >= parts.rel && parts.defect >= parts.sec ? 'defect' : parts.rel >= parts.sec ? 'reliability' : 'secure'
      s.incidents++
      s.reputation = clamp(s.reputation - 5 * b.recoveryMult, 0, 100)
      p.reliability = clamp(p.reliability - 6 * b.recoveryMult, 0, 100)
      s.mods.push({ key: 'churn', add: 0.022 * b.recoveryMult, from: t, until: t + 1, source: 'incident' })
      book.pay({ id: `incident:${t}`, category: 'event', label: '장애 복구 비용', amount: cost }, 22)
      log(s, t, 'incident', 'bad', { why, cost, defect: Math.floor(p.defect), rel: Math.floor(p.reliability), p: Math.round(prob * 1000) / 10 }, { cash: -cost })
    }
  }
  if (!wasReady && p.progress >= p.required && p.progress - productPts < p.required) log(s, t, 'featureDone', 'info', {})
}

export function updateMarketFit(s: GameState, t: number, m: TeamMetrics, b: TeamBonus): void {
  const f = s.policies.focus
  const discover = m.power.sell * 0.5 + m.power.care * 0.78
  const k = f === 'interview' ? 1.95 : 1
  const cold = s.activeBottlenecks.includes('B06') ? 0.85 : 1
  const gain = discover * 1.75 * k * cold * (1 - s.evidence / 108)
  const usage = s.saas.paid > 0 ? Math.min(2.2, 0.5 + s.saas.paid / 260) * (1 - s.evidence / 110) : 0
  s.interviews += Math.round(discover * 1.05 * k)
  const fade = 0.3 + s.evidence * 0.013 // 고객의 문제도 조금씩 바뀐다
  s.evidence = clamp(s.evidence + gain + usage - fade, 0, 100)
  drivers(s, 'evidence', [
    { label: `영업·고객 활동 ${discover.toFixed(1)}점`, value: discover * 1.75 * cold * (1 - s.evidence / 108) },
    { label: '고객 인터뷰 집중', value: f === 'interview' ? gain - gain / k : 0 },
    { label: '유료 사용 기록', value: usage },
    { label: '시간이 지나며 낡음', value: -fade },
  ])
  const p = s.product
  const proof = 0.62 * Math.min(100, (100 * p.progress) / p.required) + 0.38 * p.reliability
  const target = clamp(Math.sqrt(Math.max(0, s.evidence) * Math.max(0, proof)) + b.fitAdd * Math.min(1, s.evidence / 30) + s.diff * 0.06, 0, 100)
  const before = s.fit
  s.fit = clamp(s.fit + (target - s.fit) * 0.27, 0, 100)
  drivers(s, 'fit', [
    { label: `고객 근거 ${Math.floor(s.evidence)}`, value: (s.evidence - before) * 0.13 },
    { label: `해결 증명 ${Math.round(proof)}`, value: (proof - before) * 0.13 },
    { label: '조합·차별화', value: (b.fitAdd * Math.min(1, s.evidence / 30) + s.diff * 0.06) * 0.27 },
  ])
  // 범위 명확도, 문서화
  const active = s.contracts.filter(c => c.stage === 'signed' || c.stage === 'review').length
  const ct = 33 + 0.44 * m.pmCov + b.clarityAdd - Math.max(0, active - 3) * 4 - (f === 'ship' ? 3 : 0)
  s.clarity = clamp(s.clarity + (ct - s.clarity) * 0.24, 0, 100)
  const dt = 8 + 0.82 * m.docCov * (f === 'docs' ? 1.2 : 1)
  s.docs = clamp(s.docs + (dt - s.docs) * 0.1 + (f === 'docs' ? 2 : 0), 0, 100)
  s.reputation = clamp(s.reputation - Math.max(0, s.reputation - 12) * 0.006 - (s.activeBottlenecks.includes('B02') ? 1.5 : 0) + (s.product.released && sectorOf(s.sector).model === 'saas' ? clamp((s.fit - 35) / 60, -0.4, 0.7) : 0), 0, 100)
}
