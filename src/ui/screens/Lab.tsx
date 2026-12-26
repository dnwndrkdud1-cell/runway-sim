import { useEffect, useMemo, useState } from 'react'
import { branch, contrast, decisionPoints, divergence, finishFull, lastOf, replayFull, type DecisionPoint, type GameState, type Run } from '../../engine'
import { Blank, Btn, Dock, IndexTabs, Shell, Talk, cx } from '../components/common'
import { CashChart, C1, C2, type Line } from '../components/CashChart'
import { lookOf } from '../pixel/people'
import { Face, RaceScene, Typed } from '../pixel/Scenes'
import { newId, persist, useApp, type Game } from '../store'
import { num, particle, whyText, wonShort } from '../text'
import { useAutopsy } from '../useAutopsy'
import { endingOf, whenOf as at } from './End'


export function Lab() {
  const { app, set, go, goBack, vault } = useApp()
  const g = app.game!, s = g.state
  const { out } = useAutopsy(g)
  const all = useMemo(() => decisionPoints(g.run, s), [g.run, s])
  const [id, setId] = useState<string | undefined>(app.labPoint)
  const [kept, setKept] = useState<string | null>(null)
  const [tab, setTab] = useState<'diff' | 'pick' | 'go'>('diff')
  useEffect(() => { if (!id && out) setId((out.worst[0] ?? out.best[0])?.point.id ?? all[0]?.id) }, [out, id, all])
  const p = all.find(x => x.id === id)
  const alt = useMemo(() => {
    if (!p) return null
    const r = replayFull(branch(g.run, p.change)), f = finishFull(r.run, r.state)
    return { ...f, forced: r.state.turn, at: divergence(s, f.state), why: contrast(s, f.state) }
  }, [p, g.run, s])
  useEffect(() => { setKept(null) }, [id])

  const pick = (list: DecisionPoint[]) => (
    <ul>{list.map(x => <li key={x.id}><button type="button" className={cx('pickrow', x.id === id && 'on')} aria-pressed={x.id === id} onClick={() => { setId(x.id); setTab('diff') }}><span className="tiny num">{at(x)}</span><span><b>{x.title}</b><br /><span className="sub">{x.alt}</span></span></button></li>)}</ul>
  )
  const keep = () => {
    if (!alt || !p) return
    const game: Game = { id: newId(), run: alt.run, state: alt.state, pace: g.pace, parent: { id: g.id, month: p.month, title: `${p.title}: ${p.alt}`.slice(0, 78) } }
    const cur = vault.current()
    const ok = persist(vault, game)
    vault.setCurrent(cur)
    setKept(ok ? game.id : null)
    set(a => ({ ...a, notice: { text: ok ? '원래 판과 따로 저장했습니다' : '저장 공간이 없어 저장하지 못했습니다', tone: ok ? 'info' : 'bad' } }))
  }
  const go2 = () => {
    if (!p) return
    const run: Run = branch(g.run, p.change), r = replayFull(run, p.kind === 'habit' ? 0 : p.month)
    const plans = r.run.plans.slice(0, r.state.turn)
    const game: Game = { id: newId(), run: { ...run, plans }, state: r.state, pace: g.pace, parent: { id: g.id, month: p.month, title: `${p.title}: ${p.alt}`.slice(0, 78) } }
    persist(vault, game)
    set(a => ({ ...a, game, plan: null, tab: 'decide', printed: 0 }))
    go(game.state.phase === 'ended' ? 'end' : 'play', { back: [] })
  }
  const pts = (x: GameState) => [{ m: 0, v: x.config.capital }, ...x.months.map(m => ({ m: m.month, v: m.closing }))]
  const lines: Line[] = alt ? [{ key: 'b', name: '바꾼 판', color: C1, pts: pts(alt.state) }, { key: 'a', name: '원래 판', color: C2, pts: pts(s) }] : []
  const top = out ? [...out.worst, ...out.best].map(i => i.point) : []
  const gain = alt ? alt.state.outcome!.month - s.outcome!.month : 0
  const say = !p || !alt ? '가장 크게 갈린 결정을 찾는 중이다. 직접 골라 봐도 된다.' : tab === 'pick' ? '그때 다르게 했다면 어땠을까. 하나만 바꿔 본다.' : tab === 'go' ? '이번에는 여기서부터 직접 이어 가 볼 수 있다.'
    : alt.at < 0 ? '바꿔도 똑같았다. 갈림길은 다른 곳에 있다.' : gain > 0 ? `이 결정 하나로 ${gain}개월을 더 달렸다.` : gain < 0 ? `바꿨다면 ${-gain}개월 일찍 멈췄다. 그때 고른 것이 맞았다.` : '버틴 달은 같다. 통장이 어떻게 달라졌는지 보자.'
  return (
    <Shell title="시간 되감기 실험실" onBack={goBack} scrollKey={`${tab}${id ?? ''}`}
      view={<RaceScene still={!app.prefs.motion} k={p?.id ?? ''} race={alt ? { len: lastOf(s.config), a: s.outcome!.month, b: alt.state.outcome!.month, crashA: s.outcome!.ending === 'insolvent', crashB: alt.state.outcome!.ending === 'insolvent' } : null} />}
      talk={<Talk name="대표(나)" face={<Face look={lookOf('founder')} head s={2.4} expr={!alt ? 'focus' : gain > 0 ? 'happy' : 'ok'} live={app.prefs.motion} />}><p><Typed key={`${tab}${p?.id}`} text={say} still={!app.prefs.motion} /></p></Talk>}
      tabs={<IndexTabs label="되감기" panel="sheet" at={tab} onPick={v => setTab(v as 'diff')} list={[{ id: 'diff', name: '비교', icon: 'plane' }, { id: 'pick', name: '다른 결정', icon: 'flag' }, { id: 'go', name: '이어 하기', icon: 'ff' }]} />}
      dock={<Dock><Btn onClick={() => go('autopsy')}>부검 보고서</Btn><Btn main onClick={() => go('share')}>결과 공유</Btn></Dock>}>
      {tab !== 'pick' && (!p || !alt) && <Blank art="cal" title="갈림길을 찾는 중입니다">‘다른 결정’에서 직접 고를 수도 있습니다.</Blank>}
      {tab === 'diff' && p && alt && (
        <section className="sec">
          <p className="tiny num">{at(p)}</p><h2>{p.title}</h2>
          <dl className="kv" style={{ gridTemplateColumns: '4.4em 1fr', margin: '8px 0 14px' }}><dt>원래 판</dt><dd style={{ textAlign: 'left' }}>{p.chosen}</dd><dt>바꾼 판</dt><dd style={{ textAlign: 'left', textShadow: 'var(--thick) 0 currentColor' }}>{p.alt}</dd></dl>
          <CashChart label="원래 판과 바꾼 판의 월말 통장" lines={lines} marks={alt.at > 0 ? [{ m: alt.at, text: '여기서부터 달라짐' }] : []} />
          {alt.at >= 0 && <p className="note" style={{ marginTop: 10 }}><b>왜 달라졌나.</b> {alt.why.until}개월차까지 견주면 {whyText(alt.why)}</p>}
          <Diff a={s} b={alt.state} />
          <p className="tiny" style={{ marginTop: 8 }}>{alt.at < 0 ? '두 판의 장부가 끝까지 같습니다. 이 선택은 결과에 영향을 주지 않았습니다.' : alt.at <= 1 ? '첫 달부터 달라졌습니다.' : `${alt.at}개월차 장부부터 달라졌습니다. 그 전 ${alt.at - 1}개월은 완전히 같습니다.`} 시장과 사건은 그대로지만, 심사와 계약의 확률은 팀의 충족률과 문서화에 따라 달라집니다. 나머지는 원래 결정을 따랐고, 원래 판이 끝난 뒤의 달은 기본 선택으로 이어 갔습니다.</p>
          {alt.state.fallbacks.length > 0 && <details><summary>그대로 따라 할 수 없던 결정 {alt.state.fallbacks.length}건</summary><ul>{alt.state.fallbacks.slice(0, 12).map((f, i) => <li key={i} className="tiny num">{f.month}개월차 {f.what}: {f.why}</li>)}</ul></details>}
        </section>
      )}
      {tab === 'pick' && (
        <section className="sec">
          <h2 className="hd2">다른 결정 고르기</h2>
          {top.length > 0 && pick(top)}
          <details open={!top.length}><summary>바꿔 볼 수 있는 결정 모두 {all.length}개</summary>{pick(all.slice().sort((a, b) => a.month - b.month))}</details>
        </section>
      )}
      {tab === 'go' && p && alt && (
        <section className="sec">
          <h2>{p.title}</h2>
          <p className="sub" style={{ margin: '6px 0 14px' }}>{at(p)}의 선택을 ‘{p.alt}’{particle(p.alt, '으로/로')} 바꾼 새 판을 엽니다. 원래 판은 바뀌지 않습니다.</p>
          <div className="stack">
            <Btn wide main onClick={go2}>{p.kind === 'habit' || p.month === 0 ? '첫 달부터 직접 해 보기' : `${p.month}개월차 다음부터 직접 해 보기`}</Btn>
            <Btn wide onClick={keep} disabled={!!kept}>{kept ? '따로 저장했습니다' : '이 비교 결과를 기록에 남기기'}</Btn>
          </div>
        </section>
      )}
    </Shell>
  )
}

export function Diff({ a, b }: { a: GameState; b: GameState }) {
  const x = a.outcome!, y = b.outcome!
  const rows: [string, string, string, number][] = [
    ['결말', endingOf(a).title, endingOf(b).title, 0], ['버틴 달', `${x.month}개월`, `${y.month}개월`, y.month - x.month], ['마지막 현금', wonShort(x.finalCash), wonShort(y.finalCash), y.finalCash - x.finalCash],
    ['가장 얇던 통장', wonShort(x.minCash), wonShort(y.minCash), y.minCash - x.minCash], ['매출 합계', wonShort(x.totalRevenue), wonShort(y.totalRevenue), y.totalRevenue - x.totalRevenue], ['점수', num(x.score), num(y.score), y.score - x.score],
  ]
  return <table className="t num" style={{ marginTop: 12 }}><thead><tr><th>항목</th><th>원래 판</th><th>바꾼 판</th></tr></thead><tbody>{rows.map(r => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td style={{ textShadow: 'var(--thick) 0 currentColor', color: r[3] > 0 ? 'var(--navy)' : r[3] < 0 ? 'var(--stamp)' : undefined }}>{r[2]}{r[3] > 0 ? ' ▲' : r[3] < 0 ? ' ▼' : ''}</td></tr>)}</tbody></table>
}
