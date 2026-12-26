import { useMemo, useState, type ReactNode } from 'react'
import {
  COEF, PIVOT_COST, ROLE_NAMES, acceptChance, advanceChance, applyReuse, loanOdds, pitchOdds, walkChance, calendar, capacityLoad, effectTags, haggleUp, moreOf, eventOf, rivalOf, payableOf, planDue, previewMonth, receivableOf, sectorOf, waveOf, windDownEstimate,
  type AutoSign, type Contract, type CrisisAction, type EventInstance, type Focus, type GameState, type MonthPlan, type OfferDecision, type PivotId, type WorkMode,
} from '../../../engine'
import { Btn, Chips, IndexTabs, Sheaf, Meter, Options, Seg, Sheet, Switch, Tags, Talk, cx, type TabItem } from '../../components/common'
import { BoardCard, boardLine } from '../../components/Governance'
import { MonthSum, riskOf, shakyOf } from '../../components/MonthSum'
import { goalsOf } from '../../badges'
import { blocker, byDefault, dodged, type Derived } from '../../derive'
import type { ArtId } from '../../pixel/art'
import { Face, Npc, OfficeScene, Pix, Typed } from '../../pixel/Scenes'
import { RIVAL_LOOK, lookOf, type Expr, type Look, type NpcId } from '../../pixel/people'
import { STOP_NAME, setPlan, useApp } from '../../store'
import { josa, logText, num, particle, quitText, rulesNote, warnText, won, wonFit, wonShort } from '../../text'
import { AD, PAY, PRIORITY, SIDE } from '../Budget'
import { FlashCard, HrCard, MoveCard, Stake, YearStrip } from './Special'
import { DuelCard, EveCard, Haggle, HeatButton, HeatSheet, RelicCard, RelicRow, RivalCard, RopeCard, StandCard, StormNote, clientSays, goneAlready } from './Storm'

type P = { d: Derived; plan: MonthPlan }

/* ───────── 이번 달 서류철 ───────── */
export interface Leaf extends TabItem { kind: 'report' | 'board' | 'stand' | 'crisis' | 'duel' | 'relic' | 'event' | 'offer' | 'offers' | 'term' | 'release' | 'hr' | 'move' | 'plan' | 'ops'; event?: EventInstance; contract?: Contract }
/** 결산과 위기 다음에는 치고 들어온 일이 온다 */
const first = (l: Leaf) => (l.kind === 'report' ? 0 : l.kind === 'stand' ? 0.5 : l.kind === 'crisis' ? 1 : l.event?.def.rope ? 1.2 : l.event?.def.twist ? 1.4 : l.kind === 'duel' ? 1.6 : l.event?.def.wave || l.event?.def.flash ? 2 : l.kind === 'relic' ? 2.2 : 3)
/** 이번 달에 볼 서류를 순서대로 늘어놓는다. 맨 앞은 지난달 결산이다. */
export function leavesOf(s: GameState, d: Derived, plan: MonthPlan): Leaf[] {
  const b = d.brief, l: Leaf[] = [{ id: 'report', kind: 'report', name: s.turn ? '결산' : '첫날', icon: 'bank' }]
  if (d.board) l.push({ id: 'board', kind: 'board', name: d.board.elect ? '선임' : d.board.ally ? '조력자' : d.board.field ? '현장' : '이사', icon: 'flag', badge: d.boardMissing ? 1 : undefined, done: !d.boardMissing && (d.board.elect || d.board.cases.length > 0) })
  if (b.stand) l.push({ id: 'stand', kind: 'stand', name: '마지막', icon: 'flame', badge: 1, done: !!plan.stand })
  if (b.duel) l.push({ id: 'duel', kind: 'duel', name: '맞대결', icon: 'duel', badge: 1, done: plan.play !== undefined })
  if (b.draft) l.push({ id: 'relic', kind: 'relic', name: '비법', icon: 'scroll', badge: 1, done: !!plan.relic })
  if (b.crisis) l.push({ id: 'crisis', kind: 'crisis', name: '위기', icon: 'siren', badge: plan.crisis?.length ? undefined : 1, done: !!plan.crisis?.length })
  for (const e of b.events) if (!e.noop) l.push({ id: `ev-${e.id}`, kind: 'event', event: e, badge: 1, done: !!plan.events?.[e.id] || dodged(e, plan), ...(e.def.twist ? { name: '전야', icon: 'storm' } : e.def.rope ? { name: '동아줄', icon: 'rope' } : e.def.wave ? { name: '파도', icon: 'wave' } : e.def.card ? { name: '명함', icon: 'card' } : e.def.flash === 'net' ? { name: '모임', icon: 'mail' } : e.def.flash === 'chance' ? { name: '기회', icon: 'ticket' } : e.def.flash ? { name: '악재', icon: 'siren' } : e.def.scope === 'external' ? { name: '소식', icon: 'news' } : { name: '사건', icon: 'warn' }) })
  l.sort((x, y) => first(x) - first(y))
  const slot = () => { const k = l.findIndex(x => first(x) > 2.5); return k < 0 ? l.length : k }
  if (b.move) { const left = b.move.items.filter(i => !plan.move?.[i.id] && !plan.letGo?.includes(i.id)).length; l.splice(slot(), 0, { id: 'move', kind: 'move', name: '이동', icon: 'swap', badge: left || undefined, done: !left }) }
  if (b.hr) { const left = b.hr.items.filter(i => !plan.hr?.[i.id] && !plan.letGo?.includes(i.id)).length; l.splice(slot(), 0, { id: 'hr', kind: 'hr', name: '인사', icon: 'rosette', badge: left || undefined, done: !left }) }
  // 제안이 여럿이거나 처리 방침을 정해 두었다면 한 장에 모아 본다
  const ask = (plan.autoSign ?? s.policies.autoSign) === 'ask', open = b.offers.filter(c => !plan.offers?.[c.id]).length
  if (b.offers.length > 1 || (!ask && b.offers.length)) l.push({ id: 'offers', kind: 'offers', name: '제안', icon: 'mail', badge: ask ? open || undefined : undefined, done: ask && !open })
  else for (const c of b.offers) l.push({ id: `of-${c.id}`, kind: 'offer', contract: c, name: '제안', icon: 'mail', badge: 1, done: !!plan.offers?.[c.id] })
  if (b.term) l.push({ id: 'term', kind: 'term', name: '투자', icon: 'gem', badge: 1, done: !!plan.term })
  if (b.release) l.push({ id: 'release', kind: 'release', name: '출시', icon: 'plane', badge: 1, done: !!plan.release })
  l.push({ id: 'plan', kind: 'plan', name: '작전', icon: 'flag' }, { id: 'ops', kind: 'ops', name: '운영', icon: 'gear' })
  return l
}

interface Voice { name: string; who?: string; npc?: NpcId; look?: Look; expr: Expr; text: string; note?: string }
/** 서류마다 말을 꺼내는 사람 */
function voiceOf(l: Leaf, s: GameState, d: Derived, printed: number, plan: MonthPlan): Voice {
  const me = (text: string, expr: Expr = 'talk'): Voice => ({ name: '대표(나)', who: 'founder', expr, text })
  if (l.kind === 'board') {
    const a = d.board!, p = s.staff.find(x => x.id === s.governance?.seat?.id)
    if (a.elect) return me('올해의 미션과 책임을 누구에게 맡길까?')
    if (a.ally) return me('첫인상보다 확인한 기록을 보자. 마지막 판단은 내 몫이다.', 'focus')
    if (p && s.governance?.seat) return { name: p.alias + ' · 사내이사', who: p.id, expr: 'talk', text: boardLine(s) }
    return me('어떤 일부터 풀어야 할까?')
  }
  if (l.kind === 'report') {
    if (!s.turn) return me(`통장에 ${won(s.config.capital)}. ${s.staff.length ? `${s.staff.map(p => `${p.alias}님`).join(', ')}이 출근했다.` : '혼자 출근했다.'} 첫 급여일까지 25일.`)
    const n = Math.max(1, Math.min(printed || 1, s.turn)), net = s.months.slice(-n).reduce((x, m) => x + m.opNet, 0), k = s.staff.slice().sort((x, y) => y.alloc.finance - x.alloc.finance)[0]
    const text = settleLine(s, n, net, d), luck = s.log.filter(l => LUCK[l.kind] && l.month > s.turn - n).pop()?.kind
    return k ? { name: `${k.alias}님`, who: k.id, expr: s.phase === 'crisis' || luck === 'betLost' || luck === 'scammed' ? 'worry' : luck || net >= 0 ? 'happy' : 'talk', text } : me(text)
  }
  if (l.kind === 'stand') return me('전화번호부를 처음부터 다시 넘긴다. 이번이 마지막이다.', 'worry')
  if (l.kind === 'duel') { const r = rivalOf(s)!; return { name: r.name, look: RIVAL_LOOK[r.id], expr: 'talk', text: r.lines.duel } }
  if (l.kind === 'relic') return me(s.turn < 3 ? '첫 달을 버티자 선배가 서랍 열쇠를 건넸다.' : '폭풍이 지나갔다. 잠겨 있던 서랍 하나가 열려 있다.', 'happy')
  if (l.event?.def.twist) return { name: NPC_NAME.news, npc: 'news', expr: 'talk', text: l.event.def.headline }
  if (l.event?.def.rope) return me(l.event.def.headline, 'shock')
  if (l.kind === 'crisis') return me('급여일을 지키지 못했다. 이번 달 안에 마련하지 못하면 문을 닫아야 한다.', 'worry')
  if (l.event) {
    // 누군가의 이야기를 전하는 사건은 다른 사람이 말한다
    const e = l.event
    if (e.def.card) return { name: e.def.card, npc: 'card', expr: 'talk', text: e.def.headline }
    const npc = e.def.name === eventOf(e.id).name ? SPEAKER[e.id] : 'news' as const // 구독 회사에 다르게 온 일은 신문이 전한다
    const told = !!e.who && e.who !== 'founder' && e.def.headline.includes('{who}') && !e.def.flash, who = told ? (s.staff.find(x => x.id !== e.who)?.id ?? 'founder') : e.def.flash ? (npc ? undefined : s.staff[s.turn % Math.max(1, s.staff.length)]?.id ?? 'founder') : e.who ?? (npc || e.def.wave ? undefined : s.staff[0]?.id), p = who ? s.staff.find(x => x.id === who) : undefined
    return { name: p ? `${p.alias}님` : who ? '대표(나)' : e.def.flash === 'net' ? '모임을 여는 사람' : NPC_NAME[npc ?? 'news'], who, npc: who ? undefined : npc ?? 'news', expr: e.id === 'E25' || e.id === 'E26' || e.def.flash === 'blow' ? 'worry' : e.def.flash ? 'happy' : 'talk', text: fillEvent(e.def.headline, e) }
  }
  if (l.contract) return { name: l.contract.client, npc: s.sector === 'gov' ? 'gov' : 'client', ...(clientSays(s, l.contract, plan) ?? { expr: 'talk' as const, text: `${josa(l.contract.title, '을/를')} 맡아 주실 수 있을까요? ${won(l.contract.amount)}입니다.` }) }
  if (l.kind === 'offers') return me(`고객 ${d.brief.offers.length}곳이 답을 기다린다. 다 받으면 다 늦는다.`, 'focus')
  if (l.kind === 'term') return { name: d.brief.term!.name, npc: 'vc', expr: 'talk', text: `${won(d.brief.term!.amount)}을 넣겠습니다. 지분은 ${(d.brief.term!.investorBp / 100).toFixed(1)}%입니다.` }
  if (l.kind === 'release') { const k = s.staff.slice().sort((x, y) => y.alloc.build - x.alloc.build)[0]; return { name: k ? `${k.alias}님` : '대표(나)', who: k?.id ?? 'founder', expr: d.brief.release!.ready ? 'happy' : 'focus', text: d.brief.release!.ready ? '기준을 모두 채웠습니다. 이제 내놓아도 됩니다.' : '아직 모자라지만, 아는 고객에게 먼저 보여 줄 수는 있습니다.' } }
  if (l.kind === 'hr') {
    const hot = d.brief.hr!.items.filter(i => i.scout).sort((a, b) => b.part - a.part)[0]
    return hot ? { name: `${hot.alias}님`, who: hot.id, expr: 'worry', text: `드릴 말씀이 있어요. 다른 회사에서 월 ${num(hot.scout)}만원을 불렀습니다.` } : me('한 해를 같이 버틴 사람들이다. 내년의 자리를 정해야 한다.', 'focus')
  }
  if (l.kind === 'move') {
    const v = d.brief.move!, hit = v.items.find(i => i.wish && i.wish === i.need), ask = hit ?? v.items.find(i => i.wish)
    return ask ? { name: `${ask.alias}님`, who: ask.id, expr: 'happy', text: `저, ${ROLE_NAMES[ask.wish!]} 일을 해 보고 싶어요.` } : me('올해는 자리를 바꾸고 싶다는 사람이 없다. 빈자리만 살펴보자.', 'focus')
  }
  if (l.kind === 'ops') return me('회사의 방향을 바꿀 수 있다. 한번 바꾸면 다시 바꿀 때까지 이어진다.')
  const b = blocker(d)
  return me(`이번 달은 어디에 힘을 줄까. 지금 막히는 것은 ${b.title}.`, 'focus')
}
/** 결산의 말. 벌고 쓴 돈과 빌리거나 투자받은 돈을 섞지 않는다. */
function settleLine(s: GameState, n: number, net: number, d: Derived): string {
  const when = n > 1 ? `지난 ${n}개월` : `${calendar(s.turn).month}월`, rows = s.ledger.filter(r => r.month > s.turn - n), sum = (...c: string[]) => rows.reduce((a, r) => a + (c.includes(r.category) ? r.in + r.out : 0), 0)
  const got = [['빌린 돈', sum('loan')], ['투자금', sum('invest')], ['지원금', sum('grant')], ['급히 구한 돈', sum('rescue')]].filter(x => x[1]) as [string, number][], paid = sum('principal')
  const own = !net ? (s.payables.length ? '들어온 돈을 모두 썼습니다.' : '번 돈과 쓴 돈이 같습니다.') : net > 0 ? `${won(net)} 늘었습니다.` : `${won(-net)} 줄었습니다.`
  const gone = s.log.filter(l => (l.kind === 'quit' || l.kind === 'scouted') && l.month > s.turn - n).map(l => `${l.p.who}님`)
  if (gone.length) return `${gone.join(', ')}이 떠났습니다. ${when}에 벌고 쓴 것만 보면 ${own} ${s.payables.length ? `지급하지 못한 돈이 ${won(payableOf(s))} 있습니다.` : ''}`
  // 걸어 둔 기회의 결과가 나온 달에는 그 이야기부터 한다
  const bet = s.log.filter(l => LUCK[l.kind] && l.month > s.turn - n).pop()
  if (bet && !s.payables.length) return `‘${bet.p.name}’, ${LUCK[bet.kind]} ${bet.p.text} ${when}에는 ${own}`
  const owe = s.payables.length ? ` 지급하지 못한 돈이 ${won(payableOf(s))} 있습니다.` : ''
  if (got.length) return `${when}에 ${got.map(x => x[0]).join('과 ')} ${won(got.reduce((a, x) => a + x[1], 0))}이 들어왔습니다. 그 돈을 빼면 ${own}${owe}`
  if (paid) return `${when}에 빚 ${won(paid)}을 갚았습니다. 그 돈을 빼면 ${own}${owe}`
  return `${when} 결산입니다. ${own}${owe || ` ${d.stay.line}`}`
}
/** 걸어 둔 일의 결과를 전하는 첫마디 */
const LUCK: Record<string, string> = { betWon: '통했습니다!', betLost: '이번에는 빗나갔습니다.', netWon: '진짜였습니다!', scammed: '사기였습니다.', scamSeen: '사기였습니다.' }
const NPC_NAME: Record<NpcId, string> = { card: '명함을 준 사람', thief: '사기꾼', news: '새벽경제신문', bank: '은행', gov: '기관 담당', vc: '투자사', client: '고객', cloud: '클라우드 회사', rival: '경쟁사 소식', buyer: '인수 담당', inspect: '검수관' }

/** 장면마다 천장에 매다는 팻말 */
const HANG: Partial<Record<string, [ArtId, string]>> = { eve: ['storm', '폭풍 전야'], rope: ['rope', '동아줄'], duel: ['duel', '맞대결'], brink: ['flame', '마지막 승부'] }
/** 결정 화면. 무대와 대사, 색인표가 달린 서류 한 장으로 이루어진다. */
export function Decide({ d, plan, wait, at, onAt, onPerson }: P & { wait: string[]; at: string; onAt: (id: string) => void; onPerson: (id: string) => void }) {
  const { app, set } = useApp()
  const s = app.game!.state, still = !app.prefs.motion, list = leavesOf(s, d, plan)
  const i = Math.max(0, list.findIndex(x => x.id === at)), l = list[i], v = voiceOf(l, s, d, app.printed, plan), next = list[i + 1]
  const [heat, setHeat] = useState(false)
  const visitor = v.npc, fl = l.event?.def.flash, mood = l.kind === 'stand' ? 'brink' as const : l.kind === 'duel' ? 'duel' as const : l.kind === 'relic' ? 'relic' as const : l.event?.def.twist ? 'eve' as const : l.event?.def.rope ? 'rope' as const : l.kind === 'hr' ? 'hr' as const : l.kind === 'move' ? 'move' as const : fl === 'net' ? 'net' as const : fl === 'chance' ? 'chance' as const : l.event?.id === 'B01' ? 'leak' as const : l.event?.id === 'B08' ? 'flu' as const : fl ? 'blow' as const : undefined
  const calls = l.kind === 'hr' ? d.brief.hr!.items.filter(i => i.scout && (plan.hr?.[i.id] ?? 'keep') === 'keep').map(i => i.id) : undefined
  const todo = d.brief.events.filter(e => e.noop)
  return (
    <>
      <div className={cx('view', mood && `m-${mood}`)}>
        <OfficeScene s={s} plan={plan} months={d.stay.months} still={still} visitor={visitor} guest={v.look} tide={!!l.event?.def.wave} mood={mood} calls={calls} onPerson={onPerson} onPlace={x => set(a => ({ ...a, tab: x }))} label={`${s.companyName} 사무실. 대표와 팀원 ${s.staff.length}명이 일하고 있다.${s.phase === 'crisis' ? ' 붉은 경고등이 켜져 있다.' : ''}`} />
        {mood && HANG[mood] ? <span className="hang" aria-hidden="true"><Pix a={HANG[mood]![0]} s={2} />{HANG[mood]![1]}</span> : mood && mood !== 'hr' && mood !== 'move' && mood !== 'relic' ? <span className="hang" aria-hidden="true"><Pix a={mood === 'chance' ? 'ticket' : mood === 'net' ? (l.event!.def.card ? 'glass' : 'mail') : 'siren'} s={2} />{mood === 'chance' ? '마감 임박' : mood === 'net' ? (l.event!.def.card ? '진짜일까' : '초대장') : '긴급'}</span> : null}
        <div className="corner"><RelicRow s={s} /><HeatButton s={s} d={d} plan={plan} onOpen={() => setHeat(true)} /></div>
        {l.kind === 'report' && todo.length > 0 && <p className="ticker" aria-hidden="true"><span>{todo.map(e => `${e.def.name}. ${e.def.headline} ${e.noop}`).join('     ')}</span></p>}
      </div>
      {heat && <HeatSheet d={d} plan={plan} onClose={() => setHeat(false)} />}
      <Talk name={v.name} face={v.look ? <Face look={v.look} head s={2.4} expr={v.expr} live={!still} /> : v.npc ? <Npc who={v.npc} head s={2.4} expr={v.expr} live={!still} /> : <Face look={lookOf(v.who ?? 'founder')} head s={2.4} expr={v.expr} live={!still} />}><p><Typed key={`${s.turn}${l.id}`} text={v.text} still={still} /></p></Talk>
      <div className="panel">
        <h1 className="sr" tabIndex={-1}>{d.brief.month}개월차 결정</h1>
        <IndexTabs label="이번 달 서류" panel="sheet" list={list} at={l.id} onPick={onAt} />
        <Sheaf name={l.name} tab k={`${s.turn}${l.id}`}><div className="card">
          {l.kind === 'report' && (s.turn > 0 ? <LastMonth d={d} /> : <><FirstDay d={d} /><Short d={d} /><News d={d} /></>)}
          {l.kind === 'board' && <BoardCard s={s} plan={plan} />}
          {l.kind === 'stand' && <StandCard d={d} plan={plan} missing={wait.includes(l.id)} />}
          {l.kind === 'duel' && <DuelCard d={d} plan={plan} missing={wait.includes(l.id)} />}
          {l.kind === 'relic' && <RelicCard d={d} plan={plan} />}
          {l.kind === 'crisis' && <Crisis d={d} plan={plan} />}
          {l.event && (l.event.def.twist ? <EveCard e={l.event} d={d} plan={plan} missing={wait.includes(l.id)} /> : l.event.def.rope ? <RopeCard e={l.event} d={d} plan={plan} missing={wait.includes(l.id)} /> : l.event.def.flash ? <FlashCard e={l.event} d={d} plan={plan} missing={wait.includes(l.id)} /> : <EventCard e={l.event} d={d} plan={plan} missing={wait.includes(l.id)} />)}
          {l.kind === 'hr' && <HrCard d={d} plan={plan} />}
          {l.kind === 'move' && <MoveCard d={d} plan={plan} />}
          {l.contract && <Offer c={l.contract} d={d} plan={plan} />}
          {l.kind === 'offers' && <Offers d={d} plan={plan} />}
          {l.kind === 'term' && <Term d={d} plan={plan} />}
          {l.kind === 'release' && <Release d={d} plan={plan} />}
          {l.kind === 'plan' && <Focuses plan={plan} d={d} />}
          {l.kind === 'ops' && <Others d={d} plan={plan} />}
          {next && <div className="cardfoot" style={{ justifyContent: 'flex-end' }}><Btn small onClick={() => onAt(next.id)}>다음 서류: {next.name}<Pix a="left" style={{ transform: 'scaleX(-1)' }} /></Btn></div>}
        </div></Sheaf>
      </div>
    </>
  )
}

/* ───────── 지난달 ───────── */
/** 결산에서 먼저 보일 일. 숫자가 작을수록 위에 온다. */
const FIRST: Record<string, number> = { board: 1, stand: 0, standCall: 0, standWon: 0, duelWon: 0, duelLost: 0, raceWon: 0, raceLost: 0, rope: 1, relicSet: 1, stormOut: 1, relic: 2, haggleLost: 1, haggled: 2, ult: 2, offerHeld: 1, insolvent: 0, crisis: 0, crisisStill: 0, crisisOver: 0, quit: 0, scouted: 0, windDown: 0, scammed: 0, scamSeen: 1, netWon: 1, netMissed: 2, scamGone: 2, moved: 2, moveBroken: 2, walkin: 4, betWon: 1, betLost: 1, betMissed: 2, betDodged: 2, starNo: 1, scoutStay: 1, hrPromote: 2, incident: 1, quitWarn: 2, canceled: 1, release: 1, beta: 1, loanOk: 1, loanNo: 1, bridge: 1, factoring: 1, termIn: 1, pitchNo: 1, grantOk: 1, grantNo: 1, firstPaid: 1, payDelay: 1, claimNo: 1, hired: 2, accepted: 2, rework: 2, synergy: 3, maintain: 3, maintainEnd: 3 }
const SAME = ['offerHeld', 'moved', 'quitWarn', 'late', 'payDelay', 'leadLost', 'dealLost', 'offerExpired', 'declined', 'signed', 'offer', 'accepted', 'delivered', 'maintain', 'maintainEnd', 'repeatLead', 'advanceNo', 'advanceWon', 'sideSigned']
const TONE_ART: Record<string, ArtId> = { good: 'ok', bad: 'no', warn: 'warn', info: 'note' }
function LastMonth({ d }: { d: Derived }) {
  const { app, set } = useApp()
  const g = app.game!, s = g.state, n = Math.max(1, Math.min(app.printed || 1, s.turn))
  const cal = calendar(s.turn), span = s.months.slice(-n), last = span[span.length - 1]
  const [all, setAll] = useState(false)
  const sum = useMemo(() => {
    const rows = s.ledger.filter(r => r.month > s.turn - n), t = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0)
    const wage = t(r => (['wage', 'founder', 'burden'].includes(r.category) ? r.out : 0)), fund = t(r => (['loan', 'invest', 'grant', 'rescue'].includes(r.category) ? r.in : 0))
    return { in: t(r => r.in) - fund, fund, wage, rest: t(r => r.out) - wage }
  }, [s, n])
  // 압축 속도에서 답하지 않아 기본값으로 처리된 사건
  const auto = s.log.filter(l => l.kind === 'event' && l.month > s.turn - n && byDefault(g.run, l.month, String(l.p.id)))
  // 내가 고르지 않았는데 방침대로 서명된 계약. 가장 큰돈이 걸린 일이라 맨 위에 적는다.
  const signed = s.log.filter(l => l.kind === 'signed' && l.month > s.turn - n && l.ref && !l.p.title && !l.ref.startsWith('X') && (g.run.plans[l.month - 1]?.auto || !g.run.plans[l.month - 1]?.offers?.[l.ref]))
  const logs = s.log.filter(l => l.month > s.turn - n && !['event', 'paid', 'end', 'posted', 'hrBonus', 'hrTrain'].includes(l.kind))
  // 같은 일은 한 줄로 묶고, 사람과 위기를 지체금보다 먼저 보여 준다
  const rows = useMemo(() => {
    const g: { l: (typeof logs)[number]; n: number }[] = []
    for (const l of logs) { const x = SAME.includes(l.kind) ? g.find(q => q.l.kind === l.kind) : undefined; if (x) x.n++; else g.push({ l, n: 1 }) }
    return g.sort((a, b) => (FIRST[a.l.kind] ?? 4) - (FIRST[b.l.kind] ?? 4) || a.l.id - b.l.id)
  }, [s, n]) // eslint-disable-line react-hooks/exhaustive-deps
  const show = all ? logs.map(l => ({ l, n: 1 })) : rows.slice(0, 4), hidden = logs.length - show.reduce((a, x) => a + x.n, 0)
  // 화면이 다시 그려져도 인쇄가 처음부터 되풀이되지 않게, 부품이 아니라 줄을 돌려주는 함수로 둔다
  const row = (i: number, name: string, v: string, art?: ArtId, tone?: string, tot?: boolean) => <div key={name} className={cx('ln', tot && 'tot', tone)} role="row" style={{ '--i': i } as React.CSSProperties}><span role="cell" className="row" style={{ gap: 8 }}>{art && <Pix a={art} s={1.5} />}{name}</span><span role="cell">{v}</span></div>
  return (
    <section className="pair">
      <div key={s.turn} className={cx('bank report', app.prefs.motion && app.printed > 0 && 'print')} role="table" aria-label="지난달 통장 요약">
        <div className="hd" role="row"><span role="columnheader">{n > 1 ? `지난 ${n}개월 통장` : `${cal.month}월 통장`}</span><span role="columnheader">만원</span></div>
        {([['지난달에서 넘어온 돈', num(span[0].opening), 'box', undefined], ['고객에게서 들어온 돈', sum.in ? `+${num(sum.in)}` : '0', 'coin', 'in'], ...(sum.fund ? [['빌리거나 구해 온 돈', `+${num(sum.fund)}`, 'gem', 'in']] : []), ['급여', sum.wage ? `−${num(sum.wage)}` : '0', 'bag', 'out'], ['그 밖에 나간 돈', sum.rest ? `−${num(sum.rest)}` : '0', 'plug', 'out']] as [string, string, ArtId, string | undefined][]).map((x, i) => row(i, x[0], x[1], x[2], x[3]))}
        {row(sum.fund ? 5 : 4, '남은 돈', num(last.closing), undefined, undefined, true)}
      </div>
      <div>
        <Short d={d} />
        {d.brief.warnings.filter(w => w.id === 'break' || w.id === 'breakHold').map((w, i) => <p key={i} className="note red" style={{ marginBottom: 10 }}>{warnText(w)}</p>)}
        {app.stop && app.stop !== 'year' && app.printed === n && <p className="note" style={{ marginBottom: 10 }}><b>{n === 1 ? '한 달 만에' : '두 달 만에'} 멈췄습니다.</b> {STOP_NAME[app.stop]}.</p>}
        {signed.length > 0 && <p className="note" style={{ marginBottom: 10 }}><b>방침대로 대신 서명한 계약 {signed.length}건.</b> 모두 {won(signed.reduce((a, l) => a + Number(l.p.amount), 0))}. {signed.slice(0, 3).map(l => `${l.p.client} ${wonShort(Number(l.p.amount))}`).join(', ')}{signed.length > 3 ? ` 밖에 ${signed.length - 3}건` : ''}. 방침은 ‘운영’에서 바꿉니다.</p>}
        {auto.length > 0 && <p className="note" style={{ marginBottom: 10 }}><b>기본값으로 처리한 일.</b> {auto.slice(0, 4).map(l => `${l.p.name}: ${l.p.choice}`).join(' / ')}{auto.length > 4 ? ` 밖에 ${auto.length - 4}건` : ''}</p>}
        {show.length > 0 && <ul className="log">{show.map(({ l, n: k }) => <li key={l.id} className={l.tone}><i aria-hidden="true"><Pix a={TONE_ART[l.tone] ?? 'note'} s={1.5} /></i><span>{n > 1 && <span className="tiny num">{l.month}개월차 </span>}{logText(l)}{k > 1 && <span className="tiny"> 같은 일이 {k - 1}건 더 있습니다.</span>}</span></li>)}</ul>}
        <div className="row wrap" style={{ gap: '0 18px' }}>
          {(all || logs.length > show.length) && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? '간단히 보기' : hidden > 0 ? `나머지 ${hidden}건` : '모두 펼쳐 보기'}</button>}
          <button type="button" className="link" onClick={() => set(a => ({ ...a, tab: 'ledger' }))}>한 줄씩 장부로 보기</button>
        </div>
        <News d={d} />
      </div>
    </section>
  )
}
function FirstDay({ d }: { d: Derived }) {
  const { app } = useApp()
  const s = app.game!.state
  return (
    <section>
      <h2>{won(s.config.capital)}의 첫날</h2>
      <p style={{ marginTop: 6 }}>이번 달에 나갈 돈은 {won(d.next.outs.reduce((a, x) => a + x.amount, 0))}입니다.</p>
      <p className="sub" style={{ marginTop: 6 }}>고객을 만나기 전까지는 누구도 돈을 내지 않습니다. 위쪽 색인표를 넘기며 이번 달 서류를 살펴보고, 아래 도장을 눌러 결재하세요.</p>
    </section>
  )
}
/** 정해진 입금과 지출만 보아도 곧 급여를 못 주는가 */
const shortAt = (d: Derived) => { const k = d.next.points.findIndex(p => p.base < 0); return k >= 0 && k < 2 && !d.brief.crisis ? k : -1 }
function Short({ d }: { d: Derived }) {
  const k = shortAt(d), review = useApp().app.game!.state.funding.loanReview
  const w = d.next.worst
  if (k < 0) return w && w.end < 0 && !d.brief.crisis ? <p className="note amber" style={{ margin: '4px 0 12px' }}><b>어긋나면 이번 달에 {won(-w.end)}이 모자랍니다.</b> {riskOf(d.next)} 그렇습니다.</p> : null
  return <p className="note red" style={{ margin: '4px 0 12px' }}><b>{k ? '다음 달' : '이번 달'} 급여일에 {won(-d.next.points[k].base)}이 모자랍니다.</b> 홍보비와 대표 급여는 ‘운영’에서 바로 줄일 수 있습니다. 선금 있는 계약을 먼저 받으세요. {review ? `신청한 대출은 ${review}개월차에 결과가 나옵니다.` : '대출은 결과가 두 달 뒤에 나옵니다.'}</p>
}
/** 경고, 이미 지나간 소식, 다음 달 조짐 */
function News({ d }: { d: Derived }) {
  const { app } = useApp()
  const s = app.game!.state, b = d.brief, stuck = blocker(d), cal = calendar(b.month)
  const short = shortAt(d) >= 0, quits = b.warnings.filter(w => w.id === 'quit')
  const quiet = !b.events.some(e => !e.noop) && !b.offers.length && !b.crisis && !b.release && !b.term && !b.hr && !b.move && !b.draft && !b.duel && !b.stand
  return (
    <div className="stack sm" style={{ marginTop: 12 }}>
      <StormNote d={d} />
      {quits.length > 1 && <p className="note amber only-small">{quitText(quits)}</p>}
      {b.warnings.filter(w => w.id !== 'break' && w.id !== 'breakHold' && (!short || w.id !== 'low') && (w.id !== 'quit' || quits.length < 2)).map((w, i) => <p key={i} className="note amber only-small">{warnText(w)}{w.id === 'low' && receivableOf(s) > 0 ? ` 아직 받지 못한 돈은 ${won(receivableOf(s))}입니다.` : ''}</p>)}
      {b.events.filter(e => e.noop).map(e => <p key={e.id} className="sub"><b>{e.def.name}.</b> {e.def.headline} {e.noop}</p>)}
      {b.signal && <p className="note"><b>다음 달 조짐.</b> {b.signal}</p>}
      {quiet && s.turn > 0 && !short && <p className="sub">{cal.month}월에는 꼭 답할 일이 없습니다. 하던 일을 이어 가거나 ‘작전’에서 방향을 바꿀 수 있습니다.</p>}
      {!short && <p className="note only-small"><b>지금 막히는 것.</b> {stuck.title}. {stuck.why}</p>}
      <div className="only-small stack sm"><RivalCard s={s} d={d} /><YearStrip s={s} /></div>
      {rulesNote(s.config) && <p className="tiny">{rulesNote(s.config)}</p>}
      <ul className="goals only-small">{goalsOf(s, 1, app.codex.badges).map(b => <li key={b.id}><span><Pix a={b.art} s={1.5} /></span><span><b>다음 목표: {b.name}</b><br />{b.todo}</span></li>)}</ul>
    </div>
  )
}

/* ───────── 지급 위기 ───────── */
function Crisis({ d, plan }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, owed = d.brief.crisis!.owed, on = plan.crisis ?? [], p = d.next, ar = receivableOf(s)
  // 구제책 하나하나가 이번 달 통장을 얼마나 바꾸는지 실제 결재와 같은 계산으로 견준다
  const { bare, gain } = useMemo(() => {
    const see = (crisis: CrisisAction[]) => previewMonth(s, { ...d.draft, crisis })
    const one = (k: CrisisAction) => { const off = on.filter(x => x !== k), b = see([...off, k]); return { v: b.end - see(off).end, sale: b.factoring } }
    return { bare: see([]), gain: { factoring: one('factoring'), bridge: one('bridge'), cut: one('cut') } }
  }, [s, plan]) // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (k: CrisisAction) => setPlan(set, q => ({ crisis: (q.crisis ?? []).includes(k) ? (q.crisis ?? []).filter(x => x !== k) : [...(q.crisis ?? []), k] }))
  const w = windDownEstimate(plan.windDown ? s : p.after), gap = Math.max(0, -bare.end), sale = gain.factoring.sale
  const slow = p.worst && p.worst.fate !== 'ok' && p.worst.fate !== p.fate ? ` 하지만 ${riskOf(p)} ${p.worst.fate === 'closed' ? `${won(-p.worst.end)}이 모자라 회사가 문을 닫습니다` : p.worst.fate === 'brink' ? `${won(-p.worst.end)}이 밀려 다음 달에 마지막 승부를 봐야 합니다` : `${won(-p.worst.end)}이 다시 밀립니다`}.` : ''
  const more = p.end < 0 && shakyOf(p) ? ` ${riskOf(p)} 모자라는 돈은 ${won(-p.worst!.end)}이 됩니다.` : ''
  const fate = p.fate === 'ok' ? { a: slow ? 'warn' as const : 'ok' as const, bad: false, t: `${slow ? (shakyOf(p) ? '어긋나는 일이 없으면' : '고객이 제때 주면') : '이대로 결재하면'} 밀린 돈을 모두 갚고 ${won(p.end)}이 남습니다.${slow}` }
    : p.fate === 'crisis' ? { a: 'warn' as const, bad: true, t: `밀린 돈은 갚지만 이번 달 지급 ${won(-p.end)}이 다시 밀립니다. 위기가 이어집니다.${slow || more}` }
    : p.fate === 'brink' ? { a: 'no' as const, bad: true, t: `밀린 돈을 다 갚지 못하고 ${won(-p.end)}이 모자랍니다. 이대로 결재하면 다음 달에 마지막 승부를 봐야 합니다.${slow || more}` }
    : { a: 'no' as const, bad: true, t: `${won(-p.end)}이 모자랍니다. 이대로 결재하면 회사가 문을 닫습니다.${more}` }
  const plus = (v: number) => (v > 0 ? [{ text: `+${wonShort(v)}`, tone: 'good' as const }] : [])
  return (
    <section>
      <div className={cx('note verdict', fate.bad ? 'red' : slow && 'amber')}><Pix a={fate.bad ? 'siren' : fate.a} s={2} /><div><h2 className="h3">지급하지 못한 돈 {won(owed)}</h2><p aria-live="polite">{fate.t}</p></div></div>
      <div className="pair">
        <div>
          <Switch on={on.includes('factoring')} off={!sale} onChange={() => flip('factoring')} title="받을 돈을 미리 현금으로" tag={plus(gain.factoring.v)} desc={sale ? `아직 못 받은 ${won(sale.sum)}을 수수료 12%를 떼고 넘깁니다.` : '지금 넘길 수 있는 잔금이 없습니다.'} />
          <Switch on={on.includes('bridge')} off={!!s.flags.bridge} onChange={() => flip('bridge')} title="긴급 운영자금 빌리기" tag={plus(gain.bridge.v)} desc={s.flags.bridge ? '한 판에 한 번입니다. 이미 썼습니다.' : `한 판에 한 번. 연 ${COEF.bridge.rate * 100}%, 석 달 뒤부터 갚습니다.`} />
          <Switch on={on.includes('cut')} onChange={() => flip('cut')} title="홍보와 도구 줄이기" tag={plus(gain.cut.v)} desc="홍보비 0원, 대표 급여 150만원까지, 여섯 달 동안 클라우드 −30%. 모두의 의욕이 3 떨어집니다." />
        </div>
        <div>
          <MonthSum p={p} limit={4} />
          <p className="tiny" style={{ marginTop: 6 }}>{ar <= 0 ? '받을 돈이 남아 있지 않습니다. 빌리거나 줄이거나 멈춰야 합니다.' : ar >= gap ? `받을 돈이 ${won(ar)} 있습니다. 돈이 없어서가 아니라 늦게 들어와서 생긴 위기입니다.` : `받을 돈 ${won(ar)}만으로는 이번 달을 넘길 수 없습니다.`} 밀린 돈은 이번 달 안에 갚아야 합니다. 새로 또 밀리더라도, 밀린 돈이 줄고 있으면 넉 달까지는 버틸 수 있습니다. 서버 장애처럼 갑자기 터지는 일은 셈에 넣지 않았습니다.</p>
          {w.net >= 0 && <p className="note" style={{ marginTop: 8 }}>이번 달을 마치고 정리하면 갚을 돈을 모두 갚고 {won(w.net)}이 남습니다. 정리하기는 ‘운영’ 서류에 있습니다.</p>}
        </div>
      </div>
    </section>
  )
}

/* ───────── 사건 ───────── */
/** 대표 자신의 이야기일 때 바꿔 쓰는 말 */
const MINE: [string, string][] = [
  ['{who}님의 답장이 새벽 3시에 온다', '요즘 나는 새벽 3시에 답장을 보낸다'], ['{who}님이 사흘째 점심을 거른다', '사흘째 점심을 걸렀다'], ['{who}님 책상에', '내 책상에'], ['{who}님이 회의에서 같은 말을 두 번 한다', '회의에서 같은 말을 두 번 했다고 한다'],
  ['쉬게 하고', '쉬고'], ['떠날 위험이 커집니다', '다음 달이 더 힘들어집니다'],
]
export const fillEvent = (t: string, e: Pick<EventInstance, 'who' | 'whoName' | 'price'>) => (e.who === 'founder' ? MINE.reduce((a, [x, y]) => a.replace(x, y), t) : t).replace('{who}님', `${e.whoName ?? '팀원'}님`).replace('{who}', e.whoName ?? '팀원').replace('{price}', won(e.price ?? 0))
/** 사건을 전하는 사람 */
const SPEAKER: Record<string, NpcId> = {
  E01: 'cloud', E02: 'cloud', E03: 'rival', E04: 'cloud', E05: 'bank', E06: 'bank', E07: 'vc', E08: 'vc', E09: 'rival', E10: 'gov', E11: 'gov', E12: 'inspect', E13: 'client', E14: 'inspect', E15: 'news', E16: 'client', E17: 'client', E18: 'inspect', E19: 'client',
  C10: 'client', C13: 'client', B10: 'inspect', B11: 'cloud', B12: 'rival', B14: 'news', M1: 'card', M2: 'card', M3: 'card', M4: 'card', M5: 'card', E37: 'news', E40: 'client', E42: 'client', E43: 'client',
  C02: 'client', C03: 'cloud', C05: 'rival', C09: 'client', B02: 'rival', B03: 'cloud', B04: 'client', B05: 'news', B06: 'bank', B09: 'inspect',
  E20: 'bank', E21: 'news', E22: 'news', E23: 'client', E24: 'client', E31: 'client', E32: 'gov', E33: 'gov', E34: 'news', E35: 'inspect', E36: 'buyer',
}
function EventCard({ e, d, plan, missing }: { e: EventInstance; d: Derived; plan: MonthPlan; missing: boolean }) {
  const { app, set, go } = useApp()
  const s = app.game!.state, cal = calendar(d.brief.month), goal = e.def.wave ? waveOf(s) : null, pick = plan.events?.[e.id], paper = e.def.scope === 'external', fast = app.game!.pace === 'fast', def = e.def.choices.find(c => c.id === e.def.def)
  return (
    <article id={`ev-${e.id}`}>
      <div className={paper ? 'masthead' : 'masthead in'}><span>{e.def.wave ? `${calendar(d.brief.month).year}년의 파도, ${e.def.name}` : paper ? `${e.def.desk ?? NPC_NAME.news}(가상)` : `${e.def.name}, 대표 결재`}</span><span className="num">{cal.year}년 {cal.month}월</span></div>
      <h2 className="sr">{fillEvent(e.def.headline, e)}</h2>
      <div className={goal ? 'pair' : undefined}>
        <div><p>{fillEvent(e.def.body, e)}</p>{e.def.impact.length > 0 && <Tags list={effectTags(e.def.impact)} />}</div>
        {goal && <p className="note goal"><Pix a="flag" /><span><b>올해의 목표.</b> {goal.goal ? <>작년에 남긴 <b className="num">{wonFit(goal.goal)}</b>만큼 올해도 남기면</> : '한 해 동안 받은 돈이 쓴 돈보다 많으면'} 파도를 넘습니다.</span></p>}
      </div>
      <div style={{ marginTop: 12 }}>
        <Options cols label={e.def.name} value={pick} onPick={v => setPlan(set, p => ({ events: { ...p.events, [e.id]: v } }))} list={e.def.choices.map(c => ({ id: c.id, title: fillEvent(c.label, e), desc: fillEvent(c.trade, e), tags: effectTags(c.effects, moreOf(d.odds.s, d.odds.m, d.odds.b)), foot: c.bet ? <Stake c={c} d={d} s={s} /> : undefined }))} />
      </div>
      <p className="tiny" style={{ marginTop: 10 }}>{missing ? '하나를 골라야 결재할 수 있습니다. ' : fast && !pick && def ? `고르지 않으면 ‘${fillEvent(def.label, e)}’${particle(def.label, '으로/로')} 처리합니다. ` : ''}가상 사건입니다. <button type="button" className="inlink" onClick={() => go('sources')}>참고 자료 {e.def.ref}</button></p>
    </article>
  )
}

/* ───────── 계약 제안 ───────── */
/** 이번 달에 서명하기로 한 다른 제안까지 일감으로 친 상태 */
const booked = (s: GameState, d: Derived, plan: MonthPlan, offers: MonthPlan['offers'], skip?: string): GameState => ({
  ...s, contracts: s.contracts.map(c => {
    const x = offers?.[c.id]
    if (c.stage !== 'offer' || !x || x === 'decline' || c.id === skip || goneAlready(s, c, plan)) return c
    const k = { ...c, stage: 'signed' as const, buildNeed: c.buildNeed * (x === 'descope' ? 0.68 : 1), deliverNeed: c.deliverNeed * (x === 'descope' ? 0.74 : 1) }
    applyReuse(k, s, d.bonus)
    return k
  }),
})
/** 제안이 여럿인 달. 한 장에서 견주고, 여력만큼만 고른다. */
function Offers({ d, plan }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, list = d.brief.offers, rule = plan.autoSign ?? s.policies.autoSign, [open, setOpen] = useState<string | null>(null)
  const put = (offers: Record<string, OfferDecision>) => setPlan(set, q => ({ offers: { ...q.offers, ...offers } }))
  const work = (c: Contract) => { const k = { ...c }; applyReuse(k, s, d.bonus); return k.buildNeed + k.deliverNeed }
  const load = (o: MonthPlan['offers']) => capacityLoad(booked(s, d, plan, o), d.m).months
  // 노력 1점에 돈을 많이 주는 일부터 석 달치가 찰 때까지
  const fill = () => {
    const o: Record<string, OfferDecision> = Object.fromEntries(list.map(c => [c.id, 'decline' as const]))
    for (const c of list.slice().sort((a, b) => b.amount / work(b) - a.amount / work(a))) { const t = { ...o, [c.id]: 'sign' as const }; if (load(t) <= 3) o[c.id] = 'sign' }
    put(o)
  }
  const sum = list.filter(c => plan.offers?.[c.id] && plan.offers[c.id] !== 'decline' && !goneAlready(s, c, plan)), one = list.find(c => c.id === open), now = load(plan.offers)
  return (
    <section>
      <div className="row between wrap" style={{ gap: '4px 12px' }}><h2>제안 {list.length}건</h2><span className="row" style={{ gap: 6 }}><Btn small onClick={fill}>여력만큼 맡기</Btn><Btn small onClick={() => put(Object.fromEntries(list.map(c => [c.id, 'decline' as const])))}>모두 거절</Btn></span></div>
      <p className={cx('note', now > 3 && 'amber')} style={{ marginTop: 8 }} aria-live="polite">{sum.length ? `${sum.length}건을 받으면` : '지금'} 쌓인 일감은 <b className="num">{now.toFixed(1)}개월치</b>입니다.{now > 3 ? ' 석 달치를 넘기면 납기가 밀리기 쉽습니다.' : ''}{d.next.end < 0 ? ` 이번 달 급여일에 ${won(-d.next.end)}이 모자랍니다.` : ''}</p>
      {rule !== 'ask' && <p className="tiny" style={{ marginTop: 6 }}>고르지 않은 제안은 방침대로 처리합니다: {AUTO.find(x => x.id === rule)?.name ?? '모두 서명'}. 방침은 ‘운영’에서 바꿉니다.</p>}
      <ul className="deals">
        {list.map(c => (
          <li key={c.id}>
            <div className="row between" style={{ alignItems: 'flex-start' }}><span><b>{c.title}</b><br /><span className="tiny">{c.client}{c.kind === 'repeat' ? ', 다시 찾아온 고객' : ''}</span></span><b className="num" style={{ whiteSpace: 'nowrap' }}>{goneAlready(s, c, plan) ? '떠남' : won(Math.round((c.amount * (1 + haggleUp(plan.haggle?.[c.id] ?? 0))) / 10) * 10)}</b></div>
            <p className="tiny num">{c.advancePct ? `선금 ${c.advancePct}%` : '선금 없음'}, 일감 {work(c).toFixed(1)}점, 잔금은 검수 뒤 {c.payLag}개월. <button type="button" className="inlink" onClick={() => setOpen(c.id)}>자세히</button></p>
            {d.brief.bold && <Haggle c={c} plan={plan} small />}
            {!goneAlready(s, c, plan) && <Seg label={`${c.client} 제안에 대한 답`} value={plan.offers?.[c.id]} onPick={v => put({ [c.id]: v as OfferDecision })} list={[{ id: 'sign', name: '서명' }, { id: 'advance', name: '선금 요구' }, { id: 'descope', name: '줄여서' }, { id: 'decline', name: '거절' }]} />}
          </li>
        ))}
      </ul>
      {one && <Sheet title="계약 제안" onClose={() => setOpen(null)}><Offer c={one} d={d} plan={plan} /></Sheet>}
    </section>
  )
}
function Offer({ c, d, plan }: { c: Contract } & P) {
  const { app, set } = useApp()
  const s = app.game!.state, t = d.brief.month
  const k = { ...c }, up = 1 + haggleUp(plan.haggle?.[c.id] ?? 0), price = Math.round((c.amount * up) / 10) * 10, gone = goneAlready(s, c, plan)
  applyReuse(k, s, d.bonus)
  const due = planDue(k, t), a = acceptChance(s, c, d.m, d.bonus, t), p = advanceChance(d.odds.s, d.odds.m, d.odds.b), walk = walkChance(d.odds.s, d.odds.m, d.odds.b), adv = Math.round((price * c.advancePct) / 100)
  const direct = Math.round(c.amount * c.directRate), pick = plan.offers?.[c.id], load = capacityLoad(booked(s, d, plan, plan.offers, c.id), d.m).months, full = capacityLoad(booked(s, d, plan, { ...plan.offers, [c.id]: pick && pick !== 'decline' ? pick : 'sign' }), d.m).months
  // 서명한 달부터 직접비가 나간다. 고르기 전에 이번 달 통장이 얼마나 달라지는지 보여 준다.
  const see = useMemo(() => {
    const end = (x: OfferDecision) => previewMonth(s, { ...d.draft, offers: { ...plan.offers, [c.id]: x } }).end, no = end('decline')
    return { no, sign: end('sign'), advance: end('advance'), descope: end('descope') }
  }, [s, plan, c.id])
  const now = (v: number) => (v - see.no < 0 ? [{ text: `이번 달 −${wonShort(see.no - v)}`, tone: 'bad' as const }] : [])
  const want = pick && pick !== 'decline' ? see[pick] : see.sign, first = see.no - (pick && pick !== 'decline' ? see[pick] : see.sign)
  return (
    <article>
      <div className="offerhd">
        <div><p className="tiny">{c.client}{c.kind === 'repeat' ? ' (다시 찾아온 고객)' : ''}</p><h2>{c.title}</h2></div>
        <p className={cx('price num', up > 1 && 'up')} key={price}><Pix a="coin" />{gone ? '없음' : won(price)}</p>
        {d.brief.bold && <Haggle c={c} plan={plan} />}
      </div>
      {want < 0 && see.no >= 0 && pick !== 'decline' && !gone && <p className="note red" style={{ marginBottom: 10 }}>서명하면 이번 달 급여일에 {won(-want)}이 모자랍니다. 일을 시작하는 비용이 먼저 나가기 때문입니다.</p>}
      {full > 2.5 && !gone && <p className="note amber" style={{ marginBottom: 10 }}>받아 둔 일이 {load.toFixed(1)}개월치입니다. 이 계약까지 받으면 {full.toFixed(1)}개월치가 되어 납기가 밀릴 수 있습니다.</p>}
      <div className="pair">
        <div>
          <dl className="kv num">
            <dt>선금</dt><dd>{adv ? `${c.advancePct}%, ${won(adv)} (${t + 1}개월차)` : '없음'}</dd>
            <dt>잔금</dt><dd>검수 뒤 {c.payLag}개월</dd>
            <dt>일감</dt><dd>{(k.buildNeed + k.deliverNeed).toFixed(1)}점, 납기 {due}개월차</dd>
            <dt>납품 직접비</dt><dd>모두 약 {won(direct)}</dd>
            <dt>시험 기준</dt><dd style={{ color: a.qaGap > 0 ? 'var(--stamp)' : undefined }}>{Math.round(a.needQa)} 이상, 지금 {Math.floor(d.m.qaCov)}</dd>
            <dt>보안 기준</dt><dd style={{ color: a.secGap > 0 ? 'var(--stamp)' : undefined }}>{Math.round(a.needSec)} 이상, 지금 {Math.floor(s.product.secure)}</dd>
          </dl>
          {(a.qaGap > 0 || a.secGap > 0) && <p className="tiny" style={{ marginTop: 6 }}>{a.blocked ? '보안 기준에 닿기 전에는 검수를 통과할 수 없습니다.' : '지금 수준이면 검수가 한 번쯤 보류될 수 있습니다.'} 납품 전까지 채우면 됩니다.</p>}
        </div>
        <div>
          {gone ? <p className="sub">이 제안에는 더 답할 것이 없습니다. 다음 고객을 기다립니다.</p> : <><Options<OfferDecision> quad label={`${c.client} 제안에 대한 답`} value={pick} onPick={v => setPlan(set, q => ({ offers: { ...q.offers, [c.id]: v } }))}
            list={[
              { id: 'sign', title: '서명', desc: '제시 조건 그대로', tags: now(see.sign) },
              { id: 'advance', title: `선금 ${Math.min(60, c.advancePct + 30)}% 요구`, desc: `성공 ${Math.round(p * 100)}%, 떠남 ${Math.max(1, Math.round(walk * 100))}%`, tags: now(see.advance) },
              { id: 'descope', title: '범위 줄여 서명', desc: won(Math.round((price * 0.82) / 10) * 10), tags: now(see.descope) },
              { id: 'decline', title: '거절', desc: '다음 기회에' },
            ]} />
          <p className="sub" style={{ marginTop: 8 }} aria-live="polite">{pick ? { sign: `서명만으로 들어오는 돈은 없습니다.${first > 0 ? ` 일을 시작하는 비용 ${won(first)}이 이번 달에 먼저 나갑니다.` : ''}${adv ? ' 선금은 다음 달 초에 들어옵니다.' : ''}`, advance: '받아 주면 금액을 3% 깎고 선금을 먼저 받습니다. 거절당하면 원래 조건으로 계약하지만, 적힌 확률만큼은 고객이 아예 떠납니다.', descope: '일감이 30%쯤 줄고 납기가 빨라집니다.', decline: '할 수 없는 일을 받지 않는 것도 결정입니다.' }[pick] : c.tries >= 1 ? '이번 달에 답하지 않으면 다른 곳과 계약합니다.' : '답하지 않으면 한 달 더 기다려 줍니다.'}</p></>}
        </div>
      </div>
    </article>
  )
}

/* ───────── 투자·출시·급여 ───────── */
function Term({ d, plan }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, o = d.brief.term!, me = s.cap.find(h => h.id === 'founder')?.bp ?? 10000
  return (
    <section>
      <p className="tiny">{o.name}, 투자 조건 제안(가상)</p><h2>{won(o.amount)}을 넣겠습니다</h2>
      <div className="pair" style={{ marginTop: 10 }}>
      <dl className="kv num"><dt>투자 전 가치</dt><dd>{won(o.pre)}</dd><dt>투자 후 가치</dt><dd>{won(o.pre + o.amount)}</dd><dt>투자자 지분</dt><dd>{(o.investorBp / 100).toFixed(1)}%</dd><dt>대표 지분</dt><dd>{(me / 100).toFixed(1)}% → {((me * (10000 - o.investorBp)) / 1000000).toFixed(1)}%</dd></dl>
      <Options label="투자 제안에 대한 답" value={plan.term} onPick={v => setPlan(set, () => ({ term: v }))} list={[{ id: 'accept', title: '받아들인다', desc: `돈은 ${d.brief.month + COEF.vc.close}개월차에 들어옵니다. 그 전까지 통장은 그대로입니다.` }, { id: 'decline', title: '거절한다', desc: '열 달 동안 새 투자 이야기를 꺼내기 어렵습니다.' }]} />
      </div>
      <p className="tiny" style={{ marginTop: 8 }}>{plan.term ? '' : '이번 달까지 답하지 않으면 제안이 사라집니다.'} 투자금은 매출이 아닙니다.</p>
    </section>
  )
}
function Release({ d, plan }: P) {
  const { set } = useApp()
  const r = d.brief.release!
  return (
    <section>
      <h2 className="row"><Pix a="plane" />제품을 내놓을까요</h2>
      <p className="sub" style={{ marginBottom: 8 }}>{r.ready ? '네 가지 기준을 모두 채웠습니다.' : '아직 기준에 못 미치지만, 아는 고객에게만 먼저 열 수 있습니다.'}</p>
      <div className="pair">
        <div>{r.items.map(i => <Meter key={i.key} name={i.label} value={i.now} mark={i.need} ok={i.ok} text={`${i.ok ? '○ ' : ''}${i.now}/${i.need}`} />)}</div>
        <Options label="출시 결정" value={plan.release} onPick={v => setPlan(set, () => ({ release: v }))} list={[
          r.ready ? { id: 'launch', title: '출시한다', desc: '문의가 늘고 큰 계약이 옵니다. 그날부터 장애도 우리 책임입니다.' } : { id: 'beta', title: '아는 고객에게만 연다', desc: '문의가 조금 늘지만 넉 달 동안 장애 위험이 60% 큽니다.' },
          { id: 'hold', title: '더 다듬는다', desc: r.ready ? '시험하고 고칠 시간을 법니다. 급여일은 그대로 옵니다.' : '네 가지를 모두 채우면 제대로 출시할 수 있습니다. 급여일은 그대로 옵니다.' },
        ]} />
      </div>
    </section>
  )
}
/* ───────── 이번 달의 힘 ───────── */
const FOCUS: { id: Focus; name: string; desc: string; art: ArtId }[] = [
  { id: 'none', name: '고르게', desc: '배분한 역할대로 일합니다.', art: 'star' },
  { id: 'interview', name: '고객 인터뷰', desc: '고객 근거가 두 배 가까이 빨리 쌓입니다.', art: 'note' },
  { id: 'quality', name: '품질', desc: '시험을 30% 더 하고 개발은 10% 느려집니다.', art: 'check' },
  { id: 'sales', name: '영업', desc: '문의 20%, 계약 확률 3%p가 늘고 개발은 5% 느려집니다.', art: 'phone' },
  { id: 'docs', name: '문서', desc: '문서화가 빨리 오르고 개발은 5% 느려집니다.', art: 'docs' },
  { id: 'ship', name: '속도', desc: '개발이 12% 빨라지고 시험과 범위 정리가 소홀해집니다.', art: 'bolt' },
]
const MODE: { id: WorkMode; name: string; desc: string }[] = [
  { id: 'normal', name: '평소대로', desc: '쌓인 피로가 조금씩 풀립니다.' },
  { id: 'crunch', name: '몰아서', desc: '일을 15% 더 하고 피로가 18 쌓입니다. 결함도 늘어납니다. 이번 달만 적용됩니다.' },
  { id: 'rest', name: '쉬어 가기', desc: '일을 15% 덜 하고 피로를 20 덜어 냅니다. 이번 달만 적용됩니다.' },
]
function Focuses({ plan, d }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, f = plan.focus ?? s.policies.focus, w = plan.workMode ?? 'normal'
  const tired = [s.founder, ...s.staff].filter(p => p.fatigue > 45).length
  return (
    <section>
      <h2 className="hd2">이번 달 힘을 줄 곳</h2>
      <div className="tiles" role="group" aria-label="집중할 일">{FOCUS.map(o => <button key={o.id} type="button" className="tile" aria-pressed={f === o.id} onClick={() => setPlan(set, () => ({ focus: o.id }))}><Pix a={o.art} />{o.name}</button>)}</div>
      <p className="sub" style={{ marginTop: 8 }}>{FOCUS.find(x => x.id === f)!.desc} 바꿀 때까지 이어집니다.</p>
      <h2 className="hd2" style={{ marginTop: 16 }}>일하는 방식</h2>
      <Seg label="일하는 방식" value={w} onPick={v => setPlan(set, () => ({ workMode: v }))} list={MODE} />
      <p className="sub" style={{ marginTop: 8 }}>{MODE.find(x => x.id === w)!.desc}{tired > 0 && w !== 'rest' ? ` 지친 사람이 ${tired}명 있습니다.` : ''}</p>
      <p className="tiny" style={{ marginTop: 8 }}>개발력 {d.m.power.build.toFixed(1)}점, 시험 충족률 {Math.floor(d.m.qaCov)}%.</p>
    </section>
  )
}

/* ───────── 다른 결정 ───────── */
export const PIVOT: Record<PivotId, { name: string; desc: string }> = {
  onboarding: { name: '구독에 유상 도입 지원을 붙인다', desc: '유료 고객 가운데 회사 고객의 도입 계약 문의가 생깁니다.' },
  module: { name: '납품하던 것을 공통 제품으로 만든다', desc: '다음 계약의 개발량이 줄고 유지관리 계약이 늘어납니다.' },
  audit: { name: '권한·감사 묶음을 따로 판다', desc: '단가가 14%, 계약 확률이 5%p 오릅니다.' },
  poc: { name: '교육·진단을 유상 검증으로 잇는다', desc: '보조 상품을 끝낼 때마다 본 계약 문의가 더 생깁니다.' },
  license: { name: '검증 기술을 라이선스로 판다', desc: '매달 받는 돈이 45% 늘어납니다.' },
}
const AUTO: { id: AutoSign; name: string }[] = [{ id: 'ask', name: '직접 답한다' }, { id: 'capacity', name: '여력이 있으면 서명' }, { id: 'none', name: '모두 거절' }]
function Others({ d, plan }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, b = d.brief, saas = sectorOf(s.sector).saas
  const [bye, setBye] = useState(false)
  // 이번 달을 평소처럼 마친 뒤에 정리한다. 결재하면 여기 적힌 돈이 그대로 통장에 찍힌다.
  const w = useMemo(() => windDownEstimate(previewMonth(s, { ...d.draft, windDown: undefined }).after), [s, plan])
  const Row = ({ title, children }: { title: string; children: ReactNode }) => <div className="sec"><h2 className="h3 hd2">{title}</h2>{children}</div>
  const on = [plan.priority, plan.side, plan.ad, plan.founderPay, plan.autoSign, plan.price, plan.applyLoan, plan.pitch, plan.pivot, plan.windDown].filter(x => x !== undefined && x !== false).length
  return (
    <section>
      <h2 className="sr">회사 운영 방침</h2>{on > 0 && <p style={{ marginBottom: 10 }}><span className="tag good">이번 달에 {on}건 바꿈</span></p>}
      {Row({ title: '개발 시간의 순서', children: <><Seg label="개발 시간의 순서" value={plan.priority ?? s.policies.priority} onPick={v => setPlan(set, () => ({ priority: v }))} list={PRIORITY} /><p className="tiny" style={{ marginTop: 6 }}>{PRIORITY.find(p => p.id === (plan.priority ?? s.policies.priority))!.desc}</p></> })}
      {Row({ title: '보조 상품', children: <Chips label="보조 상품" value={plan.side ?? s.policies.side} onPick={v => setPlan(set, () => ({ side: v }))} list={SIDE} /> })}
      {Row({ title: '매달 홍보비', children: <Seg label="홍보비" value={plan.ad ?? s.policies.ad} onPick={v => setPlan(set, () => ({ ad: v }))} list={AD.map(v => ({ id: v, name: v ? `${v}만` : '없음' }))} /> })}
      {saas && Row({ title: '구독 가격', children: <><Seg label="구독 가격" value={plan.price ?? s.saas.price} onPick={v => setPlan(set, () => ({ price: v }))} list={saas.priceTiers.map(v => ({ id: v, name: `월 ${v}만` }))} /><p className="tiny" style={{ marginTop: 6 }}>비쌀수록 결제하는 사람이 줄고 조금 더 떠납니다. 고객 한 명의 원가는 월 {saas.unitCost}만원 안팎입니다.</p></> })}
      {Row({ title: '대표 급여', children: <Seg label="대표 급여" value={plan.founderPay ?? s.policies.founderPay} onPick={v => setPlan(set, () => ({ founderPay: v }))} list={PAY.map(v => ({ id: v, name: v ? `${v}만` : '없음' }))} /> })}
      {Row({ title: '계약 제안이 오면', children: <><Chips label="계약 제안 처리" value={plan.autoSign ?? s.policies.autoSign} onPick={v => setPlan(set, () => ({ autoSign: v }))} list={AUTO} />{(plan.autoSign ?? s.policies.autoSign) === 'capacity' && <p className="tiny" style={{ marginTop: 6 }}>일감이 다섯 달치를 넘지 않고, 먼저 나갈 돈을 빼도 석 달 동안 급여를 줄 수 있을 때만 서명합니다. 아니면 남겨 두고 여쭤봅니다.</p>}</> })}
      {Row({ title: '정책자금 대출(가상)', children: b.loan ? <p className="sub">{b.loan}.</p> : <Switch on={!!plan.applyLoan} onChange={v => setPlan(set, () => ({ applyLoan: v }))} title="이번 달에 신청" desc={`심사 두 달, 금리는 돈이 나오는 달에 정해집니다(지금 연 ${(s.market.loanRate * 100).toFixed(1)}%). 지금 조건이면 붙을 확률은 ${Math.round(loanOdds(d.odds.s, d.odds.m.coverage.finance) * 100)}%이고, 문서화와 재무, 매출이 쌓일수록 오릅니다.`} /> })}
      {Row({ title: '투자 심사', children: b.pitch ? <p className="sub">{b.pitch}.</p> : <Switch on={!!plan.pitch} onChange={v => setPlan(set, () => ({ pitch: v }))} title="투자자를 만난다" desc={`두 달 뒤 결과가 나옵니다. 지금 조건이면 투자 제안을 받을 확률은 ${Math.round(pitchOdds(d.odds.s) * 100)}%이고, 고객과 성장 기록이 있을수록 오릅니다. 결과가 나와도 입금 전까지는 0원입니다.`} /> })}
      {Row({ title: '사업 전환', children: b.pivots.length ? <Options label="사업 전환" value={plan.pivot} onPick={v => setPlan(set, p => ({ pivot: p.pivot === v ? undefined : v }))} list={b.pivots.map(x => ({ id: x, title: PIVOT[x].name, desc: `${PIVOT[x].desc} 준비비 ${PIVOT_COST}만원, 두 달 동안 개발이 15% 느려집니다.` }))} /> : <p className="sub">{s.flags.pivoted ? `${s.flags.pivoted}개월차에 이미 방향을 바꿨습니다.` : '아직 바꿀 만한 기록이 쌓이지 않았습니다. 8개월차부터, 고객이나 공통 모듈이 생기면 열립니다.'}</p> })}
      {Row({ title: '회사 정리', children: <><p className="sub">{w.net >= 0 ? `이번 달을 마치고 갚을 돈을 모두 갚으면 ${won(w.net)}이 남습니다. 빚 없이 멈추는 것도 하나의 결말입니다.` : `모두 갚으려면 ${won(-w.net)}이 모자랍니다. 지금은 깨끗하게 정리할 수 없습니다.`}</p><div style={{ marginTop: 8 }}>{plan.windDown ? <Btn small onClick={() => setPlan(set, () => ({ windDown: undefined }))}>정리 취소</Btn> : <Btn small warn disabled={w.net < 0} onClick={() => setBye(true)}>회사 정리하기</Btn>}</div></> })}
      {bye && (
        <Sheet title="정말 여기서 멈출까요" onClose={() => setBye(false)}>
          <dl className="kv num"><dt>이번 달을 마친 통장</dt><dd>{won(w.cash)}</dd><dt>받을 돈(85%에 넘김)</dt><dd>+{won(w.receivable)}</dd><dt>팀 정산과 전환 지원</dt><dd>−{won(w.severance)}</dd><dt>빚과 밀린 돈, 돌려줄 선금</dt><dd>−{won(w.owed)}</dd><dt><b style={{ color: 'var(--ink)' }}>남는 돈</b></dt><dd><b>{won(w.net)}</b></dd></dl>
          <p className="sub" style={{ margin: '12px 0' }}>이번 달을 결재하면 회사가 끝납니다. 팀 정산과 빚은 그달 통장에서 모두 나갑니다. 입금이 늦어지면 남는 돈이 조금 달라질 수 있습니다.</p>
          <Btn warn wide onClick={() => { setPlan(set, () => ({ windDown: true })); setBye(false) }}>이번 달에 정리한다</Btn>
        </Sheet>
      )}
    </section>
  )
}
export { eventOf }
