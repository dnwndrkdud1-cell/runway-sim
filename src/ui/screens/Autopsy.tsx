import { GrowthComparison } from '../components/GrowthComparison'
import { useMemo, useState } from 'react'
import { causalChain, knownThen, lastOf, type Impact } from '../../engine'
import { Btn, Dock, IndexTabs, Meter, Shell, Talk } from '../components/common'
import { CashChart, C1, type Line } from '../components/CashChart'
import { lookOf } from '../pixel/people'
import { CaseScene, Face, Pix, Typed } from '../pixel/Scenes'
import { useApp } from '../store'
import { COPY, chainText, josa, num, particle, reviewText, tpl, whyText, wonShort } from '../text'
import { useAutopsy } from '../useAutopsy'
import { Progress, endingOf, impactLine, whenOf } from './End'
import { saveFile } from '../download'
import { Passbook } from '../components/Passbook'
import { eventMarks, ledgerCsv } from './tabs/Ledger'
import { worksheetCsv } from '../worksheet'

type Page = 'chain' | 'fork' | 'luck' | 'score'
export function Autopsy() {
  const { app, set, go, goBack } = useApp()
  const g = app.game!, s = g.state, o = s.outcome!, still = !app.prefs.motion
  const [p, setP] = useState<Page>('chain')
  const { pct, out } = useAutopsy(g)
  const file = async (name: string, text: string) => { const r = await saveFile(`RUNWAY_${name}_${s.config.seed}_${o.month}개월.csv`, text); set(a => ({ ...a, notice: { text: r === 'saved' ? `${josa(name, '을/를')} 저장했습니다` : '이 화면에서는 파일을 저장할 수 없습니다', tone: r === 'saved' ? 'info' : 'bad' } })) }
  const chain = useMemo(() => causalChain(s), [s]), bad = (k: string) => ['crisis', 'insolvent', 'low', 'quit', 'rework', 'scammed'].includes(k)
  const nodes = useMemo(() => chain.slice(-9).map(c => ({ m: c.month, bad: bad(c.kind) })), [chain])
  const lines: Line[] = [{ key: 'a', name: '통장 잔액', color: C1, pts: [{ m: 0, v: s.config.capital }, ...s.months.map(m => ({ m: m.month, v: m.closing }))] }]
  const e = endingOf(s), first = s.months.find(m => m.payable > 0)
  const len = lastOf(s.config), last = s.milestones.find(m => m.month === len)
  const open = (i: Impact) => go('lab', { labPoint: i.point.id })
  const top = out?.worst[0] ?? out?.best[0]
  const say = {
    chain: `${o.month}개월, ${e.title}. ${first ? `${first.month}개월차부터 돈이 밀렸다. 실을 따라가 보자.` : '무엇이 무엇으로 이어졌는지 실을 따라가 보자.'}`,
    fork: !out ? '결정을 하나씩 바꿔 다시 달려 보는 중이다.' : !out.worst.length ? '어느 하나를 바꿔도 크게 나아지지 않았다.' : `눈여겨볼 갈림길은 ‘${top!.point.title}’${particle(top!.point.title, '이/가') === '이' ? '이었다' : '였다'}.`,
    luck: !out?.luck ? '같은 결정을 다른 시장에 넣어 보는 중이다.' : out.luck.percentile >= 70 ? '이번 시장은 운이 좋은 편이었다.' : out.luck.percentile <= 30 ? '이번 시장은 운이 나쁜 편이었다.' : '운은 보통이었다. 나머지는 우리가 한 일이다.',
    score: `${num(o.score)}점. 사람이 아니라 회사 운영에 매긴 점수다.`,
  }[p]
  return (
    <Shell title="회사의 부검 보고서" onBack={goBack} scrollKey={p}
      view={<><CaseScene nodes={nodes} still={still} /><p className="count" aria-hidden="true">{s.companyName}</p></>}
      talk={<Talk name="대표(나)" face={<Face look={lookOf('founder')} head s={2.4} expr={p === 'luck' ? 'worry' : 'focus'} live={!still} />}><p><Typed key={p} text={say} still={still} /></p></Talk>}
      tabs={<IndexTabs label="부검" panel="sheet" at={p} onPick={v => setP(v as Page)} list={[{ id: 'chain', name: '경과', icon: 'cal' }, { id: 'fork', name: '갈림길', icon: 'flag' }, { id: 'luck', name: '운', icon: 'star' }, { id: 'score', name: '점수', icon: 'trophy' }]} />}
      dock={<Dock><Btn onClick={() => go('share')}>공유</Btn><Btn main onClick={() => go('lab', { labPoint: undefined })}>시간 되감기</Btn></Dock>}>
      {p === 'chain' && (
        <section className="sec">
          <h2 className="hd2">무슨 일이 이어졌나</h2>
          <ol className="chain">{chain.map((c, i) => <li key={i} className={bad(c.kind) ? 'bad' : ''}><b className="num">{c.month}개월차</b><span>{chainText(c.kind, c.p)}</span></li>)}</ol>
          <div style={{ marginTop: 14 }}><CashChart label="월말 통장 잔액" lines={lines} marks={eventMarks(s)} /></div>
          <h2 className="hd2" style={{ margin: '18px 0 8px' }}>마지막 달 통장</h2>
          <Passbook rows={s.ledger.filter(r => r.month === s.turn)} sum={s.months[s.turn - 1]} title="마지막 달 통장" />
          <div style={{ marginTop: 10 }}><Btn small onClick={() => file('장부', ledgerCsv(s))}>처음부터 끝까지 장부 CSV</Btn></div>
        </section>
      )}
      {p === 'fork' && (
        <>
          <section className="sec">
            <h2>결과를 가른 결정</h2>
            <p className="sub">결정을 하나씩만 바꿔 같은 시장에서 다시 계산했습니다. 순위가 아니며, 사람을 바꾸는 경우는 맨 뒤에 적습니다.</p>
            {!out && <Progress pct={pct} />}
            {out && out.worst.length === 0 && <p style={{ marginTop: 10 }}>어느 하나를 바꿔도 크게 나아지지 않았습니다. 한 번의 실수보다 처음의 구조와 시장이 함께 만든 결과입니다.</p>}
            {out && <ul>{out.worst.map(i => <Cause key={i.point.id} i={i} onOpen={() => open(i)} />)}</ul>}
          </section>
          {out && out.best.length > 0 && <section className="sec"><h2>회사를 지킨 결정</h2><ul>{out.best.map(i => <Cause key={i.point.id} i={i} good onOpen={() => open(i)} />)}</ul></section>}
        </>
      )}
      {p === 'luck' && <section className="sec"><h2 className="hd2">운이었을까, 실력이었을까</h2>{!out?.luck ? <Progress pct={pct} /> : <Luck luck={out.luck} len={len} month={o.month} alive={o.ending !== 'insolvent'} />}</section>}
      {p === 'score' && (
        <>
          <section className="sec">
            <h2 className="price"><Pix a="trophy" />점수 {num(o.score)}</h2>
            <p className="sub" style={{ margin: '6px 0 8px' }}>회사 운영을 여섯 항목으로 나눈 값입니다. 사람에 대한 평가가 아닙니다.</p>
            <div className="parts">{o.parts.map(q => <Meter key={q.id} name={q.label} value={(100 * q.value) / q.max} text={`${q.value}/${q.max}`} />)}</div>
          </section>
          <div className="sec"><GrowthComparison state={s} /></div>
          {last && <section className="sec"><h2 className="hd2">{len}개월의 질문</h2><ul className="stack sm" style={{ gap: 12 }}>{last.answers.map(q => <li key={q.key} className="row" style={{ alignItems: 'flex-start' }}><Pix a={q.ok ? 'star' : 'star0'} /><span><b>{tpl((COPY.review as Record<string, string>)[`q.${q.key}`], q.p)}</b><br /><span className="sub">{reviewText(q.key, q.ok, q.p)}</span></span></li>)}</ul></section>}
          <section className="sec"><h2>여럿이 함께 돌아보기</h2><p className="sub">같은 도전 코드로 시작한 사람들과 비교할 때 쓰는 표입니다. 고른 이유와 다음 실험은 빈칸으로 둡니다. 이름은 들어가지 않습니다.</p><div style={{ marginTop: 10 }}><Btn small onClick={() => file('워크시트', worksheetCsv(g, out))} disabled={!out}>워크시트 CSV 저장</Btn></div></section>
        </>
      )}
    </Shell>
  )
}
function Cause({ i, good, onOpen }: { i: Impact; good?: boolean; onOpen: () => void }) {
  const { app } = useApp()
  const g = app.game!, s = g.state, m = i.point.month
  const k = useMemo(() => (m > 0 && !good && i.point.kind !== 'habit' ? knownThen(g.run, m) : null), [g.run, m, good, i.point.kind])
  const people = i.point.kind === 'hire' || i.point.kind === 'swap'
  return (
    <li className="sec">
      <p><span className="tag num">{whenOf(i.point)}</span></p>
      <h3 style={{ marginTop: 4 }}>{i.point.title}</h3>
      <dl className="kv" style={{ gridTemplateColumns: '4.4em 1fr', margin: '8px 0' }}><dt>내 선택</dt><dd style={{ textAlign: 'left' }}>{i.point.chosen}</dd><dt>다른 길</dt><dd style={{ textAlign: 'left' }}>{i.point.alt}</dd><dt>그랬다면</dt><dd style={{ textAlign: 'left', textShadow: 'var(--thick) 0 currentColor' }}>{impactLine(i, s)}</dd></dl>
      {k && <p className="tiny num">그달 화면에 보이던 것: 가용 현금 {wonShort(k.cash)}, 한 달 고정비 {wonShort(k.fixed)}, 여섯 달 안 최저 예상 {wonShort(k.low)}({k.lowMonth}개월차).</p>}
      <p className="sub">{i.why.until < s.turn || i.month !== s.turn ? `${i.why.until}개월차까지 견주면 ` : ''}{whyText(i.why)}</p>
      {people && <p className="tiny">한 사람의 능력을 견준 것이 아니라, 어느 자리에 급여를 썼는지의 차이입니다.</p>}
      <button type="button" className="link" onClick={onOpen}>두 갈래를 나란히 보기</button>
    </li>
  )
}
function Luck({ luck, month, alive, len }: { len: number; luck: { runs: { month: number; survived: boolean }[]; percentile: number; survive: number; median: number }; month: number; alive: boolean }) {
  const n = luck.runs.length, p = luck.percentile
  const say = p >= 70 ? '이번 시장은 운이 좋은 편이었습니다.' : p <= 30 ? '이번 시장은 운이 나쁜 편이었습니다.' : '이번 시장은 보통이었습니다.'
  const X = (m: number) => 12 + ((m - 1) / (len - 1)) * 316
  // 점이 서로 가리지 않게 빈자리를 찾아 쌓는다
  const dots: { x: number; y: number; ok: boolean }[] = []
  for (const r of luck.runs.slice().sort((a, b) => a.month - b.month)) for (let k = 0; k < 80; k++) {
    const x = X(Math.min(len, r.month)) + (r.month > len / 2 ? -1 : 1) * Math.floor(k / 6) * 10, y = 68 - (k % 6) * 10
    if (dots.some(d => Math.abs(d.x - x) < 9.5 && Math.abs(d.y - y) < 9.5)) continue
    dots.push({ x, y, ok: r.survived })
    break
  }
  return (
    <>
      <p>같은 사람, 같은 결정을 다른 시장 {n}곳에 넣어 보았습니다. <b>{luck.survive}곳</b>에서 {len}개월을 넘기거나 스스로 마무리했고, 가운데 값은 <b className="num">{luck.median}개월</b>입니다. {say}</p>
      <svg viewBox="0 0 340 108" role="img" aria-label={`다른 시장 ${n}곳의 결과. 가운데 값 ${luck.median}개월, 이번 판 ${month}개월.`} style={{ width: '100%', maxWidth: 480, marginTop: 10, display: 'block' }}>
        <line x1="12" x2="328" y1="74" y2="74" stroke="#B9B4A6" strokeWidth="1.500" />
        {(len > 12 ? [12, 24, 36, 48, 60] : [3, 6, 9, 12]).map(m => <g key={m}><line x1={X(m)} x2={X(m)} y1="74" y2="79" stroke="#B9B4A6" /><text x={X(m)} y="104" fontSize="11.500" fill="#666B7A" textAnchor={m === len ? 'end' : 'middle'}>{m}개월</text></g>)}
        {dots.map((d, i) => <circle key={i} cx={d.x} cy={d.y} r="4" fill={d.ok ? '#3C4CA8' : '#fff'} stroke={d.ok ? '#3C4CA8' : '#B4232A'} strokeWidth="2" />)}
        <path d={`M${X(month)} 76l-6 10h12z`} fill="#16181F" />
      </svg>
      <p className="tiny">찬 점은 살아남은 시장, 빈 점은 급여를 못 준 시장, 세모는 이번 판({month}개월{alive ? '' : ', 지급불능'})입니다. 다른 시장에서도 같은 결정을 그대로 썼고, 끝난 뒤의 달은 기본 선택으로 이어 갔습니다.</p>
    </>
  )
}
