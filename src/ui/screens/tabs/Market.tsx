import { useState } from 'react'
import { BREAK, COEF, acceptChance, contextOf, eventFor, mrrOf, pricePressure, releaseCheck, reuseRatio, sectorOf, signChance, upkeepChurn, type Contract, type GameState } from '../../../engine'
import { Blank, Btn, DriverList, IndexTabs, Sheaf, Meter, Sheet, cx } from '../../components/common'
import { SectorScene } from '../../pixel/Scenes'
import { Spark } from '../../components/CashChart'
import { byDefault, type Derived } from '../../derive'
import { useApp } from '../../store'
import { num, won } from '../../text'
import { fillEvent } from './Decide'

type WhyKey = 'price' | 'lead' | 'evidence' | 'fit' | 'reliability' | 'build' | 'churn'
const WHY: Record<WhyKey, { title: string; note: string; unit?: string }> = {
  price: { title: '계약 금액은 왜 이만큼인가요', note: '분야의 기준 금액에서 더하고 빼는 비율입니다. 경쟁이 세질수록 고객이 깎아 부르고, 본 제품에 쌓은 차별화가 그만큼 막아 줍니다. 새로 오는 문의부터 적용됩니다.' },
  lead: { title: '문의는 왜 이만큼 오나요', note: '한 달에 새로 오는 본 계약 문의의 기댓값을 이루는 항목입니다. 실제 문의 수는 시드로 정해집니다.', unit: '건' },
  evidence: { title: '고객 근거가 변한 이유', note: '고객이 어떤 문제에 돈을 내는지 우리가 아는 정도입니다. 만나지 않으면 조금씩 낡습니다.' },
  fit: { title: '시장 적합도가 변한 이유', note: '고객 근거와 해결 증명을 곱한 값을 천천히 따라갑니다. 한쪽만 높으면 오르지 않습니다.' },
  reliability: { title: '신뢰도가 변한 이유', note: '시험과 문서가 올리고 남은 결함이 끌어내립니다. 실제 보안·품질 인증 점수가 아닙니다.' },
  build: { title: '개발 속도는 왜 이만큼인가요', note: '이번 달에 만들 수 있는 양입니다.' },
  churn: { title: '고객은 왜 떠나나요', note: '매달 유료 고객이 떠날 확률을 이루는 항목입니다.' },
}
export function Market({ d }: { d: Derived }) {
  const { app } = useApp()
  const s = app.game!.state, sec = sectorOf(s.sector), saas = sec.model === 'saas'
  const [why, setWhy] = useState<WhyKey | null>(null)
  const ms = s.months, t = d.brief.month
  const rc = releaseCheck(s)
  const Line = ({ name, value, k, note }: { name: string; value: number; k: WhyKey; note?: string }) => (
    <div><Meter name={name} value={value} /><div className="row between"><span className="tiny">{note}</span><button type="button" className="link" onClick={() => setWhy(k)}>왜 변했나요</button></div></div>
  )
  const hist = s.eventHistory.slice().reverse(), cut = pricePressure(s)
  const [leaf, setLeaf] = useState<'out' | 'made' | 'work' | 'past'>('out')
  return (
    <>
      <div className="view sm"><SectorScene id={s.sector} crew={s.staff.map(p => p.id)} still={!app.prefs.motion} /></div>
      <div className="panel">
      <h1 className="sr">시장, {contextOf(s.context).name}</h1>
      <IndexTabs label="시장 서류" panel="sheet" at={leaf} onPick={v => setLeaf(v as typeof leaf)} list={[{ id: 'out', name: '시장', icon: 'news' }, { id: 'made', name: '제품', icon: 'plane' }, { id: 'work', name: '일감', icon: 'docs' }, { id: 'past', name: '지난 일', icon: 'cal' }]} />
      <Sheaf name="시장 서류" tab k={leaf}>
      {leaf === 'out' && <>
      <section className="sec">
        <h2>{contextOf(s.context).name}의 날씨</h2>
        <ul>
          <Gauge name="사려는 사람" v={`${Math.round(s.market.demand * 100)}%`} note="평소를 100으로" list={ms.map(m => m.demand)} />
          <Gauge name="경쟁" v={String(Math.floor(s.market.competition))} note={s.diff > 20 ? `우리 차별화 ${Math.floor(s.diff)}` : '높을수록 어렵습니다'} list={ms.map(m => m.competition)} />
          <Gauge name="모델 단가" v={`${Math.round(s.market.modelCost * 100)}%`} note="시작한 달을 100으로" />
          <Gauge name="투자 분위기" v={s.market.funding > 65 ? '좋음' : s.market.funding > 38 ? '보통' : '얼어붙음'} note={`${Math.round(s.market.funding)}/100`} />
          <Gauge name="새 대출 금리" v={`연 ${(s.market.loanRate * 100).toFixed(1)}%`} note="대출이 나오는 달의 금리로 정해집니다" />
        </ul>
        {!saas && cut >= 0.01 && <p className="note" style={{ marginTop: 10 }}><b>가격 압력.</b> 비슷한 서비스가 늘어 새 고객이 {Math.round(cut * 100)}% 깎아 부릅니다. 본 제품을 계속 고치면 줄어듭니다.</p>}
        {!saas && <button type="button" className="link" onClick={() => setWhy('price')}>계약 금액은 왜 이만큼인가요</button>}
        {d.brief.signal && <p className="note" style={{ marginTop: 10 }}><b>다음 달 조짐.</b> {d.brief.signal}</p>}
      </section>

      <section className="sec">
        <h2>고객이 우리를 아는 만큼</h2>
        <Line name="고객 근거" value={s.evidence} k="evidence" note={`만난 고객 ${s.interviews}명`} />
        <Line name="시장 적합도" value={s.fit} k="fit" />
        <Meter name="평판" value={s.reputation} />
        <button type="button" className="link" onClick={() => setWhy('lead')}>문의는 왜 이만큼 오나요</button>
      </section>
      </>}

      {leaf === 'made' && <>
      <section className="sec">
        <h2>{s.product.released ? `제품 ${s.product.version}판` : '첫 제품'}</h2>
        {s.product.released ? (
          <>
            <p className="sub" style={{ marginBottom: 6 }}>{s.product.releaseMonth}개월차에 출시했습니다. 지금까지 장애 {s.incidents}번.</p>
            <Line name="신뢰도" value={s.product.reliability} k="reliability" note={`남은 결함 ${Math.floor(s.product.defect)}`} />
            <Meter name="보안 증거" value={s.product.secure} />
          </>
        ) : (
          <>
            <p className="sub" style={{ marginBottom: 6 }}>네 가지를 모두 채워야 출시할 수 있습니다. 세로 금이 기준입니다.</p>
            {rc.items.map(i => <Meter key={i.key} name={i.label} value={i.now} mark={i.need} ok={i.ok} text={`${i.ok ? '○ ' : ''}${i.now}/${i.need}`} />)}
            {!rc.ready && <p className="tiny" style={{ marginTop: 6 }}>{rc.beta ? '아는 고객에게만 먼저 열 수 있습니다.' : `${rc.betaWhy}.`}</p>}
          </>
        )}
        <Meter name="문서화" value={s.docs} />
        <Meter name="범위 명확도" value={s.clarity} />
        <Meter name="공통 모듈" value={s.product.modules} text={`${Math.floor(s.product.modules)}`} />
        <p className="tiny">다음 계약의 개발량이 {Math.round(reuseRatio(s, d.bonus) * 100)}% 줄어듭니다. 유지보수 빚 {Math.floor(s.product.debt)}.</p>
        <div className="row wrap" style={{ gap: '0 18px' }}>
          <button type="button" className="link" onClick={() => setWhy('build')}>개발 속도는 왜 이만큼인가요</button>
          {!s.product.released && <button type="button" className="link" onClick={() => setWhy('reliability')}>신뢰도가 변한 이유</button>}
        </div>
      </section>

      {saas && s.product.released && (
        <section className="sec">
          <h2>구독</h2>
          <dl className="kv num"><dt>유료 고객</dt><dd><b>{num(s.saas.paid)}명</b></dd><dt>지난달 체험</dt><dd>{num(s.saas.lastTrials)}명</dd><dt>새로 결제</dt><dd>+{num(s.saas.lastNew)}명</dd><dt>떠난 고객</dt><dd>−{num(s.saas.lastChurn)}명</dd><dt>매달 청구액</dt><dd>{won(mrrOf(s))}</dd></dl>
          <Spark values={ms.map(m => m.paid)} w={280} h={44} />
          <button type="button" className="link" onClick={() => setWhy('churn')}>고객은 왜 떠나나요</button>
        </section>
      )}

      </>}
      {leaf === 'work' && <Pipeline s={s} d={d} t={t} />}

      {leaf === 'past' && (
        <section className="sec"><h2>지나간 사건 {hist.length}건</h2>
          {!hist.length && <Blank art="news" title="아직 겪은 사건이 없습니다">답한 사건이 달마다 여기에 쌓입니다.</Blank>}
          <ul>{hist.slice(0, 40).map((h, i) => { const e = eventFor(h.id, s.sector); const c = e.choices.find(x => x.id === h.choice); return <li key={i} style={{ borderTop: '2px dotted var(--line)', padding: '9px 0' }}><span className="tiny num">{h.month}개월차</span> <b>{e.name}</b><br /><span className="sub">{c ? `${byDefault(app.game!.run, h.month, h.id) ? '고르지 않아 기본값으로: ' : ''}${c.label}` : `우리와 상관없었음. ${h.noop ?? ''}`}</span>{c && <><br /><span className="tiny">{fillEvent(e.lesson, {})}</span></>}</li> })}</ul>
        </section>
      )}
      </Sheaf>
      </div>
      {why && <Sheet title={WHY[why].title} onClose={() => setWhy(null)}><DriverList list={s.drivers[why] ?? []} unit={WHY[why].unit} /><p className="tiny" style={{ marginTop: 12 }}>{WHY[why].note}</p></Sheet>}
    </>
  )
}

function Gauge({ name, v, note, list }: { name: string; v: string; note: string; list?: number[] }) {
  return <li className="row between" style={{ borderTop: '2px dotted var(--line)', minHeight: 48 }}><span>{name}<br /><span className="tiny">{note}</span></span><span className="row" style={{ gap: 12 }}>{list && <Spark values={list.slice(-18)} w={72} h={26} />}<b className="num" style={{ minWidth: '4.2em', textAlign: 'right' }}>{v}</b></span></li>
}

function Pipeline({ s, d, t }: { s: GameState; d: Derived; t: number }) {
  const [more, setMore] = useState(false)
  const live = s.contracts
  const by = (st: Contract['stage'][]) => live.filter(c => st.includes(c.stage))
  const work = by(['signed', 'review']), early = by(['lead', 'proposal', 'offer'])
  const done = s.closed.filter(c => c.accepted > 0).slice(-12).reverse()
  const lost = s.closed.filter(c => c.accepted === 0).length
  const state = (c: Contract): { a: string; b: string; bad?: boolean } => {
    if (c.stage === 'lead') return s.evidence >= c.needEvidence ? { a: '문의', b: s.clarity > 28 ? '다음 달 제안서를 보냅니다' : '범위 명확도가 28을 넘어야 제안할 수 있습니다', bad: s.clarity <= 28 } : { a: '문의', b: `고객 근거 ${c.needEvidence} 필요, 지금 ${Math.floor(s.evidence)}`, bad: true }
    if (c.stage === 'proposal') { const left = Math.max(1, c.created + c.cycle - s.turn); return { a: c.tries ? '두 번째 제안' : '제안 검토', b: `${left <= 1 ? '다음 달에' : `${left}달 뒤`} 결정, 지금 확률 ${Math.round(signChance(s, c, d.m, d.bonus, t) * (c.tries ? 0.45 : 1) * 100)}%` } }
    if (c.stage === 'offer') return { a: '답을 기다림', b: '결정 화면에서 답해 주세요', bad: true }
    if ((c.stage === 'signed' || c.stage === 'review') && c.rework >= BREAK.holds - 1) return { a: c.stage === 'review' ? '검수' : `보완 ${c.rework}번째`, b: `한 번 더 보류되면 깨집니다${c.received ? `. 깨지면 받은 돈 ${won(c.received)}을 돌려줍니다` : ''}`, bad: true }
    if (c.stage === 'review') { const a = acceptChance(s, c, d.m, d.bonus, t); return { a: '검수', b: a.blocked ? `보안 기준 ${Math.round(a.needSec)}에 못 미쳐 보류 중` : `통과 확률 ${Math.round(a.p * 100)}%${a.qaGap > 0 ? `, 시험 ${Math.round(a.needQa)} 필요` : ''}`, bad: a.blocked } }
    const left = c.due - s.turn - 1 // 지금 결재할 달까지 남은 달
    if (left <= -BREAK.after) return { a: `납기 ${-left}달 지남`, b: `이번 달에도 못 끝내면 ${Math.round(BREAK.p * 100)}% 확률로 깨집니다${c.received ? `. 깨지면 받은 돈 ${won(c.received)}을 돌려줍니다` : ''}`, bad: true }
    return { a: left < 0 ? `납기 ${-left}달 지남` : left === 0 ? '이번 달 납기' : `납기 ${left}달 남음`, b: c.rework ? `보완 ${c.rework}번째` : '진행 중', bad: left < 0 }
  }
  const Row = (c: Contract) => {
    const x = state(c), tot = c.buildNeed + c.deliverNeed, pct = c.stage === 'signed' && tot > 0 ? (100 * (Math.min(c.buildDone, c.buildNeed) + Math.min(c.deliverDone, c.deliverNeed))) / tot : 0
    return (
      <li key={c.id} style={{ borderTop: '2px dotted var(--line)', padding: '10px 0' }}>
        <div className="row between" style={{ alignItems: 'flex-start' }}><span><b>{c.client}</b><br /><span className="sub">{c.title}</span></span><b className="num" style={{ whiteSpace: 'nowrap' }}>{won(c.amount)}</b></div>
        <p className="sub" style={{ color: x.bad ? 'var(--stamp)' : undefined }}>{x.a}. {x.b}</p>
        {c.stage === 'signed' && <span className="meter" style={{ gridTemplateColumns: '1fr 3em' }}><span className="bar"><i style={{ width: `${pct}%` }} /></span><span className="v num">{Math.round(pct)}%</span></span>}
        {(c.stage === 'signed' || c.stage === 'review') && <p className="tiny num">받은 돈 {won(c.received)}, 검수 뒤 {c.payLag}개월에 나머지</p>}
      </li>
    )
  }
  return (
    <>
      <section className="sec"><h2>하고 있는 일 {work.length}건</h2>{work.length ? <ul>{work.map(Row)}</ul> : <p className="sub">아직 서명한 계약이 없습니다.</p>}</section>
      <section className="sec"><h2>이야기 중인 고객 {early.length}곳</h2>{early.length ? <ul>{(more ? early : early.slice(0, 5)).map(Row)}</ul> : <p className="sub">{sectorOf(s.sector).model === 'saas' && !s.product.released ? '제품을 출시하면 체험하는 사람이 들어옵니다.' : '문의가 없습니다. 영업과 고객 역할에 시간을 써 보세요.'}</p>}{early.length > 5 && <Btn small onClick={() => setMore(!more)}>{more ? '접기' : `나머지 ${early.length - 5}곳`}</Btn>}</section>
      {(done.length > 0 || s.maintenance.length > 0) && (
        <section className="sec"><h2>끝낸 일</h2>
          <p className="sub">검수 통과 {s.paidWins + s.sideDone}건, 놓친 제안 {lost}건{s.maintenance.length ? `, 매달 유지관리 ${s.maintenance.length}곳 ${won(s.maintenance.reduce((a, m) => a + m.fee, 0))}` : ''}</p>
          {s.maintenance.length > 0 && <p className="tiny">유지관리 고객 한 곳이 이번 달 떠날 확률 {(upkeepChurn(s, d.m, t) * 100).toFixed(1)}%. {d.m.coverage.care < COEF.upkeep.careLine ? `고객 역할 충족률이 ${Math.round(d.m.coverage.care)}%라 평소보다 높습니다. ${COEF.upkeep.careLine}%부터 안정됩니다.` : '고객 역할이 충분히 돌보고 있습니다.'}</p>}
          <ul>{done.slice(0, 6).map(c => <li key={c.id} className={cx('row between')} style={{ borderTop: '2px dotted var(--line)', minHeight: 44 }}><span>{c.client}<br /><span className="tiny num">{c.accepted}개월차 매출 인식{c.stage === 'closed' ? ', 모두 받음' : `, ${won(c.amount - c.received)} 남음`}</span></span><span className="num">{won(c.amount)}</span></li>)}</ul>
        </section>
      )}
    </>
  )
}
