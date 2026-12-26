import { useEffect, useMemo, useRef, useState } from 'react'
import { ROLES, ROLE_NAMES, SCENARIO, available, calendar, contextOf, lastOf, payableOf, stormAt, suggestMoves, type GameState, type PaceId, type Role } from '../../engine'
import { Btn, Icon, Seg, Sheet, Switch, cx } from '../components/common'
import { Coach } from '../components/Coach'
import { CutIn } from '../components/CutIn'
import { CUT_SEC, CUT_WAIT, cutsOf, type Cut } from '../cuts'
import { MonthNote, MonthSum, ifOf, sealNote } from '../components/MonthSum'
import { Payday, paydayOf, type PaydayData } from '../components/Payday'
import { CoverageWhy } from '../components/RoleBoard'
import { recordDaily } from '../daily'
import { blocker, derive, pending, type Derived, type Stay } from '../derive'
import { STOP_NAME, advance, emptyPlan, persist, setPlan, useApp, type Tab } from '../store'
import { num, quitText, warnText, won, wonShort } from '../text'
import { lookOf } from '../pixel/people'
import { Face, Pix } from '../pixel/Scenes'
import { BADGES, goalsOf } from '../badges'
import { buzz, sfx } from '../sfx'
import { Decide, leavesOf } from './tabs/Decide'
import { YearStrip } from './tabs/Special'
import { RivalCard, lockedOf } from './tabs/Storm'
import { Ledger } from './tabs/Ledger'
import { Market } from './tabs/Market'
import { People, PersonSheet } from './tabs/People'

/** 이미 보여 준 달. 다른 화면에 다녀와도 같은 장면을 다시 틀지 않는다. */
const shown = new Set<string>()
/** 답할 서류가 하나일 때 도장 위에 적는 말 */
const ASK: Record<string, string> = { board: '대표 결정', stand: '마지막 승부', duel: '맞대결', relic: '비법 고르기', hr: '인사 시즌', move: '인사이동', 'ev-L0': '동아줄' }
const askNote = (wait: string[]) => (wait.length === 1 ? ASK[wait[0]] ?? '사건 1건' : `서류 ${wait.length}장`)
/** 봉투를 뒤집는 장면이 걸리는 시간(초) */
const payTime = (p: PaydayData | null) => (p ? 2.2 + p.slips.length * 0.46 : 0)
const TABS: { id: Tab; name: string; icon: string }[] = [
  { id: 'people', name: '사람', icon: 'people' }, { id: 'market', name: '시장', icon: 'market' }, { id: 'decide', name: '결정', icon: 'decide' }, { id: 'ledger', name: '장부', icon: 'ledger' },
]

export function Play() {
  const { app, set, go, vault } = useApp()
  const g = app.game!, s = g.state
  const plan = app.plan && app.plan.month === s.turn + 1 ? app.plan : null
  const d = useMemo(() => derive(s, plan, g.pace === 'fast'), [s, plan, g.pace])
  const [hit, setHit] = useState(false)
  const [say, setSay] = useState('')
  const [who, setWho] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  /** 펼친 서류. 달이 바뀌면 다시 결산부터 본다. */
  const [leaf, setLeaf] = useState({ turn: -1, id: '' })
  const busy = useRef(false)
  const fast = g.pace === 'fast'
  /** 새 결산이 찍히는 동안에는 도장이 마르지 않았다. 연달아 눌러 보지도 못한 달이 지나가지 않게 한다. */
  const [wet, setWet] = useState(false)
  useEffect(() => { if (!app.printed) return; setWet(true); const t = setTimeout(() => setWet(false), fast ? 1500 : 700); return () => clearTimeout(t) }, [s.turn]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (s.phase === 'ended') { go('end', { back: [] }); return }
    if (!plan) set(a => ({ ...a, plan: { ...emptyPlan(s), ...(fast && s.turn === 0 ? { autoSign: 'capacity' as const } : {}), ...(s.phase === 'crisis' ? { crisis: [] } : {}), ...lockedOf(vault.read('played', null), g.id, s.turn + 1) } }))
    // 압축 속도에서는 인사이동을 추천대로 골라 두고, 바꾸고 싶으면 바꾸게 한다
    else if (fast && d.brief.move && !plan.move) set(a => (a.plan ? { ...a, plan: { ...a.plan, move: suggestMoves(s, d.brief.move!) } } : a))
  }, [s, plan, fast]) // eslint-disable-line react-hooks/exhaustive-deps

  const [cuts, setCuts] = useState<Cut[]>([]), [pay, setPay] = useState<PaydayData | null>(null)
  /** 방금 결재한 달의 급여일 장면. 석 달 안에 같은 장면을 되풀이하지 않는다. */
  const payNext = useRef<PaydayData | null>(null), payLast = useRef(-9), then = useRef<Cut[]>([])
  useEffect(() => {
    const k = `${g.id}:${s.turn}`
    if (!app.prefs.motion || !s.turn || shown.has(k) || s.phase === 'ended') return
    shown.add(k)
    // 동전이 오가는 결산이 먼저 지나가고 나서 치고 들어온다
    const l = cutsOf(s, app.printed), p = payNext.current?.month === s.turn ? payNext.current : null
    if (p) { then.current = l; setPay(p); return }
    const t = l.length ? setTimeout(() => setCuts(l), app.printed ? CUT_WAIT * 1000 : 250) : 0
    return () => { if (t) clearTimeout(t) }
  }, [s.turn, g.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const wait = pending(d, plan, fast)
  const approve = (months: number) => {
    if (busy.current || wet || !plan) return
    if (wait.length) {
      set(a => ({ ...a, tab: 'decide' }))
      setLeaf({ turn: s.turn, id: wait[0] })
      setTimeout(() => document.querySelector<HTMLElement>(wait[0] === 'hr' || wait[0] === 'move' ? `#${wait[0]} .seg button:not(:disabled)` : wait[0] === 'duel' ? '#duel .btn' : wait[0] === 'board' ? '#board [role=radio], #board button' : `#${wait[0]} [role=radio]`)?.focus({ preventScroll: true }), 60)
      return
    }
    busy.current = true
    const run = () => {
      const { game: next, stop } = advance(g, plan, months), n = next.state
      const saved = persist(vault, next)
      if (n.phase === 'ended' && !next.parent) recordDaily(vault, n)
      const last = n.months[n.months.length - 1], tight = !!d.next.worst && d.next.worst.end < 0 || d.next.end < 0
      const p = app.prefs.motion && n.turn - s.turn === 1 ? paydayOf(n, tight) : null
      payNext.current = p && (p.short || n.turn - payLast.current >= 3) ? p : null
      if (payNext.current) payLast.current = n.turn
      const uniq = (a: string[], b: string[]) => [...new Set([...a, ...b])]
      setSay(`${n.turn}개월차 결산. 잔액 ${won(last.closing)}. ${stop ? `${STOP_NAME[stop]}.` : ''}`)
      const fresh = BADGES.filter(b => !app.codex.badges.includes(b.id) && b.got(n)).map(b => b.id)
      set(a => ({
        ...a, game: next, plan: null, tab: 'decide', printed: n.turn - s.turn, stop, award: fresh.length ? fresh : undefined, awardAt: Math.max(2.3, !a.prefs.motion ? 0 : payTime(payNext.current) + CUT_WAIT + CUT_SEC * cutsOf(n, n.turn - s.turn).length + (n.log.some(l => (l.kind === 'scammed' || l.kind === 'moved') && l.month > s.turn) ? 2.7 : 0.2)),
        notice: !saved && a.durable ? { text: '저장 공간이 없어 이번 달은 저장하지 못했습니다', tone: 'bad' } : a.notice,
        codex: {
          ...a.codex, badges: uniq(a.codex.badges, fresh), synergies: uniq(a.codex.synergies, n.seenSynergies), bottlenecks: uniq(a.codex.bottlenecks, n.seenBottlenecks), relics: uniq(a.codex.relics, n.relics.map(r => r.id)), twists: uniq(a.codex.twists, n.eventHistory.filter(e => /^V\d/.test(e.id)).map(e => e.id)),
          ...(n.outcome ? { endings: uniq(a.codex.endings, [n.outcome.ending]), best: Math.max(a.codex.best, n.outcome.month) } : {}),
        },
        ...(n.phase === 'ended' ? { screen: 'end' as const, back: [] } : n.turn % 12 === 0 ? { screen: 'review' as const, back: ['play' as const] } : {}),
      }))
      setHit(false)
      busy.current = false
    }
    sfx.stamp()
    buzz(25)
    if (app.prefs.motion) { setHit(true); setTimeout(run, 300) } else run()
  }

  if (s.phase === 'ended') return null
  const t = s.turn + 1, cal = calendar(t), draft = plan ?? { month: t, events: {}, offers: {} }
  const leaves = leavesOf(s, d, draft), count = leaves.reduce((a, l) => a + (l.done ? 0 : l.badge ?? 0), 0)
  const danger = s.phase === 'crisis', still = !app.prefs.motion
  // 파도, 기회, 악재, 인사 시즌이 온 달에는 그 서류부터 편다. 돈이 밀렸거나 사람이 떠난 달에는 결산이 먼저다.
  const grave = danger || s.log.some(l => (l.kind === 'quit' || l.kind === 'scouted') && l.month === s.turn)
  const at = leaf.turn === s.turn ? leaf.id : leaves.find(l => l.kind === 'stand' || l.event?.def.rope)?.id || (!grave && leaves.find(l => (l.kind === 'board' && (d.board?.elect || d.board?.cases.length)) || l.event?.def.twist || l.event?.def.wave || l.event?.def.flash || l.kind === 'duel' || l.kind === 'relic' || l.kind === 'hr' || l.kind === 'move')?.id) || 'report'
  // 답해야 하는 서류를 펼치면 카메라가 사람들 쪽으로 내려가고 서류가 그만큼 올라온다
  const asking = app.tab === 'decide' && ['board', 'stand', 'duel', 'relic', 'crisis', 'event', 'hr', 'move', 'offer', 'offers', 'term', 'release'].includes(leaves.find(l => l.id === at)?.kind ?? '')
  const note = sealNote(d.next, fast), now = leaves.find(l => l.id === at), hot = asking && (!!now?.event?.def.flash || !!now?.event?.def.twist || !!now?.event?.def.rope || ['hr', 'move', 'stand', 'duel', 'relic'].includes(now?.kind ?? '')), storm = stormAt(s.config, t)
  const open = (x: Tab) => set(a => ({ ...a, tab: x }))
  return (
    <main className={cx('game play', danger && 'alert', !!storm && 'stormy', app.tab !== 'decide' && 'read', asking && 'ask', hot && 'hot')}>
      <header className="hud">
        <div className="plate when num"><Pix a={storm ? 'storm' : 'cal'} /><span><b>{t}개월차</b><small>{storm ? `폭풍 ${storm.i + 1}/${storm.of}` : `${cal.year}년 ${cal.month}월`}</small></span></div>
        <div className="plate firm"><FlightPath s={s} /></div>
        <button type="button" className="plate cash num" onClick={() => open('ledger')}>
          <RunwayStrip stay={d.stay} />
          <span><span className="sr">가용 현금 </span><b><Roll v={available(s)} still={still} /></b><small>{danger ? `밀린 돈 ${wonShort(payableOf(s))}` : d.stay.short}</small><span className="sr">, 이번 달 말 예상 {won(d.next.end)}, 장부 열기</span></span>
        </button>
        <button type="button" className="plate" onClick={() => setMenu(true)} aria-label="차림표"><Pix a="gear" /></button>
        <FlightPath s={s} thin />
      </header>
      <SideLeft s={s} onPerson={setWho} still={still} />
      {app.tab === 'decide' && <Decide d={d} plan={draft} wait={wait} at={at} onAt={id => setLeaf({ turn: s.turn, id })} onPerson={setWho} />}
      {app.tab === 'people' && <People d={d} plan={draft} />}
      {app.tab === 'market' && <Market d={d} />}
      {app.tab === 'ledger' && <Ledger d={d} />}
      <footer className="deck">
        <nav className="nav" aria-label="회사 화면">
          {TABS.map(x => (
            <button key={x.id} type="button" aria-current={app.tab === x.id ? 'page' : undefined} onClick={() => open(x.id)}>
              <Icon n={x.icon} />{x.name}
              {x.id === 'decide' && count > 0 && <span className="dot" aria-label={`답할 일 ${count}건`}>{count}</span>}
            </button>
          ))}
        </nav>
        <div className="go">
          {wait.length > 0
            ? <button type="button" className="btn red seal ask" onClick={() => approve(1)} aria-label="이번 달 사건에 답하기" data-note={askNote(wait)}><Pix a="ask" />답하기</button>
            : <button type="button" className={cx('btn red seal', wet ? 'wet' : 'ready', note.risk && 'risk', note.two && 'two')} aria-disabled={wet || undefined} onClick={() => approve(fast ? 3 : 1)} aria-label={`${fast ? '결재, 석 달 뒤로' : '결재, 다음 달로'}. ${note.text}`} data-note={note.text} data-short={d.next.end < 0 || undefined}>{!note.risk && !note.two && <Pix a={fast ? 'ff' : 'seal'} />}결재</button>}
          <button type="button" className="btn ff" onClick={() => approve(fast ? 1 : 3)} disabled={wait.length > 0 || (!fast && t > lastOf(s.config) - 1)} aria-disabled={wet || undefined} aria-label={fast ? '한 달만' : '석 달 진행'}><Pix a={fast ? 'cal' : 'ff'} />{fast ? '한 달' : '석 달'}</button>
        </div>
      </footer>
      <SideRight s={s} d={d} />
      {who && <PersonSheet id={who} d={d} onClose={() => setWho(null)} />}
      {app.tab === 'decide' && s.turn === 0 && <Coach id="play" />}
      {menu && <GameMenu onClose={() => setMenu(false)} />}
      <div className="sr" aria-live="polite">{say}</div>
      {pay && <Payday p={pay} onDone={() => { setPay(null); if (then.current.length) setTimeout(() => setCuts(then.current), 200) }} />}
      {cuts.length > 0 && <CutIn list={cuts} onDone={() => setCuts([])} />}
      {hit && <div className="slam" aria-hidden="true"><span className="stamp hit">결재</span></div>}
    </main>
  )
}

/** 게임 중 차림표 */
function GameMenu({ onClose }: { onClose: () => void }) {
  const { app, set, go, vault } = useApp()
  const speed = (pace: PaceId) => { const game = { ...app.game!, pace }; persist(vault, game); set(a => ({ ...a, game })) }
  const pref = (x: Partial<typeof app.prefs>) => set(a => ({ ...a, prefs: { ...a.prefs, ...x } }))
  return (
    <Sheet title="차림표" onClose={onClose}>
      <h3 className="hd2">진행 속도</h3>
      <Seg label="진행 속도" value={app.game!.pace} onPick={speed} list={SCENARIO.paces.map(x => ({ id: x.id as PaceId, name: x.name }))} />
      <p className="sub" style={{ margin: '6px 0 10px' }}>{SCENARIO.paces.find(x => x.id === app.game!.pace)!.desc.replace(/^.*?목표\. /, '')}</p>
      <Switch on={app.prefs.sound} onChange={v => pref({ sound: v })} title="소리" desc="단추, 동전, 도장 소리가 납니다." />
      {app.prefs.sound && <Switch on={app.prefs.music} onChange={v => pref({ music: v })} title="배경음악" desc="장면마다 다른 짧은 가락이 흐릅니다." />}
      {'vibrate' in navigator && <Switch on={app.prefs.buzz} onChange={v => pref({ buzz: v })} title="떨림" desc="악재가 터지거나 승부가 갈릴 때 휴대폰이 짧게 떱니다." />}
      <Switch on={app.prefs.slow} onChange={v => pref({ slow: v })} title="승부를 천천히" desc="맞대결과 마지막 승부가 느려집니다. 점수는 똑같이 셉니다." />
      <Switch on={app.prefs.motion} onChange={v => pref({ motion: v })} title="움직임" desc="끄면 장면이 멈춘 그림으로 나옵니다." />
      <div className="stack sm" style={{ marginTop: 10, gap: 10 }}>
        <Btn wide onClick={() => { onClose(); go('rules') }}><Pix a="book" />1분 규칙</Btn>
        <Btn wide onClick={() => { onClose(); go('codex') }}><Pix a="trophy" />도감</Btn>
        <Btn wide onClick={() => { onClose(); go('sources') }}><Pix a="calc" />계산법과 출처</Btn>
        <Btn wide onClick={() => { onClose(); go('start') }}><Pix a="left" />처음 화면</Btn>
      </div>
      <p className="tiny" style={{ marginTop: 12 }}>결재할 때마다 저장됩니다. 처음 화면에서 이어서 할 수 있습니다.</p>
    </Sheet>
  )
}

/** 남은 달수만큼 불이 켜지는 활주로. 열두 칸이면 1년이다. */
export function RunwayStrip({ stay }: { stay: Pick<Stay, 'months' | 'tone'> }) {
  const n = Math.max(0, Math.min(12, Math.round(stay.months)))
  return (
    <span className={cx('strip', stay.tone !== 'ok' && stay.tone)} aria-hidden="true">
      {Array.from({ length: 12 }, (_, i) => <span key={i}><i className={i < n ? 'on' : ''} style={{ left: 3 + i * 6.6, top: 3 }} /><i className={i < n ? 'on' : ''} style={{ left: 3 + i * 6.6, bottom: 3 }} /></span>)}
    </span>
  )
}

/** 숫자가 굴러가며 바뀐다 */
export function Roll({ v, still }: { v: number; still: boolean }) {
  const [x, setX] = useState(v), from = useRef(v)
  useEffect(() => {
    const a = from.current
    from.current = v
    if (still || a === v) { setX(v); return }
    let k = 0
    const t = setInterval(() => { k++; setX(k >= 16 ? v : Math.round(a + ((v - a) * k) / 16)); if (k >= 16) clearInterval(t) }, 70)
    return () => { clearInterval(t); setX(v) }
  }, [v, still])
  return <>{wonShort(x)}</>
}

export function Calendar({ s, onPick, sel }: { s: GameState; onPick?: (m: number) => void; sel?: number }) {
  const n = lastOf(s.config)
  return (
    <div className="cal" role="img" aria-label={`${n}개월 가운데 ${s.turn}개월을 지났습니다.`}>
      {Array.from({ length: n }, (_, i) => {
        const m = s.months[i], crisis = m && m.payable > 0
        const c = cx(m && (crisis ? 'cris' : m.opNet >= 0 ? 'up' : 'down'), i === s.turn && s.phase !== 'ended' && 'now', s.phase === 'ended' && i === s.turn - 1 && !!s.flags.insolvent && 'dead')
        return <i key={i} className={c} title={m ? `${i + 1}개월차 ${m.opNet >= 0 ? '+' : '−'}${num(Math.abs(m.opNet))}만원` : undefined} onClick={m && onPick ? () => onPick(i + 1) : undefined} style={sel === i + 1 ? { outline: '2px solid var(--ink)', outlineOffset: 1 } : undefined} />
      })}
    </div>
  )
}
export const CalendarKey = () => <p className="tiny row wrap" style={{ gap: '2px 12px', marginTop: 8 }}><span className="row" style={{ gap: 5 }}><i className="key" style={{ background: 'var(--navy)' }} />번 돈이 더 많은 달</span><span className="row" style={{ gap: 5 }}><i className="key" style={{ background: '#E0A03C' }} />쓴 돈이 더 많은 달</span><span className="row" style={{ gap: 5 }}><i className="key" style={{ background: 'var(--stamp)' }} />지급이 밀린 달</span></p>

/** 항로. 지나온 달은 색으로 남고 비행기가 지금 달에 떠 있다. 좁은 화면에서는 위쪽 띠로 줄어든다. */
function FlightPath({ s, thin }: { s: GameState; thin?: boolean }) {
  const n = lastOf(s.config)
  return (
    <div className={cx('path', thin && 'thin')} style={{ '--n': n } as React.CSSProperties} role={thin ? undefined : 'img'} aria-hidden={thin} aria-label={thin ? undefined : `${n}개월 가운데 ${s.turn}개월을 지났습니다.`}>
      {Array.from({ length: n }, (_, i) => { const m = s.months[i]; return <i key={i} className={cx((i < s.turn || i === s.turn) && stormAt(s.config, i + 1) && 'st',m && (m.payable > 0 ? 'cris' : m.opNet >= 0 ? 'up' : 'down'), i === s.turn && 'now', i % 12 === 11 && 'yr')} title={!thin && m ? `${i + 1}개월차 ${m.opNet >= 0 ? '+' : '−'}${num(Math.abs(m.opNet))}만원` : undefined}>{!thin && i % 12 === 11 && <b>{(i + 1) / 12}년</b>}</i> })}
      {!thin && <span className="me" style={{ left: `${((s.turn + 0.5) / n) * 100}%` }}><Pix a="plane" s={2} /></span>}
    </div>
  )
}

/** 넓은 화면 왼쪽: 함께 일하는 사람들의 상태와 다음 목표 */
function SideLeft({ s, onPerson, still }: { s: GameState; onPerson: (id: string) => void; still: boolean }) {
  const have = useApp().app.codex.badges
  return (
    <section className="side" aria-label="우리 팀">
      <div className="paper"><div className="scroll">
        <h2>{s.companyName}</h2>
        <p className="sub">{contextOf(s.context).name}</p>
        <ul className="party">{[s.founder, ...s.staff].map(p => {
          const m = p.away > 0 ? 'sleep' : p.fatigue > 58 ? 'tired' : p.morale < 46 ? 'worry' : p.morale > 70 && p.fatigue < 25 ? 'happy' : 'ok'
          return (
            <li key={p.id}><button type="button" onClick={() => onPerson(p.id)} className={p.warned === s.turn && s.turn > 0 ? 'hot' : undefined}>
              <span className="photo"><Face look={lookOf(p.id)} head expr={m} live={!still} /></span>
              <span><b>{p.founder ? '대표(나)' : p.alias}</b><span className="bars"><span className="sr">의욕 {Math.round(p.morale)}, 피로 {Math.round(p.fatigue)}</span><span aria-hidden="true">의욕</span><span className={cx('gauge', p.morale < 46 && 'low')} aria-hidden="true"><i style={{ width: `${p.morale}%` }} /></span><span aria-hidden="true">피로</span><span className={cx('gauge', p.fatigue > 58 ? 'low' : 'mid')} aria-hidden="true"><i style={{ width: `${p.fatigue}%` }} /></span></span></span>
            </button></li>)
        })}</ul>
        <div className="rule" />
        <YearStrip s={s} />
        <div className="rule" />
        <h3 className="hd2">다음 목표</h3>
        <ul className="goals">{goalsOf(s, 4, have).map(b => <li key={b.id}><span><Pix a={b.art} s={1.5} /></span><span><b>{b.name}</b><br />{b.todo}</span></li>)}</ul>
      </div></div>
    </section>
  )
}
function SideRight({ s, d }: { s: GameState; d: Derived }) {
  const [why, setWhy] = useState<Role | null>(null), [sum, setSum] = useState(false)
  const b = blocker(d), low = d.points.reduce((a, p) => (p.base < a.base ? p : a), d.points[0])
  // 떠날지 모르는 사람이 여럿이면 한 장에 모은다
  const quit = d.brief.warnings.filter(w => w.id === 'quit'), many = quit.length > 1, warn = d.brief.warnings.filter(w => !(many && w.id === 'quit') && !(w.id === 'low' && d.next.points.slice(0, 2).some(p => p.base < 0))).map(warnText)
  if (many) warn.push(quitText(quit))
  return (
    <section className="side r" aria-label="현금과 경고">
      <div className="paper"><div className="scroll">
        <h2 className="row"><Pix a="coin" />{won(s.cash)}</h2>
        <dl className="kv num" style={{ marginTop: 8 }}>
          {s.restricted > 0 && <><dt>그중 용도 제한</dt><dd>{wonShort(s.restricted)}원</dd></>}
          <dt>버틸 달</dt><dd>{d.stay.short.replace(' 버팀', '')}</dd>
          <dt>{d.next.end < 0 ? '이번 달 모자람' : '이번 달 말'}</dt><dd style={d.next.end < 0 ? { color: 'var(--stamp)' } : undefined}>{wonShort(Math.abs(d.next.end))}원</dd>
          {d.next.worst && <><dt>{({ 늦으면: '고객이 늦으면', 깨지면: '계약이 깨지면', 떠나면: '사람이 떠나면' } as Record<string, string>)[ifOf(d.next)] ?? '모두 어긋나면'}</dt><dd style={d.next.worst.end < 0 ? { color: 'var(--stamp)' } : undefined}>{d.next.worst.end < 0 ? `${wonShort(-d.next.worst.end)}원 모자람` : `${wonShort(d.next.worst.end)}원`}</dd></>}
          <dt>{d.points.length < 6 ? '남은 달' : '여섯 달'} 중 최저</dt><dd style={low.base < 0 ? { color: 'var(--stamp)' } : undefined}>{wonShort(low.base)}원</dd>
        </dl>
        <p className="tiny" style={{ marginTop: 6 }}>{d.stay.basis}. <button type="button" className="inlink" onClick={() => setSum(true)}>이번 달 계산</button></p>
        {(d.brief.warnings.length > 0 || d.brief.crisis) && <div className="stack sm" style={{ marginTop: 12 }}>{d.brief.crisis && <p className="note red">밀린 돈 {won(d.brief.crisis.owed)}</p>}{warn.map((t, i) => <p key={i} className="note amber">{t}</p>)}</div>}
        {s.rival && <><div className="rule" /><RivalCard s={s} d={d} tight /></>}
        <div className="rule" />
        <h3>지금 막히는 것</h3>
        <p style={{ marginTop: 4 }}><b>{b.title}</b></p>
        <p className="sub">{b.why}</p>
        <div className="rule" />
        <h3 className="hd2">역할 충족률</h3>
        {ROLES.map(r => { const v = Math.round(d.m.coverage[r]); return <button key={r} type="button" className="rolebar" onClick={() => setWhy(r)}><span>{ROLE_NAMES[r]}</span><span className={cx('gauge', v < 45 ? 'low' : v < 65 && 'mid')} aria-hidden="true"><i style={{ width: `${Math.min(100, v)}%` }} /></span><span className="num">{v}%</span><span className="sr">, 이유 보기</span></button> })}
        <p className="tiny" style={{ marginTop: 4 }}>누르면 이유가 나옵니다.</p>
      </div></div>
      {why && <Sheet title={`${ROLE_NAMES[why]} 충족률 ${Math.round(d.m.coverage[why])}%`} onClose={() => setWhy(null)}><CoverageWhy m={d.m} role={why} sector={s.sector} /></Sheet>}
      {sum && <Sheet title="이번 달 계산" onClose={() => setSum(false)}><MonthSum p={d.next} /><MonthNote p={d.next} /></Sheet>}
    </section>
  )
}
export { setPlan }
