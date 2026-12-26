import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  COEF, HR_PICKS, MOVE_MONTHS, ROLES, ROLE_NAMES, betOdds, calendar, capacityLoad, effectTags, eventOf, hookOf, isOld, isStormy, lastOf, leaveOf, moreOf, moveEffect, moveTo, resolveCandidate, seatMore, sectorOf, starOf, stormsOf, suggestHr, suggestMoves, teamMetrics, u, waveOf,
  type EventChoice, type EventInstance, type GameState, type HrItem, type HrPick, type MonthPlan, type MoveItem, type MovePick, type Role,
} from '../../../engine'
import { Btn, Options, Seg, Sheet, Tags, cx } from '../../components/common'
import { LEVEL_NAME, ResumeCard, ResumeDetail } from '../../components/Resume'
import { SHORT } from '../../components/RoleBoard'
import type { Derived } from '../../derive'
import { Face, Pix } from '../../pixel/Scenes'
import { lookOf } from '../../pixel/people'
import type { ArtId } from '../../pixel/art'
import { setPlan, useApp } from '../../store'
import { josa, num, won, wonFit } from '../../text'
import { fillEvent } from './Decide'
import { Flag } from './Storm'

type P = { d: Derived; plan: MonthPlan }


/** 걸어 보는 답: 성공 확률 막대, 통했을 때와 빗나갔을 때. 모임에서 만난 사람이면 확률은 단서로 짐작하게 한다. */
export function Stake({ c, d, s, met }: { c: EventChoice; d: Derived; s: GameState; met?: boolean }) {
  const b = c.bet!, p = Math.round(betOdds(b, d.odds.s, d.odds.m) * 100), by = b.by && { docs: '문서화', reputation: '평판', clarity: '범위 명확도', diff: '차별화', care: '고객 충족률', finance: '재무 충족률' }[b.by.stat]
  if (met) return (
    <span className="stake">
      <span className="ends"><span>진짜면</span><Tags list={effectTags(b.win)} /></span>
      <span className="ends"><span>사기면</span>{c.id === 'trust' ? <span className="tiny">보낸 돈이 사라집니다</span> : <Tags list={effectTags(b.lose)} />}</span>
    </span>
  )
  return (
    <span className="stake">
      <span className="odds num"><span className="bar" aria-hidden="true"><i style={{ width: `${p}%` }} /></span><b>성공 {p}%</b></span>
      <span className="tiny num">{b.due === 1 ? '다음 달' : `${b.due}개월 뒤`} 결과{by ? `, ${josa(by, '이/가')} 높을수록 유리` : ''}</span>
      <span className="ends"><span>통하면</span>{b.win.length ? <Tags list={effectTags(b.win)} /> : <span className="tiny">더 낼 것이 없습니다</span>}</span>
      <span className="ends"><span>빗나가면</span>{b.lose.length ? <Tags list={effectTags(b.lose)} /> : <span className="tiny">쓴 것만 잃습니다</span>}</span>
    </span>
  )
}
/** 공동구매가 우리에게 남는 장사인지 셈해 본 값 */
function savingOf(s: GameState): number {
  const m = s.months.slice(-3), n = Math.max(1, m.length), saas = sectorOf(s.sector).model === 'saas'
  const spent = saas ? s.ledger.filter(r => r.category === 'model' && r.month > s.turn - 3).reduce((a, r) => a + r.out, 0) : m.reduce((a, x) => a + x.directCost, 0)
  return Math.round(((spent / n) * 12 * (saas ? 0.25 : 0.14)) / 10) * 10
}

/** 갑자기 치고 들어온 기회와 악재 */
export function FlashCard({ e, d, plan, missing }: { e: EventInstance; missing: boolean } & P) {
  const { app, set } = useApp()
  const s = app.game!.state, cal = calendar(d.brief.month), chance = e.def.flash === 'chance', net = e.def.flash === 'net', met = e.clues, pick = plan.events?.[e.id], [cv, setCv] = useState(false)
  const star = e.id === 'C04' ? starOf(s, d.brief.month) : null, save = e.id === 'C03' ? savingOf(s) : 0
  const text = (t: string) => fillEvent(t, e).replace('{job}', star?.job ?? '사람')
  // 넓은 화면에서 답 셋이 한눈에 다 들어오지 않으면 설명을 접고 결과부터 보인다
  const box = useRef<HTMLDivElement>(null), [dense, setDense] = useState(false)
  useLayoutEffect(() => {
    const fit = () => {
      const el = box.current, sc = el?.closest('.scroll')
      if (!el || !sc) return
      el.classList.remove('dense')
      const over = innerWidth >= 1080 && el.getBoundingClientRect().bottom + sc.scrollTop > sc.getBoundingClientRect().bottom
      el.classList.toggle('dense', over)
      setDense(over)
    }
    fit()
    addEventListener('resize', fit)
    return () => removeEventListener('resize', fit)
  }, [e.id])
  return (
    <article id={`ev-${e.id}`} className="special">
      {net ? <Flag kind="net" art={met ? 'card' : 'mail'} title={met ? '명함 한 장' : '모임 초대장'} name={e.def.name} side={met ? '진짜인지 다음 달에 드러남' : `${cal.month}월`} /> : chance ? <Flag kind="chance" art="ticket" title="이번 달 한정 기회" name={e.def.name} side={`${cal.month}월 말 마감`} /> : <Flag kind="blow" art="siren" title="갑자기 터진 악재" name={e.def.name} side={`${cal.year}년 ${cal.month}월`} />}
      <h2 className="sr">{e.def.name}</h2>
      {met ? (
        <div className="metgrid">
          <p><b className="nm">{e.def.name}. </b>{text(e.def.body)}</p>
          <div className="namecard"><Pix a="card" s={3} /><span><b>{e.def.card!.split(', ')[0]}</b><small>{e.def.card!.split(', ')[1] ?? '명함 없음'}</small></span></div>
          <div className="found"><h3 className="hd2">알아낸 것 세 가지</h3><ul className="clues">{met.map(x => <li key={x}><Pix a="glass" s={1.5} /><span>{x}</span></li>)}</ul></div>
          <div className="note count4"><p><b>수상한 것을 세어 보세요.</b> 많을수록 진짜일 확률이 낮습니다.</p><table className="odds4 num"><tbody><tr><th scope="row">수상한 것</th>{COEF.net.odds.map((_, i) => <td key={i}>{i ? `${i}가지` : '없음'}</td>)}</tr><tr><th scope="row">진짜일 확률</th>{COEF.net.odds.map((v, i) => <td key={i}><b>{Math.round(v * 100)}%</b></td>)}</tr></tbody></table></div>
        </div>
      ) : (
        <div className="pair">
          <p><b className="nm">{e.def.name}. </b>{text(e.def.body)}</p>
          {e.def.impact.length > 0 && <div className="row wrap hurt"><span className="tiny">이미 벌어진 일</span><Tags list={effectTags(e.def.impact)} /></div>}
          {e.def.crowd && <p className="crowd"><Pix a="horn" /><span>{e.def.crowd}</span></p>}
        </div>
      )}
      {star && <div className="pair gap"><div className="starcv" style={{ marginTop: 0 }}><span className="photo"><Face look={lookOf(star.id)} live={app.prefs.motion} expr="talk" /></span><span className="grow"><b>{star.alias}</b> <span className="sub">{star.job}</span><br /><span className="tiny num">시세 월 {num(star.base)}만원<br />부른 값 월 {num(star.pay)}만원</span></span><Btn small onClick={() => setCv(true)}>이력서</Btn></div>
      <p className="note"><b>셈해 보면.</b> 바로 모시면 {seatMore(s, 1) > 0 && '넓힐 사무실까지 '}한 달에 약 {won(Math.round((star.pay * (1 + COEF.cost.burden) + seatMore(s, 1)) / 10) * 10)}이 더 나갑니다. 지금 맡은 일은 {capacityLoad(s, d.m).months.toFixed(1)}개월치, 팀은 {s.staff.length}명입니다. 일이 밀리고 팀이 작을수록 값을 합니다.</p></div>}
      {save > 0 && <p className="note" style={{ marginTop: 10 }}><b>셈해 보면.</b> 지난 석 달만큼 계속 쓴다면 한 해에 약 {won(save)}을 아낍니다. 한 해 치 값과 견줘 보세요.</p>}
      <div ref={box} className={cx('gap', e.def.choices.filter(c => c.bet).length === 2 && 'bets', dense && 'dense')}>
        <Options cols label={e.def.name} value={pick} onPick={v => setPlan(set, p => ({ events: { ...p.events, [e.id]: v } }))} list={e.def.choices.map(c => ({ id: c.id, title: text(c.label), desc: text(c.trade), tags: effectTags(c.effects, moreOf(d.odds.s, d.odds.m, d.odds.b)), foot: c.bet ? <Stake c={c} d={d} s={s} met={!!met} /> : undefined }))} />
      </div>
      {plan.ult === 'dodge' && e.def.flash === 'blow' && <p className="note" style={{ marginTop: 10 }}><b>판 뒤집기.</b> 기세로 이 일을 없던 일로 했습니다. 답하지 않아도 됩니다.</p>}
      <p className="tiny" style={{ marginTop: 10 }}>{missing ? '하나를 골라야 결재할 수 있습니다. ' : ''}{chance ? '보낸 기회가 어떻게 됐는지도 나중에 알려 드립니다. ' : met ? '거절해도 진짜였는지는 알려 드립니다. ' : ''}가상 사건입니다.</p>
      {cv && star && <Sheet title={`${star.alias}님의 이력서`} onClose={() => setCv(false)}><ResumeCard id={star.id} no={1} /><div style={{ marginTop: 14 }}><ResumeDetail seed={s.config.seed} id={star.id} level={0} /></div></Sheet>}
    </article>
  )
}

/* ───────── 인사 시즌 ───────── */
const PICK: Record<HrPick, { name: string; art: ArtId }> = { promote: { name: '승진', art: 'crown' }, bonus: { name: '성과급', art: 'coin' }, train: { name: '교육', art: 'book' }, keep: { name: '그대로', art: 'paper' } }
/** 고른 것이 무엇을 바꾸는지 한 줄로 */
function pickLine(i: HrItem, x: HrPick, now: number): string {
  const o = i.picks[x], k = COEF.hr
  const t = x === 'promote' ? `월급 ${num(now)}만 → ${num(o.pay)}만원. 의욕 +${k.promote.morale}, 서로 맞추는 시간이 줄어듭니다.` : x === 'bonus' ? `이번 달에 ${num(o.cost)}만원. 의욕 +${k.bonus.morale}, 피로 ${k.bonus.fatigue}.`.replace('-', '−')
    : x === 'train' ? `${num(o.cost)}만원과 노력 ${k.train.effort}점. 핵심 역량 +${k.train.grow}, 의욕 +${k.train.morale}.` : i.scout ? `드는 돈은 없습니다. 의욕 ${k.keep.scouted}.`.replace('-', '−') : `드는 돈은 없습니다. 의욕 ${k.keep.morale}.`.replace('-', '−')
  return t
}
export function HrCard({ d, plan }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, hr = d.brief.hr!, cal = calendar(d.brief.month), picks = plan.hr ?? {}, led = hr.items.find(i => picks[i.id] === 'promote'), stay = !!hookOf({ relics: [...s.relics, ...(plan.relic ? [{ id: plan.relic, month: d.brief.month }] : [])] }, 'stay')
  const put = (x: Record<string, HrPick>) => setPlan(set, p => ({ hr: { ...p.hr, ...x } }))
  const items = hr.items.filter(i => !plan.letGo?.includes(i.id)).sort((a, b) => Number(b.scout > 0) - Number(a.scout > 0)), cost = items.reduce((a, i) => a + i.picks[picks[i.id] ?? 'keep'].cost, 0), left = items.filter(i => !picks[i.id]).length
  const season = s.pool.filter(x => x.source === 'season' && x.until >= d.brief.month), calls = items.filter(i => i.scout).length
  return (
    <section className="special" id="hr">
      <Flag kind="hr" art="rosette" title={`${cal.year}년 인사 시즌`} side={`${cal.month}월`} />
      <h2 className="sr">인사 시즌</h2>
      <p>한 해를 함께한 {items.length}명의 자리를 정합니다. {calls ? `${calls === items.length ? '모두에게' : `${calls}명에게는`} 다른 회사의 전화가 왔습니다.` : '다행히 올해는 스카우트 전화가 조용합니다.'} 팀장은 한 시즌에 한 사람만 세울 수 있습니다.</p>
      <div className="row between wrap" style={{ gap: '6px 12px', margin: '10px 0' }}>
        <Btn small onClick={() => put(suggestHr(s, hr))}><Pix a="check" s={1.5} />추천대로 채우기</Btn>
        <span className="sub num" aria-live="polite">{left ? `아직 ${left}명 남음` : '모두 정했습니다'}{cost ? `, 이번 달 ${won(cost)}` : ''}</span>
      </div>
      <ul className="hrlist">
        {items.map(i => {
          const p = s.staff.find(x => x.id === i.id)!, x = picks[i.id], risk = stay ? 0 : Math.round(leaveOf(i, x ?? 'keep', d.brief.raiseDue ? plan.raise ?? 3 : 3) * 100), taken = !!led && led.id !== i.id
          return (
            <li key={i.id} className={i.scout ? 'call' : undefined}>
              <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                <span className="photo"><Face look={lookOf(i.id)} head expr={i.scout && (!x || x === 'keep') ? 'worry' : x === 'promote' || x === 'bonus' ? 'happy' : 'ok'} live={app.prefs.motion} s={2} /></span>
                <div className="grow"><b>{i.alias}</b> <span className="sub">{i.job}</span>{p.lead ? <span className="tag good" style={{ marginLeft: 6 }}>팀장</span> : null}
                  <p className="tiny num">{i.months}개월째, {ROLE_NAMES[i.role]} 힘의 {i.part}%를 맡음<br /><span style={{ whiteSpace: 'nowrap' }}>월 {num(p.salary)}만원, 의욕 {Math.round(p.morale)}</span></p></div>
              </div>
              {i.scout > 0 && <p className="ring"><Pix a="phone" s={1.5} /><span>다른 회사가 <b className="num">월 {num(i.scout)}만원</b>을 불렀습니다. 떠나면 퇴직 정산 약 {won(i.settle)}도 나갑니다.</span></p>}
              <Seg label={`${i.alias}님의 인사`} value={x} onPick={v => put({ [i.id]: v })} list={HR_PICKS.map(k => ({ id: k, name: PICK[k].name, off: k === 'promote' && (!i.picks.promote.ok || taken) }))} />
              <p className="tiny num" aria-live="polite">{x ? pickLine(i, x, p.salary) : '넷 가운데 하나를 고릅니다.'}{x !== 'promote' && (i.picks.promote.why ? ` ${i.picks.promote.why}.` : taken ? ` 올해 팀장은 ${led.alias}님으로 골랐습니다.` : '')}{i.scout > 0 && <> <b className={cx('risk', risk >= 40 ? 'hi' : risk >= 20 ? 'mid' : 'lo')}>떠날 확률 {risk}%</b></>}</p>
            </li>
          )
        })}
      </ul>
      {d.brief.raiseDue && <div className="sec" style={{ marginTop: 14 }}>
        <h3 className="hd2">모두의 급여</h3>
        <Seg label="급여 조정" value={plan.raise ?? 3} onPick={v => setPlan(set, () => ({ raise: v as 0 | 3 | 6 }))} list={[{ id: 0, name: '동결' }, { id: 3, name: '3%' }, { id: 6, name: '6%' }]} />
        <p className="tiny" style={{ marginTop: 6 }}>반년 넘게 함께한 사람에게 적용합니다. 동결하면 의욕이 9 떨어지고, 6%면 6 오릅니다.{calls && stay ? ' ‘사직서 세단기’가 있어 전화를 받은 사람도 떠나지 않습니다.' : calls ? ` 전화를 받은 사람이 떠날 확률도 동결하면 ${Math.round(COEF.hr.leave.raise * 100)}%p 오르고, 6%면 그만큼 내려갑니다.` : ''}</p>
      </div>}
      {season.length > 0 && <div className="starcv in"><span className="faces3">{season.slice(0, 3).map(x => <Face key={x.id} look={lookOf(x.id)} head s={1.5} />)}</span><b className="grow">새 이력서 {season.length}장</b><Btn small onClick={() => set(a => ({ ...a, tab: 'people', peek: 'hire' }))}>보기</Btn><span className="tiny all">시즌에는 공고를 내지 않아도 옵니다. {season.map(x => resolveCandidate(x.id)!.archetypeName).join(', ')}</span></div>}
      <p className="tiny" style={{ marginTop: 10 }}>스카우트 제의를 받은 사람은 이달 말에 답합니다. 떠날 확률은 여기 적힌 그대로입니다.</p>
    </section>
  )
}

/* ───────── 인사이동 ───────── */
/** 자리 희망서에 적힌 말. 사람마다 다르게 고르지만 계산에는 쓰이지 않는다. */
const WISH: Record<Role, string[]> = {
  build: ['제가 쓰던 것을 제 손으로 고쳐 보고 싶습니다.', '저녁마다 따라 만들어 본 것이 벌써 세 개입니다.', '만드는 쪽이 늘 궁금했습니다. 작은 것부터 맡겨 주세요.', '고장 난 것을 보면 손이 먼저 나갑니다.', '설명을 쓰다 보니 직접 고치는 편이 빠르겠더군요.'],
  sell: ['고객 이야기를 듣는 게 의외로 재미있었습니다.', '전화가 무섭지 않아졌습니다. 이제 먼저 걸어 보고 싶습니다.', '우리 것을 가장 잘 설명할 사람이 저인 것 같습니다.', '거절당하는 연습은 이미 충분히 했습니다.', '우리 이름을 모르는 사람을 만나 보고 싶습니다.'],
  deliver: ['끝까지 넘겨주는 일을 맡아 보고 싶습니다.', '일정표를 그리고 있으면 마음이 편해집니다.', '검수날의 그 조용한 긴장이 좋습니다.', '약속한 날에 약속한 것을 건네는 일이 좋습니다.', '빠진 것을 찾아 목록에 적는 게 취미입니다.'],
  secure: ['왜 멈췄는지 찾는 일이 저한테 맞는 것 같습니다.', '남들이 안 보는 곳을 보고 싶습니다.', '막는 사람도 한 명은 있어야 하지 않을까요.', '잘 돌아갈 때 일부러 망가뜨려 보고 싶습니다.', '잠긴 문을 보면 한 번 더 당겨 봅니다.'],
  care: ['고맙다는 말을 직접 듣는 자리에 가 보고 싶습니다.', '고객이 어디서 멈추는지 옆에서 보고 싶습니다.', '화난 전화를 웃으며 끝내는 법을 배우고 싶습니다.', '쓰는 사람 옆에 앉아 있으면 배우는 게 많습니다.', '우리가 쓴 말이 고객 말과 다르다는 걸 알았습니다.'],
  finance: ['숫자가 딱 맞는 순간이 좋습니다.', '돈이 어디로 가는지 알고 일하고 싶습니다.', '통장을 보고도 잠이 잘 오는 사람이 되고 싶습니다.', '영수증을 날짜대로 붙여 놓으면 마음이 놓입니다.', '돈 이야기를 겁내지 않는 사람이 되고 싶습니다.'],
}
/** 한 자리에서 같은 말이 두 번 나오지 않게 고른다 */
function wishesOf(items: MoveItem[], month: number): Record<string, string> {
  const used = new Set<string>(), out: Record<string, string> = {}
  for (const i of items) if (i.wish) { const l = WISH[i.wish]; let k = Math.floor(u('wish', i.id, month) * l.length); while (used.has(l[k]) && used.size < 30) k = (k + 1) % l.length; used.add(l[k]); out[i.id] = l[k] }
  return out
}
const signed = (v: number) => (v < 0 ? `−${-v}` : `+${v}`)
function moveLine(i: MoveItem, x: MovePick): string {
  const k = COEF.move, to = moveTo(i, x), want = to === i.wish, g = want ? k.grow : k.sent
  if (!to) return i.wish ? `의욕 ${signed(k.denied)}. 희망서는 내년에 다시 낼 수 있습니다.` : '달라지는 것이 없습니다.'
  const slow = `두 달 동안 손이 ${Math.round((1 - k.pace) * 100)}% 느리`
  return want ? `의욕 ${signed(k.morale + (i.need === to ? k.match : 0))}, ${ROLE_NAMES[to]}에 쓰는 두 역량 +${g[0]}, +${g[1]}. ${slow}고, 그 뒤 열 달은 ${Math.round(k.zeal.up * 100)}% 더 힘을 냅니다.` : `의욕은 그대로, ${ROLE_NAMES[to]}에 쓰는 두 역량 +${g[0]}, +${g[1]}. ${slow}집니다.`.replace('느리집니다', '느려집니다')
}
export function MoveCard({ d, plan }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, v = d.brief.move!, cal = calendar(d.brief.month), picks = plan.move ?? {}, items = v.items.filter(i => !plan.letGo?.includes(i.id)), left = items.filter(i => !picks[i.id]).length, fast = app.game!.pace === 'fast'
  const put = (x: Record<string, MovePick>) => setPlan(set, p => ({ move: { ...p.move, ...x } }))
  // 추천과 그 까닭. 옮기면 어디가 차고 어디가 비는지 함께 말한다.
  const tip = useMemo(() => {
    const best = suggestMoves(s, v), pc = (l: { role: Role; a: number; b: number }[]) => l.slice(0, 2).map(x => `${ROLE_NAMES[x.role]} ${Math.round(x.a)}% → ${Math.round(x.b)}%`).join(', ')
    return { best, why: Object.fromEntries(v.items.map(i => {
      const to = moveTo(i, best[i.id]), other: MovePick = i.need ? 'need' : 'wish', e = moveEffect(s, v, best, i.id, to ? best[i.id] : other)
      const text = [e.up.length ? `오르는 것은 ${pc(e.up)}` : '', e.down.length ? `내리는 것은 ${pc(e.down)}` : ''].filter(Boolean).join(', ')
      return [i.id, `추천은 ${to ? ROLE_NAMES[to] : '그대로'}입니다. ${text ? `옮기면 ${text}입니다.` : '옮겨도 팀 전체로는 나아지지 않습니다.'}`]
    })) }
  }, [s, v])
  const words = useMemo(() => wishesOf(v.items, d.brief.month), [v])
  // 고른 대로 옮기면 역할마다 얼마나 채워지는지
  const was = teamMetrics(s).coverage, diff = ROLES.map(r => ({ r, a: Math.round(was[r]), b: Math.round(d.m.coverage[r]) })).filter(x => Math.abs(x.a - x.b) >= 3)
  return (
    <section className="special" id="move">
      <Flag kind="move" art="swap" title={`${cal.year}년 인사이동`} side={`${cal.month}월`} />
      <h2 className="sr">인사이동</h2>
      <p>자리 희망서를 받았습니다. {v.gap ? <>지금 가장 모자란 자리는 <b>{ROLE_NAMES[v.gap.role]}</b>({Math.round(v.gap.cov)}%)입니다.</> : '크게 비어 있는 자리는 없습니다.'}</p>
      <div className="row between wrap" style={{ gap: '6px 12px', margin: '10px 0' }}>
        <Btn small onClick={() => put(tip.best)}><Pix a="check" s={1.5} />추천대로 채우기</Btn>
        <span className="sub num" aria-live="polite">{left ? `아직 ${left}명 남음` : fast ? '추천대로 골라 두었습니다' : '모두 정했습니다'}</span>
      </div>
      <ul className="hrlist">
        {items.map(i => {
          const p = s.staff.find(x => x.id === i.id)!, x = picks[i.id], both = i.wish && i.wish === i.need
          return (
            <li key={i.id} className={both ? 'call both' : undefined}>
              <div className="row" style={{ gap: 12, alignItems: 'flex-start' }}>
                <span className="photo"><Face look={lookOf(i.id)} head expr={!x ? 'talk' : x === 'stay' ? (i.wish ? 'worry' : 'ok') : x === 'wish' ? 'happy' : 'ok'} live={app.prefs.motion} s={2} /></span>
                <div className="grow"><b>{i.alias}</b> <span className="sub">{i.job}</span>
                  <p className="tiny num">{i.months}개월째, 지금 {ROLE_NAMES[i.from]} 힘의 {i.part}%를 맡음<br /><span style={{ whiteSpace: 'nowrap' }}>의욕 {Math.round(p.morale)}, 피로 {Math.round(p.fatigue)}</span></p></div>
              </div>
              {i.wish ? <p className="slip"><b>{ROLE_NAMES[i.wish]} 희망</b> {words[i.id]}</p> : <p className="slip"><b>희망 없음</b> 지금 하는 일을 조금 더 해 보고 싶습니다.</p>}
              {i.need && <p className="tiny">{both ? '마침 일손이 가장 모자란 자리입니다.' : `일손이 가장 모자란 자리는 ${ROLE_NAMES[i.need]}입니다.`}</p>}
              <Seg label={`${i.alias}님의 자리`} value={x} onPick={v => put({ [i.id]: v })} list={[...(i.wish ? [{ id: 'wish' as const, name: josa(SHORT[i.wish], '으로/로') }] : []), ...(i.need && !both ? [{ id: 'need' as const, name: josa(SHORT[i.need], '으로/로') }] : []), { id: 'stay' as const, name: '그대로' }]} />
              <p className="tiny num" aria-live="polite">{x ? moveLine(i, x) : '어디에 둘지 고릅니다.'}</p>
              <p className="tiny num because"><Pix a="check" s={1} /><span>{tip.why[i.id]}</span></p>
            </li>
          )
        })}
      </ul>
      {v.rest.length > 0 && <p className="sub" style={{ marginTop: 10 }}>지금 자리에 그대로 있고 싶다고 한 사람: {v.rest.map(x => `${x}님`).join(', ')}</p>}
      {diff.length > 0 && <div className="note" style={{ marginTop: 10 }}><b>이대로 옮기면.</b> {diff.map(x => `${ROLE_NAMES[x.r]} ${x.a}% → ${x.b}%`).join(', ')}. 다음 달부터는 ‘사람’의 역할에서 배분을 고칠 수 있습니다.</div>}
      <p className="tiny" style={{ marginTop: 10 }}>옮긴 사람은 하던 일의 {COEF.move.share}%를 덜어 새 일에 씁니다. {(plan.flex ?? s.policies.flex) ? (s.staff.length > 1 ? '비운 일은 남은 사람이 조금씩 나눠 맡습니다. ' : '비운 일은 대표가 조금 나눠 맡습니다. ') : ''}옮긴 자리를 석 달 안에 {COEF.move.promise}% 아래로 줄이면 의욕이 {-COEF.move.broken} 떨어집니다.</p>
    </section>
  )
}

/** 지금 결재하는 달을 이번 달로 친다 */
const whenOf = (n: number) => (n <= 0 ? '이번 달' : n === 1 ? '다음 달' : `${n}개월 뒤`)
/** 올해 열두 달. 정해진 큰일을 미리 보여 주고, 기회와 악재는 예고하지 않는다. */
export function YearStrip({ s }: { s: GameState }) {
  const t = s.turn + 1, y = Math.floor((t - 1) / 12), at = (t - 1) % 12, w = waveOf(s, y + 1)
  const mark: { [month: number]: { art: ArtId; name: string } | undefined } = { ...(y > 0 ? { 0: { art: 'wave' as const, name: w ? `파도, ${w.name}` : '파도' } } : {}), ...(!isOld(s.config) && MOVE_MONTHS.includes(y * 12 + 7) ? { 6: { art: 'swap' as const, name: '인사이동' } } : {}), ...(y < 4 && lastOf(s.config) > 12 || y < 1 ? { 10: { art: 'rosette' as const, name: '인사 시즌' } } : {}), 11: { art: 'star', name: '회고' } }
  // 신문이 이미 알린 폭풍만 달력에 칠한다
  const known = stormsOf(s.config).filter(x => t >= x.eve), wet = (m: number) => known.some(x => m >= x.start && m <= x.end)
  const next = Object.keys(mark).map(Number).filter(i => i > at).sort((a, b) => a - b)[0]
  return (
    <div className="yearstrip">
      <ol aria-label={`${calendar(t).year}년 일정`}>
        {Array.from({ length: 12 }, (_, i) => <li key={i} className={cx(i < at && 'past', i === at && 'now', wet(y * 12 + i + 1) && 'storm')}><span className="ic">{mark[i] ? <Pix a={mark[i]!.art} s={1} /> : wet(y * 12 + i + 1) ? <Pix a="storm" s={1} /> : null}</span><span className="num">{i + 1}</span>{(mark[i] || wet(y * 12 + i + 1)) && <span className="sr">월 {[mark[i]?.name, wet(y * 12 + i + 1) && '폭풍'].filter(Boolean).join(', ')}</span>}</li>)}
      </ol>
      {s.bets.filter(b => b.taken && b.hit === undefined).map(b => <p key={b.id} className="wait"><Pix a="ticket" s={1} /><span><b>{b.name}</b> {eventOf(b.id).card ? `진짜인지 ${whenOf(b.due - t)}에 드러남` : `${whenOf(b.due - t)}에 결과, 성공 ${Math.round(b.p * 100)}%`}</span></p>)}
      <p className="tiny">{next === undefined ? '올해의 큰일을 모두 지났습니다.' : <><b>{mark[next]!.name}</b>까지 {next - at}개월.</>} {isStormy(s.config) ? '폭풍은 한 달 전에 신문이 알려 줍니다. 모임은 예고 없이 옵니다.' : `기회와 악재${isOld(s.config) ? '는' : ', 모임은'} 예고 없이 옵니다.`}</p>
    </div>
  )
}
export { LEVEL_NAME, wonFit }
