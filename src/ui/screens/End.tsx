import { BoardResult } from '../components/Governance'
import { GrowthComparison } from '../components/GrowthComparison'
import { useEffect, useState } from 'react'
import { type GameState, type Impact, chancesMet, earned, eventOf, metPeople, setsOf, stormTally, wavesMet } from '../../engine'
import { Btn, Talk, cx } from '../components/common'
import { Grid12, dailyLink } from '../components/Daily'
import { dailyText, dayKey, dayName, markOf, readDaily, streakOf } from '../daily'
import { copyText } from '../download'
import { EndScene, Face, Pix, Typed } from '../pixel/Scenes'
import { lookOf } from '../pixel/people'
import { sfx } from '../sfx'
import { newDraft, useApp } from '../store'
import { COPY, endingText, metLine, num, whyText, won, wonShort } from '../text'
import { useAutopsy } from '../useAutopsy'
import { RankingSheet } from './Ranking'
import { MyRelics, RivalTally } from './tabs/Storm'

export const endingOf = endingText
/** 결정한 때를 사람 말로 */
export const whenOf = (p: { month: number; kind: string }) => (p.kind === 'habit' ? '일하는 습관' : p.month ? `${p.month}개월차` : '시작할 때')
export const impactLine = (i: Impact, end: GameState) => {
  const same = i.month === end.turn, fate = COPY.ending[i.ending as keyof typeof COPY.ending]?.title ?? ''
  return same ? `${fate}, 마지막 현금 ${wonShort(i.finalCash)}` : `${i.month}개월, ${fate}`
}

export function End() {
  const { app, set, go, vault } = useApp()
  const g = app.game!, s = g.state, o = s.outcome!
  const e = endingOf(s), dead = o.ending === 'insolvent', gone = s.alumni.filter(a => a.reason !== 'plan').length, waves = wavesMet(s), luck = chancesMet(s), met = metPeople(s), moves = s.log.filter(l => l.kind === 'moved'), wished = moves.filter(l => Number(l.p.want)).length
  const [ranking, setRanking] = useState(false)
  const [n, setN] = useState(app.prefs.motion ? 0 : o.month)
  useEffect(() => { if (dead || o.ending === 'windDown') sfx.over(); else sfx.fanfare() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (n >= o.month) return; const t = setTimeout(() => setN(v => Math.min(o.month, v + Math.max(1, Math.ceil(o.month / 24)))), 45); return () => clearTimeout(t) }, [n, o.month])
  const { pct, out } = useAutopsy(g)
  const again = () => { set(a => ({ ...a, draft: newDraft({ scenarioVersion: g.run.config.scenarioVersion, seed: g.run.config.seed, difficulty: g.run.config.difficulty, capital: g.run.config.capital, tutorial: !!g.run.config.tutorial, pace: g.pace, sector: g.run.setup.sector, context: g.run.setup.context, points: g.run.setup.founderPoints, preset: 'own', ...(g.run.config.months === 12 ? { months: 12 as const } : {}), ...(g.run.config.daily ? { daily: g.run.config.daily } : {}), companyName: g.run.setup.companyName }), game: null })); go('resume', { back: ['start'] }) }
  const v = o.valuation, t = stormTally(s), day = !g.parent && s.config.daily, mark = day ? markOf(s) : null, run = day ? streakOf(readDaily(vault), dayKey(new Date())) : 0
  const copyDay = async () => { const ok = await copyText(dailyText(day as string, mark!, { won: t.won, all: t.duels }, dailyLink())); set(a => ({ ...a, notice: { text: ok ? '결과를 복사했습니다. 메신저에 붙여 넣어 보세요' : '복사하지 못했습니다', tone: ok ? 'info' : 'bad' } })) }
  const top = out?.worst.length ? out.worst : out?.best ?? []
  const still = !app.prefs.motion, line = e.line.replace(/^\d+개월\. /, '')
  return (
    <main className="ending">
      {ranking && <RankingSheet game={g} onClose={() => setRanking(false)} />}
      <div className="view"><EndScene s={s} still={still} /><p className="sign" aria-hidden="true">{s.companyName}</p></div>
      <div className="result">
        <h1 tabIndex={-1}><span className="sr">{o.month}개월, {e.title}</span><span aria-hidden="true"><span className="months num"><span className="n">{n}</span>개월</span><span className={cx('fate', dead && 'bad')}>{e.title}</span></span></h1>
        <Talk name="대표(나)" face={<Face look={lookOf('founder')} head s={2.4} expr={dead ? 'sad' : o.ending === 'windDown' ? 'ok' : 'happy'} live={!still} />}><p><Typed text={line} still={still} /></p><p className="tiny" style={{ marginTop: 4 }}>{e.lesson}</p></Talk>
        {day && mark && <section className="sheet"><div className="row between wrap" style={{ gap: 8 }}><h2>오늘의 한 판, {dayName(day)}</h2>{run > 0 && <span className="tag good">{run}일째</span>}</div><div style={{ margin: '10px 0' }}><Grid12 m={mark} /></div><Btn wide main onClick={copyDay}><Pix a="mail" />결과 복사해서 자랑하기</Btn></section>}
        <section className="sheet">
          <div className="row between"><h2>마지막 장부</h2><p className="price num"><Pix a="trophy" />{num(o.score)}<span className="tiny">/ 1,000점</span></p></div>
          <button className="link" type="button" onClick={() => setRanking(true)}>내 랭킹 보기</button>
          {vault.ranking.failedId === g.id && <p role="alert">저장 공간을 확인해 주세요. 이번 점수를 랭킹에 남기지 못했습니다.</p>}
          <dl className="kv num" style={{ marginTop: 8 }}>
            {o.ending === 'acquired' && <><dt>매각 대금</dt><dd>{won(o.exitPrice)}</dd><dt>그중 내 몫(지분 {(o.founderBp / 100).toFixed(1)}%)</dt><dd>{won(Math.round((o.exitPrice * o.founderBp) / 10000))}</dd></>}
            <dt>{o.ending === 'windDown' ? '모두 갚고 남은 현금' : '마지막 현금'}</dt><dd>{won(o.finalCash)}</dd>
            {o.payable > 0 && s.restricted > 0 && <><dt>그중 급여로 못 쓰는 지원금</dt><dd>{won(s.restricted)}</dd></>}
            {o.payable > 0 && <><dt>끝내 못 준 돈</dt><dd style={{ color: 'var(--stamp)' }}>{won(o.payable)}</dd></>}
            <dt>모두 합친 매출</dt><dd>{won(o.totalRevenue)}</dd>
            <dt>받은 돈 − 쓴 돈</dt><dd>{won(o.netCash)}</dd>
            {t.storms > 0 && <><dt>지나온 폭풍</dt><dd>{t.storms}번</dd></>}
            {t.duels > 0 && <><dt>맞수와의 맞대결</dt><dd>{t.won}승 {t.duels - t.won}패</dd></>}
            {t.ropes + t.stood > 0 && <><dt>붙잡은 동아줄</dt><dd>{t.ropes}번{t.stood ? `, 마지막 승부로 돌아옴 ${t.stood}번` : ''}</dd></>}
            {waves.met > 0 && <><dt>넘은 파도</dt><dd>{waves.met}번 가운데 {waves.won}번</dd></>}
            {luck.taken > 0 && <><dt>걸어 본 기회</dt><dd>{luck.taken}번 가운데 {luck.won}번 통함</dd></>}
            {luck.passed > 0 && <><dt>보낸 기회</dt><dd>{luck.passed}번 가운데 {luck.dodged}번 잘 보냄</dd></>}
            {met.met > 0 && <><dt>모임에서 만난 사람</dt><dd>{metLine(met)}</dd></>}
            {moves.length > 0 && <><dt>7월에 옮긴 자리</dt><dd>{moves.length}번{wished ? `, 그중 바란 자리 ${wished}번` : ''}</dd></>}
            {gone > 0 && <><dt>중간에 떠난 사람</dt><dd>{gone}명, 지금 팀원 {s.staff.length}명</dd></>}
            <dt>통장이 가장 얇던 달</dt><dd>{o.minCashMonth}개월차, {wonShort(o.minCash)}원</dd>
            <dt>회사의 값(가상, 통장 빼고)</dt><dd>{v.na ? '산정 불가' : `${wonShort(v.evLow)}~${wonShort(v.evHigh)}원`}</dd>
          </dl>
        </section>
        <BoardResult s={s} />
        {s.rival && <section className="sheet"><RivalTally s={s} title="모두 합쳐 번 돈" mine={earned(s)} theirs={s.rival.sum} say="end" /></section>}
        {s.relics.length > 0 && <section className="sheet"><h2>손에 넣은 비법 {s.relics.length}개{setsOf(s).length ? `, 한 벌 ${setsOf(s).length}` : ''}</h2><div style={{ marginTop: 10 }}><MyRelics s={s} /></div></section>}
        <section className="sheet" aria-live="polite">
          <h2>{!out ? '무엇이 결과를 갈랐는지 다시 계산하는 중' : top.length ? (out.worst.length ? '결과를 가른 결정' : '회사를 지킨 결정') : '하나로 꼽을 만한 결정이 없습니다'}</h2>
          {!out && <Progress pct={pct} />}
          {out && <ul>{top.map(i => <li key={i.point.id} className="sec"><p><span className="tag">{whenOf(i.point)}</span> <b>{i.point.title}</b></p><p className="sub">다른 길: {i.point.alt}. 그랬다면 {impactLine(i, s)}. {whyText(i.why)}</p></li>)}</ul>}
        </section>
        <div className="sheet"><GrowthComparison state={s} /></div>
        <Btn main wide onClick={() => go('autopsy')}>부검 보고서 보기</Btn>
        <div className="row"><Btn wide onClick={() => go('share')}>결과 공유</Btn><Btn wide onClick={again} aria-label="같은 이력서 10장으로 다시 도전">다시 도전</Btn></div>
        <button type="button" className="link onnight" onClick={() => { set(a => ({ ...a, game: null })); go('start', { back: [] }) }}>처음 화면으로</button>
      </div>
    </main>
  )
}
/** 다시 계산하는 동안 비행기가 활주로를 달린다 */
export const Progress = ({ pct }: { pct: number }) => <div className="taxi" role="progressbar" aria-valuenow={Math.round(pct * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="부검 진행"><span style={{ left: `calc(${pct * 100}% - ${pct * 40}px)` }}><Pix a="plane" /></span></div>
export { eventOf }
