import { useMemo } from 'react'
import { compareRun, type Path } from '../../comparables'
import type { GameState } from '../../engine'
import { num, won } from '../text'
import './growth.css'

function PathDetails({ p, basis }: { p: Path; basis?: string }) {
  const span = Math.min(12, p.months)
  return (
    <details>
      <summary>이번 판에서 읽은 기록</summary>
      {basis && <p className="sub"><b>선정 이유</b> {basis}</p>}
      <dl className="kv num">
        <dt>본업 검수 / 일부라도 수금</dt><dd>{p.projects}건 / {p.collected}건</dd>
        <dt>수금 중 공개 전 문의 / 후속 계약</dt><dd>{p.pilots}건 / {p.repeats}건</dd>
        <dt>검수 고객</dt><dd>{p.clients}곳</dd>
        {p.largest !== null && <><dt>최대 고객 / 전체 검수액</dt><dd>{won(p.largest)} / {won(p.projectAmount)}</dd></>}
        <dt>고객 인터뷰</dt><dd>{num(p.interviews)}회</dd>
        <dt>제품 개발</dt><dd>{p.launch ? `${p.launch}개월차 공개 · ${p.version}판` : '공개 전'}</dd>
        {p.sector === 'consumer' && <>
          <dt>체험 / 유료 전환</dt><dd>{num(p.trials)}건 / {num(p.conversions)}건</dd>
          <dt>유료 고객이 있던 달</dt><dd>{p.paidMonths}개월</dd>
        </>}
        <dt>구독 / 유지관리 입금</dt><dd>{p.subscriptionMonths}개월 / {p.maintenanceMonths}개월</dd>
        <dt>최근 {span}개월 영업 순현금</dt><dd>{won(p.operatingCash)}</dd>
        <dt>영업 지출을 충당한 달</dt><dd>{p.cashMonths} / {span}개월</dd>
        <dt>창업 후 지분투자 입금</dt><dd>{won(p.investment)}</dd>
        <dt>대출 / 지원금 입금</dt><dd>{won(p.loan)} / {won(p.grant)}</dd>
        <dt>첫 달 / 최대 / 마지막 인원</dt><dd>{p.firstTeam} / {p.peakTeam} / {p.lastTeam}명</dd>
      </dl>
      <p className="tiny">검수액은 부업과 사건 일감을 뺀 본업 계약액입니다. 고객별 금액은 같은 거래처 이름을 합쳤습니다. 제품 판수는 개발 진척을 보여 주며 연구개발비와 단위가 다릅니다.</p>
    </details>
  )
}

export function GrowthComparison({ state }: { state: GameState }) {
  const { path, title, match } = useMemo(() => compareRun(state), [state])
  const source = match?.example.source
  const cross = source && 'crossCheck' in source ? source.crossCheck : null
  return (
    <section className="growth" aria-label="성장 경로 비교">
      <div className="masthead"><span>성장 경로 비교 · {path.months}개월</span><span>{match ? '가상 별칭' : '일반 유형'}</span></div>
      <h2>{title}</h2>
      {match && source ? <>
        <p className="sub">{match.example.route} · {source.period} 기준</p>
        {(['similar', 'different'] as const).map(k => (
          <div className="growth-group" key={k}>
            <h3>{k === 'similar' ? '닮은 점' : '다른 점'}</h3>
            <ol>{match[k].map(({ game, report }, i) => (
              <li key={i}><p><b>이번 판</b> {game}</p><p className="sub"><b>사례</b> {report}</p></li>
            ))}</ol>
          </div>
        ))}
        <p className="tiny">회사의 운영 방식만 비교합니다. 개인이나 팀원의 평가와 무관합니다. 게임 속 사건과 결말은 모두 허구이며, 이 비교는 예측이나 투자 조언이 아닙니다.</p>
      </> : <p className="sub">이번 판은 실제 기업과 연결하지 않고 게임 기록으로만 분류했습니다.</p>}
      <PathDetails p={path} basis={match?.basis} />
      {source && <details>
        <summary>공식 출처와 성장 기록</summary>
        <div className="growth-source">
          <h3>공식 출처 · {source.issuer}</h3>
          <p>{source.report}</p>
          <p className="sub">{source.sections}</p>
          <p>{source.growth}</p>
          {!match?.similar.some(item => item.report === source.model) && <p>{source.model}</p>}
          <p>{source.development}</p>
          {'capital' in source && !match?.different.some(item => item.report === source.capital) && <p>{source.capital}</p>}
          <span>{source.url}</span>
          {cross && <><p>{cross.report}</p><span>{cross.url}</span></>}
        </div>
      </details>}
    </section>
  )
}
