import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { STORM, type GameId } from '../../engine'
import { BULBS, CAT_LOSS, EASY, FIND_MS, FIRES, LEAST, SWEEP, aimsOf, beatPoint, findPoint, firePoint, scored, slipsOf, sparksOf } from '../contest'
import type { ArtId } from '../pixel/art'
import { CAT } from '../pixel/office'
import { person, type Look } from '../pixel/people'
import { K, Px } from '../pixel/px'
import { Face, Pix, Rows } from '../pixel/Scenes'
import { Stage, type Frame } from '../pixel/Stage'
import { music, tuneNow } from '../music'
import { buzz, sfx } from '../sfx'
import { useApp } from '../store'
import { wonShort } from '../text'
import { Btn, Switch, cx } from './common'

/** 한 판 승부 세 가지. 점수는 0~100이고 결재 내용에 적혀 엔진으로 들어간다. */
export const GAME: Record<GameId, { name: string; art: ArtId; how: string[]; keys: string }> = {
  beat: { name: '박수 맞추기', art: 'horn', how: ['불빛이 전구 위를 오갑니다.', '금빛 전구에 불이 닿는 순간 누르세요. 네 번 겨루고 갈수록 빨라집니다.'], keys: '화면 아무 곳, 스페이스, 엔터' },
  fire: { name: '불 끄기', art: 'flame', how: ['서버에 불이 붙습니다. 번지기 전에 눌러 끄세요.', '고양이는 누르지 마세요. 점수가 깎입니다.'], keys: '서버를 누르거나 숫자 1~9' },
  find: { name: '서류 찾기', art: 'glass', how: ['똑같아 보이는 서류 여섯 장 가운데 한 장만 숫자가 다릅니다.', '빨리 찾을수록 점수가 높습니다. 세 번 겨룹니다.'], keys: '서류를 누르거나 숫자 1~6' },
}
interface PlayProps { seed: string; slow: boolean; still: boolean; me: Look; foe?: Look; onEnd: (score: number) => void }
/** 승부의 시계. 전화가 오거나 다른 앱을 보는 동안에는 멈춘다. */
let lost = 0, away = 0
const clock = () => (away || performance.now()) - lost
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) away = away || performance.now(); else if (away) { lost += performance.now() - away; away = 0 } })

/* ───────── 박수 맞추기 ───────── */
const SAY = (p: number) => (p >= 24 ? '딱!' : p >= 17 ? '좋아!' : p >= 8 ? '아깝다' : '헛손질')
function Beat({ seed, slow, still, me, foe, onEnd }: PlayProps) {
  const aim = useMemo(() => aimsOf(seed), [seed])
  const r = useRef({ n: 0, t0: clock(), stop: -1, at: 0, clap: 0, sum: 0, over: false }), [, bump] = useState(0), [say, setSay] = useState<{ t: string; p: number; k: number } | null>(null)
  const end = useRef(onEnd)
  end.current = onEnd
  const lap = (n: number) => SWEEP[n] * (slow ? 1.75 : 1)
  const where = (now: number) => { const o = r.current, q = ((now - o.t0) / lap(o.n)) % 2; return (q < 1 ? q : 2 - q) * (BULBS - 1) }
  const strike = (auto = false) => {
    const o = r.current
    if (o.stop >= 0 || o.over) return
    const x = where(clock()), p = auto ? 0 : beatPoint(Math.abs(x - aim[o.n]), o.n)
    o.stop = x; o.sum += p; o.at = clock()
    if (p >= 17) { o.clap = clock(); sfx.hit(); sfx.clap(); buzz(p >= 24 ? [20, 30, 40] : 20) } else { sfx.miss(); buzz(60) }
    setSay({ t: auto ? '놓쳤다' : SAY(p), p, k: o.n })
    setTimeout(() => {
      if (o.over) return
      if (o.n >= 3) { o.over = true; end.current(Math.min(100, o.sum)); return }
      o.n++; o.stop = -1; o.t0 = clock(); setSay(null); bump(v => v + 1); sfx.drum()
    }, 760)
  }
  const go = useRef(strike)
  go.current = strike
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); go.current() } }
    addEventListener('keydown', key)
    // 다섯 번 오가도록 누르지 않으면 그 차례는 지나간다
    const t = setInterval(() => { const o = r.current; if (o.stop < 0 && !o.over && clock() - o.t0 > lap(o.n) * 10) go.current(true) }, 200)
    return () => { removeEventListener('keydown', key); clearInterval(t); r.current.over = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const draw = (g: Px, f: Frame) => {
    const o = r.current, { W, H, t } = f, F = H - 24, now = clock(), joy = now - o.clap < 700
    g.r(0, 0, W, H, '#1A1238'); for (let x = 0; x < W; x += 9) { g.r(x, 0, 5, F - 4, '#8E1B24'); g.r(x + 5, 0, 4, F - 4, '#6E141C') }
    g.r(0, F - 4, W, H - F + 4, '#3A2440'); g.r(0, F - 5, W, 1, K); g.r(0, F - 4, W, 8, '#A8623E'); g.r(0, F - 4, W, 1, '#C98255')
    // 조명 둘
    for (const [cx2, on] of [[W * 0.3, true], [W * 0.72, !joy]] as [number, boolean][]) if (on) { g.c.globalAlpha = 0.16; g.c.fillStyle = '#FFF1C4'; g.c.beginPath(); g.c.moveTo(cx2 - 5, 0); g.c.lineTo(cx2 + 5, 0); g.c.lineTo(cx2 + 25, F); g.c.lineTo(cx2 - 25, F); g.c.fill(); g.c.globalAlpha = 1 }
    g.img(person(me, joy ? 'cheer' : 'call', joy ? 'happy' : Math.floor(t * 6) % 3 ? 'talk' : 'talk2'), W * 0.3 - 13, F - 35 + (joy ? -Math.abs(Math.round(Math.sin(now / 70) * 4)) : 0))
    if (foe) g.img(person(foe, 'stand', joy ? 'shock' : 'ok'), W * 0.72 - 13, F - 35)
    // 전구 줄
    const gap = Math.floor((W - 12) / BULBS), x0 = Math.round((W - gap * (BULBS - 1)) / 2), at = o.stop >= 0 ? o.stop : where(now), a = aim[o.n], w = EASY[o.n]
    g.box(x0 - 5, 8, gap * (BULBS - 1) + 11, 20, '#1B1E33', '#FFD25E')
    for (let i = 0; i < BULBS; i++) {
      const hit = Math.abs(i - at) < 0.75, gold = Math.abs(i - a) <= w, x = x0 + i * gap - 1, near = Math.abs(i - at) < 1.8
      g.r(x, 14, gap > 5 ? 4 : 3, 8, hit ? '#FFFFFF' : gold ? (Math.floor(t * 6) % 2 ? '#FFD25E' : '#F2A93B') : near ? '#8FA6FF' : '#39457F')
      if (gold) { g.r(x, 10, 3, 2, '#FFD25E'); g.r(x, 24, 3, 2, '#FFD25E') }
      if (hit) { g.c.globalAlpha = 0.5; g.r(x - 2, 9, 7, 18, '#fff'); g.c.globalAlpha = 1 }
    }
    // 객석: 맞으면 손이 올라온다
    for (let i = 0, n = Math.ceil(W / 11); i < n; i++) { const up = joy && (i * 7 + Math.floor(now / 90)) % 3, x = i * 11 + ((i % 2) * 3), y = H - 11 + (i % 2) * 3 - (up ? 3 : 0); g.soft(x, y, 9, 12, ['#4B5374', '#565E7D', '#3F466B'][i % 3]); if (up) { g.r(x - 1, y - 5, 3, 5, '#FFF1CF'); g.r(x + 7, y - 5, 3, 5, '#FFF1CF') } }
  }
  return (
    <div className="gbeat" onPointerDown={e => { if (!(e.target as Element).closest('button')) strike() }}>
      <Stage fps={60} still={false} label={`박수 맞추기 ${r.current.n + 1}번째. 불빛이 금빛 전구에 닿을 때 누릅니다.`} draw={draw} unit={(w, h) => Math.max(2, Math.min(5, Math.floor(Math.min(w / 178, h / 92))))} />
      <p className="gsay" aria-live="assertive">{say && <span key={say.k} className={say.p >= 17 ? 'good' : 'bad'}>{say.t}<small className="num">+{say.p}</small></span>}</p>
      <div className="gbar"><Dots n={4} at={r.current.n} /><button type="button" className="btn main ghit" onPointerDown={e => { e.preventDefault(); strike() }} onClick={e => { if (e.detail === 0) strike() }}><Pix a="horn" />지금!</button><span className="num gsum">{r.current.sum}점</span></div>
      {still && <p className="sr">움직임을 줄인 상태에서도 이 장면은 움직입니다. 원하지 않으면 맡기기를 고르세요.</p>}
    </div>
  )
}
const Dots = ({ n, at }: { n: number; at: number }) => <span className="gdots" role="img" aria-label={`${n}번 가운데 ${Math.min(n, at + 1)}번째`}>{Array.from({ length: n }, (_, i) => <i key={i} className={i < at ? 'done' : i === at ? 'now' : ''} />)}</span>

/* ───────── 불 끄기 ───────── */
function Fire({ seed, slow, onEnd }: PlayProps) {
  const list = useMemo(() => sparksOf(seed), [seed]), k = slow ? 1.7 : 1, total = (Math.max(...list.map(s => s.at + s.life)) + 250) * k
  const [now, setNow] = useState(0), t0 = useRef(clock()), hit = useRef(new Map<number, number>()), done = useRef(false), end = useRef(onEnd)
  end.current = onEnd
  const live = (t: number) => list.map((s, i) => ({ ...s, i })).filter(s => t >= s.at * k && t < (s.at + s.life) * k && !hit.current.has(s.i))
  const outs = [...hit.current.keys()].filter(i => !list[i].cat).length, cats = [...hit.current.keys()].filter(i => list[i].cat).length
  const press = (slot: number) => {
    if (done.current) return
    const t = clock() - t0.current, s = live(t).find(x => x.slot === slot)
    if (!s) { sfx.tap(); return }
    hit.current.set(s.i, t)
    if (s.cat) { sfx.meow(); buzz(80) } else { sfx.douse(); buzz(15) }
    setNow(t)
  }
  const tap = useRef(press)
  tap.current = press
  useEffect(() => {
    const t = setInterval(() => {
      const v = clock() - t0.current
      setNow(v)
      if (v >= total && !done.current) { done.current = true; clearInterval(t); const h = [...hit.current.keys()]; end.current(firePoint(h.filter(i => !list[i].cat).length, h.filter(i => list[i].cat).length)) }
    }, 60)
    const key = (e: KeyboardEvent) => { const n = Number(e.key); if (n >= 1 && n <= 9) { e.preventDefault(); tap.current(n - 1) } }
    addEventListener('keydown', key)
    return () => { clearInterval(t); removeEventListener('keydown', key); done.current = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const on = live(now), left = Math.max(0, total - now)
  return (
    <div className="gfire">
      <div className="gtime" aria-hidden="true"><i style={{ width: `${(left / total) * 100}%` }} /></div>
      <div className="racks">
        {Array.from({ length: 9 }, (_, slot) => {
          const s = on.find(x => x.slot === slot), burst = [...hit.current].find(([i, t]) => list[i].slot === slot && now - t < 380), age = s ? (now - s.at * k) / (s.life * k) : 0
          return (
            <button key={slot} type="button" className={cx('rack', s && (s.cat ? 'cat' : 'on'), s && !s.cat && age > 0.6 && 'hot')} onPointerDown={e => { e.preventDefault(); press(slot) }} onClick={e => { if (e.detail === 0) press(slot) }} aria-label={`${slot + 1}번 서버${s ? (s.cat ? ', 고양이가 앉아 있다' : ', 불이 붙었다') : ''}`}>
              <span className="led" aria-hidden="true"><i /><i /><i /></span><small aria-hidden="true">{slot + 1}</small>
              {s ? <span className="flm" style={{ '--g': 0.8 + age * 0.7 } as React.CSSProperties}>{s.cat ? <Rows rows={CAT.sit} s={5} /> : <Pix a="flame" s={5} />}</span> : burst ? <span className={cx('puff', list[burst[0]].cat && 'no')}>{list[burst[0]].cat ? `−${CAT_LOSS}` : '치익'}</span> : null}
            </button>
          )
        })}
      </div>
      <p className="gbar" aria-live="off"><span className="num">끈 불 {outs}/{FIRES}</span>{cats > 0 && <span className="num" style={{ color: '#FF9C93' }}>고양이 {cats}번</span>}<span className="num gsum">{firePoint(outs, cats)}점</span></p>
    </div>
  )
}

/* ───────── 서류 찾기 ───────── */
function Find({ seed, slow, onEnd }: PlayProps) {
  const [n, setN] = useState(0), [now, setNow] = useState(0), [miss, setMiss] = useState<number[]>([]), [shown, setShown] = useState<{ p: number } | null>(null), t0 = useRef(clock()), sum = useRef(0), lock = useRef(false), end = useRef(onEnd)
  end.current = onEnd
  const { list, bad } = useMemo(() => slipsOf(seed, n), [seed, n]), limit = FIND_MS * (slow ? 1.8 : 1)
  const close = (p: number) => {
    lock.current = true
    sum.current += p
    setShown({ p })
    setTimeout(() => { if (n >= 2) { end.current(Math.min(100, sum.current)); return } setN(n + 1); setMiss([]); setShown(null); setNow(0); t0.current = clock(); lock.current = false; sfx.page() }, 950)
  }
  const press = (i: number) => {
    if (lock.current || miss.includes(i)) return
    if (i === bad) { const p = findPoint(n, (clock() - t0.current) / limit, miss.length); sfx.hit(); buzz([20, 30, 40]); close(p) } else { sfx.miss(); buzz(70); setMiss(m => [...m, i]) }
  }
  const tap = useRef({ press, close })
  tap.current = { press, close }
  useEffect(() => {
    const t = setInterval(() => { if (lock.current) return; const v = clock() - t0.current; setNow(v); if (v >= limit) { sfx.miss(); tap.current.close(0) } }, 80)
    const key = (e: KeyboardEvent) => { const k = Number(e.key); if (k >= 1 && k <= 6) { e.preventDefault(); tap.current.press(k - 1) } }
    addEventListener('keydown', key)
    return () => { clearInterval(t); removeEventListener('keydown', key); lock.current = true }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="gfind">
      <div className="gtime" aria-hidden="true"><i style={{ width: `${Math.max(0, 1 - now / limit) * 100}%` }} /></div>
      <div className="slips" key={n}>
        {list.map((s, i) => (
          <button key={i} type="button" className={cx('gslip', miss.includes(i) && 'wrong', shown && i === bad && 'right')} style={{ '--i': i } as React.CSSProperties} onClick={() => press(i)} aria-label={`${s.no} 서류. ${s.rows.map(x => x.join(' ')).join(', ')}`}>
            <b aria-hidden="true">{s.no}</b><span className="num" aria-hidden="true">{s.rows.map(x => <span key={x[0]}><i>{x[0]}</i>{x[1]}</span>)}</span>
          </button>
        ))}
      </div>
      <p className="gsay" aria-live="assertive">{shown && <span className={shown.p ? 'good' : 'bad'}>{shown.p ? '찾았다!' : '시간 끝'}<small className="num">+{shown.p}</small></span>}</p>
      <div className="gbar"><Dots n={3} at={n} /><span className="num gsum">{sum.current}점</span></div>
    </div>
  )
}

/* ───────── 승부의 틀 ───────── */
/** 숫자가 올라간다 */
function Count({ to, ms, still, onDone, say = String }: { to: number; ms: number; still: boolean; onDone?: () => void; say?: (v: number) => string }) {
  const [v, setV] = useState(still ? to : 0), done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (still) { done.current?.(); return }
    let k = 0
    const n = Math.max(6, Math.round(ms / 45)), t = setInterval(() => { k++; setV(Math.round((to * k) / n)); if (k % 2) sfx.type(); if (k >= n) { clearInterval(t); setV(to); done.current?.() } }, 45)
    return () => clearInterval(t)
  }, [to]) // eslint-disable-line react-hooks/exhaustive-deps
  return <>{say(v)}</>
}
export interface ArenaProps {
  game: GameId; title: string; seed: string; bonus: number; me: Look; myName: string
  /** 맞대결: 상대와 그 점수 */ foe?: { name: string; look: Look; score: number }
  /** 마지막 승부: 필요한 돈, 살아나는 점수, 점수로 구하는 돈 */ stand?: { need: number; line: number; play: (score: number) => { won: boolean; money: number } }
  /** 시작을 누른 순간. 도중에 나가도 없던 일이 되지 않게 그 자리에서 적어 둔다. */ onStart: () => void
  onDone: (score: number) => void; onAuto: () => void; onClose: () => void
}
export function Arena({ game, title, seed, bonus, me, myName, foe, stand, onStart, onDone, onAuto, onClose }: ArenaProps) {
  const { app, set } = useApp(), G = GAME[game], slow = app.prefs.slow, still = !app.prefs.motion
  const [step, setStep] = useState<'intro' | 'ready' | 'play' | 'end'>('intro'), [score, setScore] = useState(0), [hand, setHand] = useState(0), [show, setShow] = useState(0), [count, setCount] = useState(3), box = useRef<HTMLDivElement>(null)
  const Play = game === 'beat' ? Beat : game === 'fire' ? Fire : Find
  useEffect(() => { const was = tuneNow(); if (was) music('duel'); return () => music(was) }, [])
  useLayoutEffect(() => {
    const prev = document.activeElement as HTMLElement | null, over = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = over; prev?.focus?.() }
  }, [])
  useEffect(() => { box.current?.querySelector<HTMLElement>(step === 'play' && game !== 'beat' ? '.garea button' : '.btn.main')?.focus({ preventScroll: true }) }, [step, show, game])
  useEffect(() => {
    if (step !== 'ready') return
    setCount(3)
    sfx.drum()
    let n = 3
    const t = setInterval(() => { n--; if (n <= 0) { clearInterval(t); setStep('play') } else { setCount(n); sfx.drum() } }, still ? 350 : 520)
    return () => clearInterval(t)
  }, [step, still])
  const finish = (h: number) => { const v = scored(h); setHand(h); setScore(v); setStep('end'); setShow(0); onDone(v) }
  const total = score + bonus, won = foe ? total >= foe.score : stand ? stand.play(score).won : true
  // 결과: 우리 점수, 상대 점수, 도장 순서로 드러난다
  useEffect(() => { if (step !== 'end' || show !== 2) return; if (won) { sfx.fanfare(); buzz([40, 40, 40, 40, 120]) } else { sfx.over(); buzz([200, 60, 200]) } }, [show, step]) // eslint-disable-line react-hooks/exhaustive-deps
  const key = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && step === 'intro') { e.stopPropagation(); onClose() }
    if (e.key !== 'Tab' || !box.current) return
    const f = [...box.current.querySelectorAll<HTMLElement>('button:not(:disabled)')]
    if (!f.length) return
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus() } else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus() }
  }
  const side = (k: 'l' | 'r', look: Look, name: string) => <div className={cx('fighter', k)}><span className="photo"><Face look={look} head s={3} expr={step === 'end' && show === 2 ? ((k === 'l') === won ? 'happy' : 'sad') : k === 'l' ? 'focus' : 'ok'} live={!still} /></span><b>{name}</b></div>
  return createPortal(
    <div className={cx('arena', `a-${game}`, step === 'end' && show === 2 && (won ? 'win' : 'lose'))} role="dialog" aria-modal="true" aria-label={title} ref={box} onKeyDown={key}>
      <header className="arhead">{side('l', me, myName)}{foe ? <><b className="vs" aria-hidden="true">VS</b>{side('r', foe.look, foe.name)}</> : <div className="fighter r need"><small>살아나는 점수</small><b className="num">{stand!.line}점</b><small className="num">{wonShort(stand!.need)}원</small></div>}</header>
      <div className="garea">
        {step === 'intro' && (
          <div className="gintro">
            <div><span className="ico" aria-hidden="true"><Pix a={G.art} s={6} /></span>
            <h2>{title}</h2><p className="kind">{G.name}{stand && `, 손으로 ${Math.max(0, stand.line - bonus)}점이면 살아납니다`}</p>
            <ol>{G.how.map(x => <li key={x}>{x}</li>)}</ol>
            <p className="tiny">{G.keys}</p></div>
            <div><div className="paperbox"><Switch on={slow} onChange={v => set(a => ({ ...a, prefs: { ...a.prefs, slow: v } }))} title="천천히" desc="모든 것이 느려집니다. 점수는 똑같이 셉니다." /></div>
            <Btn main wide onClick={() => { sfx.pick(); onStart(); setStep('ready') }}>시작</Btn>
            <p className="tiny">끝까지 하면 아무리 못해도 {LEAST}점입니다. 도중에 나가면 {LEAST}점으로 칩니다.</p>
            <div className="row"><Btn wide onClick={onAuto}>맡기기 ({stand ? `합쳐 ${Math.min(100, STORM.stand.auto + bonus)}점, ${stand.play(STORM.stand.auto).won ? '살아남' : '모자람'}` : `합쳐 ${STORM.duel.auto + bonus}점`})</Btn><Btn wide onClick={onClose}>조금 뒤에</Btn></div></div>
          </div>
        )}
        {step === 'ready' && <p className="gready num" key={count} aria-live="assertive">{count}</p>}
        {step === 'play' && <Play seed={seed} slow={slow} still={still} me={me} foe={foe?.look} onEnd={finish} />}
        {step === 'end' && (
          <div className="gend">
            <div className="sumline"><span>내 점수{score > hand && <small> 손으로 {hand}점, 끝까지 해서 {LEAST}점</small>}</span><b className="num"><Count to={score} ms={700} still={still} onDone={() => setTimeout(() => setShow(s => Math.max(s, 1)), still ? 0 : 260)} /></b></div>
            <div className="sumline"><span>회사의 실력</span><b className="num">+{bonus}</b></div>
            <div className="sumline tot"><span>{stand ? '승부 점수' : '우리'}</span><b className="num">{show >= 1 ? (stand ? Math.min(100, total) : total) : '…'}</b></div>
            {foe && show >= 1 && <div className="sumline foe"><span>{foe.name}</span><b className="num"><Count to={foe.score} ms={1000} still={still} onDone={() => setTimeout(() => setShow(2), still ? 0 : 320)} /></b></div>}
            {stand && show >= 1 && <div className="sumline foe"><span>구한 돈</span><b className="num"><Count to={stand.play(score).money} ms={1100} still={still} say={wonShort} onDone={() => setTimeout(() => setShow(2), still ? 0 : 320)} />원</b></div>}
            {show >= 2 && <><p className={cx('verdictstamp', won ? 'good' : 'bad')} aria-live="assertive">{foe ? (won ? '이겼다' : '졌다') : won ? '살았다' : '모자라다'}</p><Btn main wide onClick={onClose}>{foe ? '결재로 돌아가기' : '돌아가기'}</Btn></>}
          </div>
        )}
      </div>
    </div>, document.body)
}
