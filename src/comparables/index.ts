import cases from '../../data/comparables.v1.json' with { type: 'json' }
import type { GameState } from '../engine/types'
import { readPath, type Path } from './path'

export { readPath, type Path }
type Case = (typeof cases)[keyof typeof cases]
type Pair = { game: string; report: string }
type Two = [Pair, Pair]
type Match = { example: Case; basis: string; similar: Two; different: Two }
const pair = (game: string, report: string): Pair => ({ game, report })

const market = { gov: '공공', b2b: '기업 자동화', mfg: '제조', research: '모델·인프라 연구', consumer: '소비자' }

/** 먼저 충족한 구체적 경로 하나만 고른다. 각 조건의 관측값을 비교 문장에도 남긴다. */
function match(p: Path): Match | null {
  const release = `${p.launch}개월차에 제품을 공개해 ${p.version}판까지 만들었다.`
  const target = `주력 시장을 ${market[p.sector]} 한 분야로 잡았다.`
  const verified = `검수를 마친 본업 계약 ${p.projects}건 중 ${p.collected}건에서 입금이 있었다.`
  const pilot = `제품 공개 전 들어온 문의 ${p.pilots}건을 유상으로 검증하고 대금을 받았다.`
  if (p.sector === 'consumer') {
    if (!p.launch || p.subscriptionMonths < 3 || !p.conversions || (p.version ?? 0) < 2) return null
    const example = cases.subscription, f = example.source
    return {
      example, basis: '구독료를 3개월 이상 받고 제품을 개선한 소비자 사업입니다.',
      similar: [
        pair(`체험에서 유료로 ${p.conversions}건 전환됐고 구독료가 ${p.subscriptionMonths}개월 들어왔다.`, f.model),
        pair(release, f.product),
      ],
      different: [
        pair('가입자 수에 월 요금을 곱해 매달 청구했다.', f.duration),
        pair('개인 사용자를 대상으로 구독을 받았다.', f.customers),
      ],
    }
  }
  if (!p.collected) return null
  if (p.sector === 'gov' && p.launch) {
    const example = cases.publicProduct, f = example.source
    return {
      example, basis: '공공 사업에서 검수와 입금이 확인된 계약이 있고 자체 제품도 공개했습니다.',
      similar: [pair(`공공 분야에서 ${verified}`, f.model), pair(`${p.launch}개월차에 자체 제품을 공개했다.`, f.product)],
      different: [pair(`주력 제품은 하나로, 현재 ${p.version}판이다.`, f.scope), pair(target, f.customers)],
    }
  }
  // 공시의 단일 고객 10% 기준과 같은 눈금만 사용한다. 분모가 다른 두 비중은 합산하지 않는다.
  if (p.sector === 'b2b' && p.pilots && p.operatingCash > 0 && p.largest !== null && p.largest * 10 < p.projectAmount) {
    const example = cases.platform, f = example.source
    return {
      example, basis: '기업 고객에게 유상 검증을 제공했고, 최대 고객의 검수액 비중이 10% 미만이며 최근 1년 영업 순현금이 플러스입니다.',
      similar: [
        pair(`검수 고객 ${p.clients}곳 중 가장 큰 고객도 전체 검수액의 10% 미만이었다.`, f.concentration),
        pair(`최근 12개월간 영업으로 들어온 돈이 나간 돈보다 많았다.`, f.cash),
      ],
      different: [pair(pilot, f.pilot), pair(target, f.customers)],
    }
  }
  if (p.launch && p.maintenanceMonths >= 3 && (p.sector === 'research' || !p.pilots && !p.repeats)) {
    const example = cases.support, f = example.source
    return {
      example, basis: '제품을 공개했고 본업 수금 기록과 3개월 이상의 유지관리 입금 기록이 있습니다.',
      similar: [pair(`${release} ${verified}`, f.model), pair(`유지관리·라이선스 대금이 ${p.maintenanceMonths}개월 들어왔다.`, f.maintenance)],
      different: [
        pair('검수를 마친 계약에 월 단위 관리료를 붙였다.', f.mix),
        pair(`대표를 포함해 가장 큰 팀도 ${p.peakTeam}명이었다.`, f.organization),
      ],
    }
  }
  if (p.repeats || (p.pilots && p.collected >= 2)) {
    const example = cases.deployment, f = example.source
    return {
      example, basis: p.repeats ? '기존 고객과 다시 계약해 대금을 받았습니다.' : '두 건 이상 수금했고 그중 제품 공개 전 문의로 시작한 유상 검증이 있었습니다.',
      similar: [pair(verified, f.model), pair(p.repeats ? `기존 고객의 후속 계약 ${p.repeats}건을 검수하고 수금했다.` : pilot, p.repeats ? f.expansion : f.pilot)],
      different: [
        pair(target, f.customers),
        p.investment ? pair(p.launch ? '한 제품에 개발력을 모았다.' : '자체 제품 공개 전까지 프로젝트를 수행했다.', f.product)
          : pair('창업 후 추가 지분투자 입금은 없었다.', f.capital),
      ],
    }
  }
  return null
}

function archetype(p: Path) {
  if (p.subscriptionMonths) return '월 구독형'
  if (p.maintenanceMonths) return '구축·유지관리형'
  if (p.repeats) return '후속 계약형'
  if (p.projects) return '프로젝트 납품형'
  if (p.launch) return '제품 출시형'
  return '초기 검증형'
}

/** 공시 비교는 결말을 바꾸지 않는 읽기 전용 부록이다. 원자료가 없는 판에는 실명·별칭을 모두 반환하지 않는다. */
export function compareRun(s: GameState) {
  const path = readPath(s)
  const general = { path, title: archetype(path), match: null }
  if (s.phase !== 'ended' || !s.outcome || path.months < 12 || path.months !== s.turn ||
    s.months.some((m, i) => m.month !== i + 1) || s.flags.scams > 0 || (s.governance?.losses ?? 0) > 0 ||
    ['insolvent', 'windDown'].includes(s.outcome.ending) || s.log.some(l => l.kind === 'scammed')) return general
  const result = match(path)
  if (!result) return general
  const { source } = result.example
  if (!source.url?.startsWith('https://') || !source.issuer || !source.report || !source.period || !source.sections ||
    !source.growth || !source.development || !source.model || [...result.similar, ...result.different].some(item => !item.report)) return general
  return { path, title: result.example.alias, match: result }
}
