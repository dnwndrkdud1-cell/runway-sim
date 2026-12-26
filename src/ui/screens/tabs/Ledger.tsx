import { useMemo, useState } from 'react'
import { available, backlogOf, calendar, debtOf, deferredOf, lastOf, payableOf, receivableOf, valuation, type GameState } from '../../../engine'
import { Btn, IndexTabs, Sheaf, cx } from '../../components/common'
import { VaultScene } from '../../pixel/Scenes'
import { lookOf } from '../../pixel/people'
import { CashChart, C1, C2, type Line } from '../../components/CashChart'
import { Passbook } from '../../components/Passbook'
import { flowLine, type Derived } from '../../derive'
import { saveFile } from '../../download'
import { useApp } from '../../store'
import { num, won, wonShort } from '../../text'
import { MonthNote, MonthSum } from '../../components/MonthSum'
import { Calendar, CalendarKey } from '../Play'

export const CAT: Record<string, string> = {
  capital: '자본금', rescue: '급히 구한 돈', customer: '고객 입금', advance: '선금', subscription: '구독·유지관리', side: '보조 상품', loan: '대출', invest: '투자', grant: '지원금', factoring: '채권 회수', wage: '급여', founder: '대표 급여', burden: '사업주 부담', onboarding: '채용 준비',
  rent: '임대·도구', cloud: '클라우드', misc: '기타', direct: '납품 직접비', model: '모델·서버', ad: '홍보', tax: '세금 준비', interest: '이자', principal: '원금', event: '사건', recruit: '모집', settlement: '퇴직 정산', refund: '환불', fixture: '고정',
}
export const ledgerCsv = (s: GameState) => '\ufeff개월차,연월,일,분류,내용,입금(만원),지급(만원),잔액(만원)\n' + s.ledger.map(r => { const c = calendar(Math.max(1, r.month)); return [r.month, r.month ? `${c.year}-${String(c.month).padStart(2, '0')}` : '시작', r.day, CAT[r.category] ?? r.category, `"${r.label.replace(/"/g, '""')}"`, r.in || '', r.out || '', r.balance].join(',') }).join('\n')

export const eventMarks = (s: GameState) => s.log.filter(l => l.kind === 'crisis' || l.kind === 'loanOk' || l.kind === 'release' || l.kind === 'termYes').map(l => ({ m: l.month, text: { crisis: '급여를 지급하지 못함', loanOk: '대출 입금', release: '제품 출시', termYes: '투자 유치 결정' }[l.kind]!, tone: l.kind === 'crisis' ? ('bad' as const) : undefined }))

export function Ledger({ d }: { d: Derived }) {
  const { app, set } = useApp()
  const s = app.game!.state, ms = s.months
  const [m, setM] = useState(s.turn)
  const [year, setYear] = useState(Math.max(1, Math.ceil(s.turn / 12)))
  const v = useMemo(() => valuation(s), [s])
  const lines: Line[] = useMemo(() => {
    const past = [{ m: 0, v: s.config.capital }, ...ms.map(x => ({ m: x.month, v: x.available }))].slice(-19)
    const now = past[past.length - 1]
    return [
      { key: 'real', name: '가용 현금', color: C1, pts: past },
      { key: 'base', name: '제때 들어올 때', color: C1, dash: '3 5', pts: [now, ...d.points.map(p => ({ m: p.month, v: p.base }))] },
      { key: 'safe', name: '한 달씩 늦을 때', color: C2, dash: '3 5', pts: [now, ...d.points.map(p => ({ m: p.month, v: p.safe }))] },
    ]
  }, [s, ms, d.points])
  const from = lines[0].pts[0].m
  const sel = ms[m - 1], rows = useMemo(() => s.ledger.filter(r => r.month === m), [s, m])
  const coming = s.schedule.slice().sort((a, b) => a.month - b.month)
  const down = async () => { const r = await saveFile(`RUNWAY_장부_${s.config.seed}_${s.turn}개월.csv`, ledgerCsv(s)); set(a => ({ ...a, notice: { text: r === 'saved' ? '장부를 저장했습니다' : '이 화면에서는 파일을 저장할 수 없습니다', tone: r === 'saved' ? 'info' : 'bad' } })) }
  const last = ms[ms.length - 1]
  const six = ms.slice(-6)
  const [leaf, setLeaf] = useState<'now' | 'due' | 'book' | 'worth'>('now'), [each, setEach] = useState(false)
  return (
    <>
      <div className="view sm"><VaultScene still={!app.prefs.motion} capital={s.cash} label={`${wonShort(s.cash)}원`} mood={s.phase === 'crisis' ? 'hard' : 'normal'} pace="standard" look={lookOf('founder')} /></div>
      <div className="panel">
      <h1 className="sr">장부</h1>
      <IndexTabs label="장부 서류" panel="sheet" at={leaf} onPick={v => setLeaf(v as typeof leaf)} list={[{ id: 'now', name: '현금', icon: 'coin' }, { id: 'due', name: '받을 돈', icon: 'mail' }, { id: 'book', name: '통장', icon: 'bank' }, { id: 'worth', name: '회사 값', icon: 'gem' }]} />
      <Sheaf name="장부 서류" tab k={leaf}>
      {leaf === 'now' && <section className="sec">
        <p className="sub">통장 잔액</p><p className="big num">{won(s.cash)}</p>
        <p className="sub num" style={{ marginTop: 4 }}>가용 {won(available(s))}, 용도 제한 {won(s.restricted)}</p>
        <p style={{ marginTop: 10 }}><b>{d.stay.line}</b><br /><span className="tiny">{d.stay.basis}. {flowLine(s)} 빌린 돈과 투자금은 번 돈으로 치지 않습니다.</span></p>
        <div style={{ marginTop: 14 }}><CashChart label="가용 현금과 여섯 달 예상" lines={lines} marks={eventMarks(s).filter(k => k.m >= from)} /></div>
        <p className="tiny" style={{ marginTop: 6 }}>점선은 가정입니다. 앞으로 새로 딸 계약은 넣지 않았습니다.</p>
        <h2 className="hd2" style={{ marginTop: 16 }}>이번 달 계산</h2>
        <MonthSum p={d.next} /><MonthNote p={d.next} />
      </section>}

      {leaf === 'due' && <>
      <section className="sec">
        <h2>아직 통장이 아닌 돈</h2>
        <dl className="kv num">
          <dt>계약 잔액</dt><dd>{won(backlogOf(s))}</dd><dt className="tiny" style={{ gridColumn: '1/-1' }}>서명했지만 검수를 통과하지 않은 금액</dt>
          <dt>받을 돈(미수금)</dt><dd>{won(receivableOf(s))}</dd><dt className="tiny" style={{ gridColumn: '1/-1' }}>매출로 잡았지만 아직 들어오지 않은 금액</dt>
          <dt>먼저 받은 돈(선수금)</dt><dd>{won(deferredOf(s))}</dd><dt className="tiny" style={{ gridColumn: '1/-1' }}>통장에는 있지만 아직 매출이 아닌 금액</dt>
          <dt>밀린 돈(미지급)</dt><dd style={payableOf(s) ? { color: 'var(--stamp)' } : undefined}>{won(payableOf(s))}</dd>
          <dt>남은 빚</dt><dd>{won(debtOf(s))}</dd><dt>세금 준비(가상 10%)</dt><dd>{won(s.taxAccrued)}</dd>
        </dl>
        {six.length >= 3 && <p className="note" style={{ marginTop: 12 }}>최근 {six.length}개월 장부 이익은 {won(six.reduce((a, x) => a + x.revenue - x.opOut, 0))}, 실제로 받은 돈에서 쓴 돈을 뺀 값은 {won(six.reduce((a, x) => a + x.opNet, 0))}입니다.{six.some(x => x.finNet) ? ` 대출·투자로 오간 ${won(six.reduce((a, x) => a + x.finNet, 0))}은 뺀 값입니다.` : ''}</p>}
      </section>

      <section className="sec">
        <h2>들어올 예정</h2>
        {coming.length ? <ul>{coming.slice(0, 12).map(x => <li key={x.id} className="row between" style={{ borderTop: '2px dotted var(--line)', minHeight: 44 }}><span>{x.label}<br /><span className="tiny num">{x.month}개월차 {x.timing === 'start' ? '초' : '말'}{x.delays > 0 && x.delays < 9 ? `, ${x.delays}번 미뤄짐` : ''}{x.kind === 'advance' ? ', 선금' : x.kind === 'invest' ? ', 투자(매출 아님)' : ''}</span></span><b className="num">{won(x.amount)}</b></li>)}</ul> : <p className="sub">예정된 입금이 없습니다.</p>}
      </section>
      </>}
      {leaf === 'book' && s.turn === 0 && <p className="sub">첫 달을 결재하면 통장이 찍힙니다.</p>}

      {leaf === 'book' && s.turn > 0 && sel && (
        <section className="sec">
          <div className="row between" style={{ marginBottom: 8 }}><h2>{m}개월차 통장</h2><span className="row" style={{ gap: 6 }}><Btn small onClick={() => setM(m - 1)} disabled={m <= 1} aria-label="이전 달">이전</Btn><Btn small onClick={() => setM(m + 1)} disabled={m >= s.turn} aria-label="다음 달">다음</Btn></span></div>
          <Passbook rows={rows} sum={sel} full={each} title={`${m}개월차 통장`} />
          {rows.length > 4 && <button type="button" className="link" aria-pressed={each} onClick={() => setEach(!each)}>{each ? '비슷한 돈끼리 묶어 보기' : `한 줄씩 모두 보기 (${rows.length}건)`}</button>}
          <p className="tiny num" style={{ marginTop: 6 }}>이월 {num(sel.opening)} + 들어온 돈 {num(sel.inflow)} − 나간 돈 {num(sel.outflow)} = {num(sel.closing)}만원. 매출 인식 {num(sel.revenue)}만원{sel.grossMargin !== null ? `, 이달에 나간 직접비를 뺀 이익률 ${Math.round(sel.grossMargin * 100)}%` : ', 이익률 계산 안 됨(매출 0)'}.</p>
        </section>
      )}

      {leaf === 'book' && <section className="sec">
        <h2 className="hd2">{lastOf(s.config)}개월</h2><Calendar s={s} onPick={setM} sel={m} /><CalendarKey />
        {ms.length > 0 && (
          <>
            <div className="chips" style={{ margin: '14px 0 8px' }} role="group" aria-label="연차">{Array.from({ length: Math.ceil(s.turn / 12) }, (_, i) => <button key={i} type="button" className="chip" aria-pressed={year === i + 1} onClick={() => setYear(i + 1)}>{i + 1}년차</button>)}</div>
            <div className="xscroll" tabIndex={0} role="region" aria-label={`${year}년차 월별 장부`}><table className="t num"><thead><tr><th>달(만원)</th><th>매출</th><th>입금</th><th>지급</th><th>월말</th><th>받을 돈</th><th>계약 잔액</th><th>빚</th></tr></thead>
              <tbody>{ms.slice((year - 1) * 12, year * 12).map(x => <tr key={x.month}><td>{x.month}</td><td>{num(x.revenue)}</td><td>{num(x.inflow)}</td><td>{num(x.outflow)}</td><td className={cx(x.payable > 0 && 'neg')}>{num(x.closing)}</td><td>{num(x.receivable)}</td><td>{num(x.backlog)}</td><td>{num(x.debt)}</td></tr>)}</tbody></table></div>
          </>
        )}
        <div style={{ marginTop: 10 }}><Btn small onClick={down}>장부 CSV 저장</Btn></div>
      </section>}

      {leaf === 'worth' && <section className="sec">
        <h2>회사의 값(가상, 통장 빼고)</h2>
        {v.na ? <p>산정 불가. {v.reason}.</p> : <><p className="big num">{wonShort(v.evLow)}~{wonShort(v.evHigh)}원</p><p className="sub">{v.method}. 현금을 더하고 빚을 빼면 {wonShort(v.equityLow)}~{wonShort(v.equityHigh)}원입니다.</p></>}
        <p className="tiny" style={{ marginTop: 6 }}>누가 실제로 내겠다는 값이 아니며, 급여를 줄 수 있는 돈도 아닙니다.</p>
        <div className="rule" />
        <h3>지분</h3>
        <ul>{s.cap.map(h => <li key={h.id} className="row between num" style={{ minHeight: 32 }}><span>{h.name}</span><span>{(h.bp / 100).toFixed(2)}%</span></li>)}</ul>
        {last && last.debt > 0 && <p className="tiny">빌린 돈: {s.loans.filter(l => l.balance > 0).map(l => `${l.label} ${num(l.balance)}만원(연 ${(l.rate * 100).toFixed(1)}%)`).join(', ')}</p>}
      </section>}
      </Sheaf>
      </div>
    </>
  )
}
