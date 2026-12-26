import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ROLES, available, calendar, lastOf, stormAt, type GameState, type MonthPlan, type Role, type RoleAlloc } from '../../engine'
import { won } from '../text'
import { sfx } from '../sfx'
import { ART, type ArtId } from './art'
import { OfficeWorld, type Crew, type MonthFx, type Snapshot } from './office'
import { NPC, PH, PW, founderLook, lookOf, person, type Expr, type FounderKind, type Hat, type Look, type NpcId, type Pose } from './people'
import { drawFounder, drawSector, drawVault, type VaultIn } from './prep'
import { PAL } from './px'
import { drawCabinet, drawCase, drawMoney, drawRace, type Race, type Show } from './rooms'
import { EndWorld, InterviewWorld, drawFly, drawYear } from './worlds'
import { LOGO_H, drawTitle, titleSpot } from './title'
import { CUT_SEC, CUT_WAIT, cutsOf } from '../cuts'
import { seasonOf } from './scenery'
import { Stage, type Frame } from './Stage'

/* ───────── 작은 그림 ───────── */
const paths = new Map<ArtId, [string, string][]>()
const pathsOf = (id: ArtId) => {
  let v = paths.get(id)
  if (!v) {
    const by: Record<string, string> = {}
    ART[id].forEach((row, y) => { for (let x = 0; x < row.length;) { const ch = row[x]; let n = 1; while (row[x + n] === ch) n++; if (ch !== '.') by[ch] = (by[ch] ?? '') + `M${x} ${y}h${n}v1h-${n}z`; x += n } })
    v = Object.entries(by).map(([k, d]) => [PAL[k], d])
    paths.set(id, v)
  }
  return v
}
/** 도트 아이콘 */
export function Pix({ a, s = 2, className, style }: { a: ArtId; s?: number; className?: string; style?: CSSProperties }) {
  const w = ART[a][0].length, h = ART[a].length
  return <svg className={className} viewBox={`0 0 ${w} ${h}`} width={w * s} height={h * s} shapeRendering="crispEdges" aria-hidden="true" focusable="false" style={{ flex: 'none', display: 'block', ...style }}>{pathsOf(a).map(([c, d]) => <path key={c} fill={c} d={d} />)}</svg>
}

/** 글자로 적은 그림을 그대로 아이콘으로 */
export function Rows({ rows, s = 2 }: { rows: readonly string[]; s?: number }) {
  const w = rows[0].length, by: Record<string, string> = {}
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] !== '.') by[row[x]] = (by[row[x]] ?? '') + `M${x} ${y}h1v1h-1z` })
  return <svg viewBox={`0 0 ${w} ${rows.length}`} width={w * s} height={rows.length * s} shapeRendering="crispEdges" aria-hidden="true" focusable="false" style={{ flex: 'none', display: 'block' }}>{Object.entries(by).map(([k, d]) => <path key={k} fill={PAL[k]} d={d} />)}</svg>
}
/** 사람 한 명. head면 얼굴만. */
export function Face({ look, s = 2, expr = 'ok', pose = 'stand', head, live, hat, className }: { look: Look; s?: number; expr?: Expr; pose?: Pose; head?: boolean; live?: boolean; hat?: Hat; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null), w = head ? 21 : PW, h = head ? 21 : PH, ox = head ? 3 : 0, oy = head ? 3 : 0
  useLayoutEffect(() => {
    const x = ref.current?.getContext('2d')
    if (!x) return
    const put = (e: Expr, p: Pose) => { x.imageSmoothingEnabled = false; x.clearRect(0, 0, w, h); x.drawImage(person(look, p, e, { hat }), -ox, -oy) }
    put(expr, pose)
    if (!live) return
    let k = 0
    const talk = expr === 'talk'
    const t = setInterval(() => { k++; if (document.hidden) return; if (talk) put(k % 2 ? 'talk2' : 'talk', pose); else put(k % 22 === 0 ? 'blink' : expr, pose) }, talk ? 150 : 170)
    return () => clearInterval(t)
  }, [look, expr, pose, live, hat, w, h, ox, oy])
  return <canvas ref={ref} width={w} height={h} className={className} aria-hidden="true" style={{ width: w * s, height: h * s, imageRendering: 'pixelated', flex: 'none', display: 'block' }} />
}
export const Npc = ({ who, ...x }: { who: NpcId } & Omit<Parameters<typeof Face>[0], 'look'>) => <Face look={NPC[who]} {...x} />

/** 한 글자씩 나오는 대사. 누르면 한 번에 나온다. 화면 읽기 프로그램에는 처음부터 전체를 준다. */
export function Typed({ text, still, onDone }: { text: string; still: boolean; onDone?: () => void }) {
  const [n, setN] = useState(still ? text.length : 0), done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    if (still) { setN(text.length); done.current?.(); return }
    setN(0)
    let i = 0
    const t = setInterval(() => { i += 1; setN(i); if (i % 3 === 0 && i < 60) sfx.type(); if (i >= text.length) { clearInterval(t); done.current?.() } }, 26)
    return () => clearInterval(t)
  }, [text, still])
  return <span onClick={() => setN(text.length)}><span className="sr">{text}</span><span aria-hidden="true">{text.slice(0, n)}{n < text.length && <i className="caret" />}<span style={{ visibility: 'hidden' }}>{text.slice(n)}</span></span></span>
}

/* ───────── 장면 ───────── */
const roomy = (w: number, h: number) => Math.max(2, Math.min(4, Math.floor(w / 187), Math.floor(h / 230)))
/** 시작 화면. menu는 차림표가 차지하는 높이(px) */
export function TitleScene({ crew, still, menu, children }: { crew: string[]; still: boolean; menu: number; children?: React.ReactNode }) {
  const looks = useMemo(() => crew.map(lookOf), [crew]), at = useRef(2)
  return (
    <Stage still={still} unit={(w, h) => (at.current = roomy(w, h))} label="새벽 옥상 활주로. 종이 머리를 한 대표와 동료들이 이력서로 접은 종이비행기가 떠오르는 것을 보고 있다." draw={(g, f) => drawTitle(g, f, looks, titleSpot(f.W, f.H, menu / at.current + 5))}>
      {({ W, H, u }) => <div style={{ position: 'absolute', left: 0, right: 0, top: (titleSpot(W, H, menu / u + 5).logo + LOGO_H + 2) * u, textAlign: 'center', pointerEvents: 'none' }}>{children}</div>}
    </Stage>
  )
}
const MOOD_NAME = { story: '맑은 낮', normal: '해 질 녘', hard: '비 오는 밤', nightmare: '번개 치는 밤' } as const
export const VaultScene = ({ still, ...v }: VaultIn & { still: boolean }) => <Stage still={still} label={`회사 금고 앞. 자본금 ${v.label}이 쌓여 있고 창밖은 ${MOOD_NAME[v.mood]}이다.`} draw={(g, f) => drawVault(g, f, v)} />
export function FounderScene({ kind, name, still }: { kind: FounderKind; name: string; still: boolean }) {
  const last = useRef({ kind, at: 0 }), clock = useRef(0)
  if (last.current.kind !== kind) last.current = { kind, at: clock.current }
  return <Stage still={still} label={`${name} 간판 아래 대표가 단상에 서 있다.`} draw={(g, f) => { clock.current = f.t; drawFounder(g, f, { look: founderLook(kind), kind, name, since: last.current.at }) }} />
}
const SECTOR_VIEW: Record<string, string> = { consumer: '거리에 건물만 한 휴대폰이 서 있고 사람들이 오간다.', b2b: '흩어진 서류가 자동화 기계를 지나 가지런해진다.', gov: '관공서 앞. 서류에 도장이 찍히고 있다.', mfg: '공장 안. 로봇 팔이 지나가는 상자를 검사한다.', research: '서버실. 큰 화면에서 오차 곡선이 내려간다.' }
export function SectorScene({ id, crew, still }: { id: string; crew: string[]; still: boolean }) {
  const looks = useMemo(() => crew.map(lookOf), [crew])
  return <Stage still={still} label={SECTOR_VIEW[id] ?? '일터'} draw={(g, f) => drawSector(g, f, id, lookOf('founder'), looks)} />
}

export function InterviewScene({ id, dir, wait, hired, talk, cheer, still, name, children }: { id: string; dir: number; wait: string[]; hired: boolean; talk: number; cheer: number; still: boolean; name: string; children?: React.ReactNode }) {
  const w = useRef<InterviewWorld>(null)
  w.current ??= new InterviewWorld()
  const o = w.current
  const first = useRef({ talk, cheer })
  useLayoutEffect(() => { o.go(lookOf(id), dir || 1, still) }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  o.wait = wait.map(lookOf)
  o.hired = hired
  useEffect(() => { if (talk !== first.current.talk && !still) o.talk = 3.2 }, [talk, still, o])
  useEffect(() => { if (cheer === first.current.cheer || still) return; if (hired) { o.joy = 1.8; o.stamp = 1 } else o.sad = 1.4 }, [cheer]) // eslint-disable-line react-hooks/exhaustive-deps
  return <Stage unit={(cw, ch) => Math.max(2, Math.min(6, Math.floor(Math.min(cw / 120, ch / 62))))} still={still} label={`면접실. ${name}님이 조명 아래 서 있고 대표가 책상에 앉아 있다.`} draw={(g, f) => { o.step(f.dt); o.draw(g, f) }}>{() => children}</Stage>
}

const mainRole = (a: RoleAlloc): Role => ROLES.reduce((x, r) => (a[r] > a[x] ? r : x), 'build' as Role)
/** 엔진 상태와 아직 결재하지 않은 이번 달 선택을 그림으로 옮긴다 */
export function snapshotOf(s: GameState, plan: MonthPlan | null, months: number | null): Snapshot {
  const m = calendar(Math.max(1, Math.min(lastOf(s.config), s.turn + 1))).month, crew: Crew[] = [s.founder, ...s.staff].map(p => ({
    id: p.id, look: lookOf(p.id), role: mainRole(plan?.alloc?.[p.id] ?? p.alloc), away: p.away > 0, warn: p.warned === s.turn && s.turn > 0, lead: !!p.lead,
    mood: s.phase === 'crisis' ? 'worry' : p.fatigue > 58 ? 'tired' : p.morale < 46 ? 'worry' : p.morale > 70 && p.fatigue < 25 ? 'happy' : 'ok',
  }))
  const live = s.contracts.filter(c => c.stage === 'signed' || c.stage === 'review')
  return {
    crew, month: m, season: seasonOf(m), tier: s.staff.length >= 5 || (s.turn >= 30 && available(s) > 15000) ? 2 : s.turn >= 10 || s.config.capital >= 30000 ? 1 : 0,
    notes: live.map(c => ({ c: c.stage === 'review' ? 'g' as const : c.due < s.turn + 1 ? 'r' as const : 'y' as const })),
    product: s.product.released ? 1 : Math.min(1, s.product.progress / s.product.required), released: s.product.released, months: months === null ? 12 : months, crisis: s.phase === 'crisis',
    mode: plan?.workMode ?? 'normal', focus: plan?.focus ?? s.policies.focus, ad: (plan?.ad ?? s.policies.ad) > 0, visitor: undefined, storm: s.phase !== 'ended' && !!stormAt(s.config, s.turn + 1),
  }
}
/** 지난달과 이번 달 상태를 견주어 움직임 목록을 만든다 */
export function monthFx(a: GameState, b: GameState, /** 띠가 모두 지나간 때 */ calm = 0, /** 무대가 낮다. 돈 글자가 사라진 뒤에 알린다. */ low = false): { fx: MonthFx; floats: { text: string; tone: 'in' | 'out' | 'good' | 'bad'; at: number; x: number; y: number; /** 무대가 낮아도 지킬 높이(px) */ min?: number }[] } {
  const rows = b.ledger.filter(r => r.month > a.turn), logs = b.log.filter(l => l.month > a.turn), n = (k: string) => logs.filter(l => l.kind === k).length
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((v, r) => v + f(r), 0)
  const cash = sum(r => r.in), wage = sum(r => (['wage', 'founder', 'burden'].includes(r.category) ? r.out : 0)), rest = sum(r => r.out) - wage
  const ins = rows.filter(r => r.in > 0).length, t = ins ? 1.3 : 0.75, end = t + 0.8
  const floats: ReturnType<typeof monthFx>['floats'] = []
  if (cash) floats.push({ text: `+${won(cash)}`, tone: 'in', at: 0.85, x: 0.24, y: 0.36, min: 82 })
  if (wage) floats.push({ text: `급여 −${won(wage)}`, tone: 'out', at: t, x: 0.54, y: 0.44, min: 61 })
  if (rest) floats.push({ text: `비용 −${won(rest)}`, tone: 'out', at: t + 0.32, x: 0.72, y: 0.3 })
  const bad = b.phase === 'crisis' // 급여를 못 준 달에는 축하하지 않는다
  if (n('accepted')) floats.push({ text: n('accepted') > 1 ? `검수 통과 ${n('accepted')}건!` : '검수 통과!', tone: 'good', at: end, x: 0.5, y: 0.16 })
  if (n('release') + n('beta')) floats.push({ text: '제품 출시!', tone: 'good', at: end + 0.1, x: 0.5, y: 0.1 })
  if (n('betWon') && !bad) floats.push({ text: '기회가 통했다!', tone: 'good', at: end + 0.25, x: 0.5, y: 0.22 })
  if (n('duelWon')) floats.push({ text: '맞대결 승리!', tone: 'good', at: Math.max(end, calm) + 0.1, x: 0.5, y: 0.2 })
  if (n('relicSet') && !bad) floats.push({ text: '한 벌 완성!', tone: 'good', at: Math.max(end, calm) + 0.2, x: 0.5, y: 0.2 })
  if (n('hrPromote') && !bad) floats.push({ text: '새 팀장!', tone: 'good', at: end + 0.35, x: 0.42, y: 0.3 })
  if (n('synergy') && !bad) floats.push({ text: '새 조합식!', tone: 'good', at: end + 0.5, x: 0.6, y: 0.28 })
  if (n('netWon') && !bad) floats.push({ text: '진짜였다!', tone: 'good', at: end + 0.25, x: 0.5, y: 0.22 })
  if (n('scamSeen') && !bad) floats.push({ text: '사기를 피했다!', tone: 'good', at: end + 0.25, x: 0.5, y: 0.22 })
  if (n('scammed')) floats.push({ text: '저 사람 잡아라!', tone: 'bad', at: Math.max(end, calm) + 0.1, x: 0.5, y: 0.2 })
  if (n('moved') && !bad) floats.push({ text: '새 자리로!', tone: 'good', at: Math.max(end, calm) + 0.3, x: 0.4, y: 0.3 })
  if (n('rework')) floats.push({ text: '검수 보류', tone: 'bad', at: end + 0.2, x: 0.34, y: 0.2 })
  if (n('incident')) floats.push({ text: '장애!', tone: 'bad', at: end, x: 0.14, y: 0.2 })
  if (n('crisis')) floats.push({ text: '급여를 못 줬습니다', tone: 'bad', at: end + 1.1, x: 0.5, y: 0.3 })
  // 알리는 말은 하나씩 띄운다
  let free = low ? Math.max(calm, ...floats.filter(x => x.tone === 'in' || x.tone === 'out').map(x => x.at + 1.5)) : 0
  for (const f of floats.filter(x => x.tone === 'good' || x.tone === 'bad').sort((p, q) => p.at - q.at)) { f.at = Math.max(f.at, free); free = f.at + 1.3 }
  return { fx: { coinsIn: Math.min(6, ins * 2), coinsOut: Math.min(9, b.staff.length * 2 + 2), accepted: bad ? 0 : n('accepted') + n('betWon') + n('netWon') + n('hrPromote') + n('duelWon') + n('standWon'), thief: n('scammed') ? Math.max(end, calm) : 0, moved: logs.filter(l => l.kind === 'moved').map(l => String(l.p.id)), movedAt: Math.max(0.5, calm), rework: n('rework'), offers: n('offer'), released: n('release') + n('beta') > 0, incident: n('incident') > 0, months: b.turn - a.turn }, floats }
}

export interface Spot { id: string; label: string; x: number; y: number; w: number; h: number; onClick: () => void }
/** 살아 있는 사무실. 사람과 물건을 누를 수 있다. */
export function OfficeScene({ s, plan, months, still, onPerson, onPlace, label, visitor, guest, tide, mood, calls }: { /** 찾아온 맞수 */ guest?: Look; s: GameState; plan: MonthPlan | null; months: number | null; still: boolean; onPerson?: (id: string) => void; onPlace?: (p: 'ledger' | 'market') => void; label: string; visitor?: NpcId; tide?: boolean; mood?: Snapshot['mood']; calls?: string[] }) {
  const ref = useRef<OfficeWorld>(null)
  ref.current ??= new OfficeWorld()
  const o = ref.current, base = snapshotOf(s, plan, months), snap: Snapshot = { ...base, visitor, guest, tide, mood, crew: calls?.length ? base.crew.map(c => ({ ...c, call: calls.includes(c.id) })) : base.crew }, prev = useRef(s)
  const [floats, setFloats] = useState<(ReturnType<typeof monthFx>['floats'][number] & { key: number })[]>([])
  const [, bump] = useState(0), box = useRef<HTMLDivElement>(null)
  o.cue = c => sfx[c === 'coin' ? 'coin' : c === 'pay' ? 'pay' : c === 'page' ? 'page' : c === 'good' ? 'good' : c === 'bad' ? 'bad' : c === 'mail' ? 'mail' : c === 'release' ? 'takeoff' : c === 'thunder' ? 'thunder' : 'alarm']()
  useLayoutEffect(() => { o.sync(snap, still); bump(v => v + 1) }, [s, plan, months, still, visitor, guest, tide, mood]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const a = prev.current
    prev.current = s
    if (still || a === s || a.config.seed !== s.config.seed || s.turn <= a.turn || s.turn - a.turn > 3) return
    const m = monthFx(a, s, CUT_WAIT + CUT_SEC * cutsOf(s, s.turn - a.turn).length, (box.current?.clientHeight ?? 999) < 170)
    o.playMonth(m.fx)
    const t = m.floats.map((f, i) => setTimeout(() => setFloats(l => [...l.slice(-5), { ...f, key: s.turn * 20 + i }]), f.at * 1000))
    const clear = setTimeout(() => setFloats([]), Math.max(5200, (m.fx.thief ?? 0) * 1000 + 3600, ...m.floats.map(f => f.at * 1000 + 1800)))
    return () => { t.forEach(clearTimeout); clearTimeout(clear) }
  }, [s, still, o])
  return (
    <Stage unit={(w, h) => Math.max(2, Math.min(4, Math.floor(Math.min(w / 180, h / 92))))} still={still} label={label} draw={(g, f: Frame) => { o.size(f.W, f.H); o.step(f.dt); o.draw(g, f.t, f.still) }}>
      {({ W, H, u }) => {
        o.size(W, H)
        const spots: Spot[] = snap.crew.map(c => { const a = o.actors.get(c.id), x = a?.seatX ?? 0, y = o.rowY(a?.row ?? 1); return { id: c.id, label: `${[s.founder, ...s.staff].find(p => p.id === c.id)?.alias ?? '대표'} 상태 보기`, x: x - 14, y: y - 19, w: 28, h: 33, onClick: () => onPerson?.(c.id) } })
        // 사람이 많아 금고 앞까지 앉으면 금고 단추를 뺀다. 장부는 아래 차림표에도 있다.
        const hid = spots.some(p => Math.max(0, Math.min(p.x + p.w, 56) - Math.max(p.x, 22)) * Math.max(0, Math.min(p.y + p.h, o.floor + 8) - Math.max(p.y, o.floor - 14)) > 0.35 * 34 * 22)
        return <>{onPerson && <CatSpot o={o} u={u} still={still} />}
          {onPlace && <>
          {!hid && <button type="button" className="spot" aria-label="금고, 장부 열기" onClick={() => onPlace('ledger')} style={{ left: 22 * u, top: (o.floor - 14) * u, width: 34 * u, height: 22 * u }} />}
          <button type="button" className="spot board" aria-label="칠판, 시장과 일감 보기" onClick={() => onPlace('market')} style={{ left: 22 * u, top: (o.floor - 39) * u, width: 33 * u, height: 25 * u }} /></>}
          {onPerson && spots.map(p => <button key={p.id} type="button" className="spot" aria-label={p.label} onClick={p.onClick} style={{ left: p.x * u, top: p.y * u, width: p.w * u, height: p.h * u }} />)}
          <div aria-hidden="true" className="floats" ref={box}>{floats.map(f => <span key={f.key} className={`float ${f.tone}`} style={{ left: `${f.x * 100}%`, top: `max(${f.y * 100}%, ${f.min ?? 36}px)` }}>{f.text}</span>)}</div>
        </>
      }}
    </Stage>
  )
}

/** 움직이는 고양이를 따라다니는 누름판. 금고와 칠판, 사람을 가리지 않게 맨 뒤에 깐다. */
function CatSpot({ o, u, still }: { o: OfficeWorld; u: number; still: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const put = () => { const b = ref.current; if (b) { const [x, y] = o.catAt; b.style.left = `${(x - 2) * u}px`; b.style.top = `${(y - 3) * u}px` } }
    put()
    if (still) return
    const t = setInterval(put, 200)
    return () => clearInterval(t)
  }, [o, u, still])
  return <div ref={ref} className="spot cat" aria-hidden="true" onClick={() => { o.petCat(); sfx.meow() }} style={{ width: Math.max(44, 19 * u), height: Math.max(30, 15 * u), cursor: 'pointer' }} />
}
export function YearScene({ s, good, year, still }: { s: GameState; good: number; year: number; still: boolean }) {
  const crew = useMemo(() => s.staff.map(p => lookOf(p.id)), [s])
  return <Stage still={still} label={`눈 내리는 옥상. ${year}년 간판 아래 ${s.staff.length + 1}명이 모여 있다.`} draw={(g, f) => drawYear(g, f, { crew, good, year })} />
}
/** 도감과 기록이 놓인 진열장 */
export const CabinetScene = ({ list, still, label }: { list: Show[]; still: boolean; label: string }) => <Stage still={still} label={label} draw={(g, f) => drawCabinet(g, f, list)} />
export const MoneyScene = ({ still }: { still: boolean }) => <Stage still={still} label="계약서가 검수 도장을 받고, 달력이 몇 장 넘어간 뒤에야 동전이 되어 통장에 들어간다." draw={drawMoney} />
export const FlyScene = ({ crew, still }: { crew: string[]; still: boolean }) => { const looks = useMemo(() => crew.map(lookOf), [crew]); return <Stage still={still} label="해가 뜨는 옥상 활주로. 팀이 환호하고 종이비행기가 날아오른다." draw={(g, f) => drawFly(g, f, looks)} /> }
export const CaseScene = ({ nodes, still }: { nodes: { m: number; bad: boolean }[]; still: boolean }) => <Stage still={still} label={`사건판. ${nodes.map(n => `${n.m}개월차`).join(', ')} 쪽지가 붉은 실로 이어져 있다.`} draw={(g, f) => drawCase(g, f, nodes)} />
/** 원래 판과 바꾼 판을 나란히 다시 달린다. 고른 결정이 바뀌면 처음부터 달린다. */
export function RaceScene({ race, k, still }: { race: Omit<Race, 'since'> | null; k: string; still: boolean }) {
  const last = useRef({ k, at: 0 }), clock = useRef(0)
  if (last.current.k !== k) last.current = { k, at: clock.current }
  return <Stage still={still} label={race ? `두 비행기의 활주로. 원래 판은 ${race.a}개월, 바꾼 판은 ${race.b}개월을 달린다.` : '두 비행기가 활주로에서 기다린다.'} draw={(g, f) => { clock.current = f.t; drawRace(g, f, race && { ...race, since: last.current.at }) }} />
}
export function EndScene({ s, still }: { s: GameState; still: boolean }) {
  const kind = s.outcome!.ending, crew = useMemo(() => s.staff.map(p => lookOf(p.id)), [s])
  const w = useMemo(() => (kind === 'insolvent' || kind === 'windDown' || kind === 'acquired' ? new EndWorld(kind === 'insolvent' ? 'dark' : kind === 'windDown' ? 'close' : 'sold', snapshotOf(s, null, 3)) : null), [s, kind])
  const label = kind === 'insolvent' ? '불이 꺼진 사무실. 대표가 상자를 안고 달빛 아래 서 있다.' : kind === 'windDown' ? '해 질 녘 사무실. 짐을 싼 팀이 서로 인사하고 있다.' : kind === 'acquired' ? '밝은 사무실에서 대표와 새 주인이 악수하고 동전이 쏟아진다.' : '해가 뜨는 옥상. 팀이 환호하고 종이비행기가 날아오른다.'
  return <Stage still={still} label={label} draw={(g, f) => { if (w) w.draw(g, f); else drawFly(g, f, crew) }} />
}
