import { calendar, chancesMet, eventOf, metPeople, waveOf } from '../../engine'
import { Btn, Dock, Shell, Talk } from '../components/common'
import { Calendar, CalendarKey } from './Play'
import { useEffect } from 'react'
import { Face, Pix, Typed, YearScene } from '../pixel/Scenes'
import { lookOf } from '../pixel/people'
import { sfx } from '../sfx'
import { useApp } from '../store'
import { RivalTally } from './tabs/Storm'
import { COPY, metLine, reviewText, tpl, won, wonFit } from '../text'

export function Review() {
  const { app, go } = useApp()
  const s = app.game!.state, r = s.milestones[s.milestones.length - 1]
  const good = r?.answers.filter(q => q.ok).length ?? 0, n = r?.answers.length ?? 4, still = !app.prefs.motion
  useEffect(() => { if (good >= 3) sfx.fanfare(); else sfx.good() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (!r) return null
  const y = Math.round(r.month / 12), a = s.months.slice((y - 1) * 12, y * 12), b = s.months.slice((y - 2) * 12, (y - 1) * 12)
  const sum = (l: typeof a, k: 'revenue' | 'opNet') => l.reduce((x, m) => x + m[k], 0)
  const luck = chancesMet(s, y * 12 - 11, y * 12), hr = s.log.filter(l => l.month > (y - 1) * 12 && l.month <= y * 12 && ['scouted', 'scoutStay', 'hrPromote'].includes(l.kind))
  const met = metPeople(s, y * 12 - 11, y * 12), moved = s.log.filter(l => l.month > (y - 1) * 12 && l.month <= y * 12 && l.kind === 'moved').length
  const next = waveOf(s, y + 1), wave = r.answers.find(q => q.key === 'wave')
  const race = r.answers.find(q => q.key === 'race'), many = ['', '한', '두', '세', '네', '다섯', '여섯'][n] ?? String(n)
  const line = good >= n ? `${wave ? '파도까지 넘었다. ' : ''}${many} 가지 모두 그렇다고 답할 수 있다.` : wave && !wave.ok ? `‘${wave.p.name}’의 해였다. 넘지는 못했지만 문은 닫지 않았다.` : good >= n - 1 ? '하나만 내년의 숙제로 남긴다.' : good >= 2 ? '반은 했고, 반은 아직이다.' : good === 1 ? '버텼다. 버틴 것 말고는 아직 할 말이 많지 않다.' : '문은 닫지 않았다. 바꿔야 할 것이 많다.'
  return (
    <Shell title={`${y}년을 지나왔습니다`} className="yearend"
      view={<YearScene s={s} good={good} year={y} still={still} />}
      talk={<Talk name="대표(나)" face={<Face look={lookOf('founder')} head s={2.4} expr={good >= 3 ? 'happy' : good >= 2 ? 'ok' : 'worry'} live={!still} />}><p><Typed text={line} still={still} /></p></Talk>}
      dock={<Dock><Btn main onClick={() => go('play', { back: [], tab: 'decide' })}>{y + 1}년차 시작</Btn></Dock>}>
      <div className="stars" role="img" aria-label={`별 ${n}개 가운데 ${good}개`}>{r.answers.map((_, i) => <span key={i} style={{ '--i': i } as React.CSSProperties}><Pix a={i < good ? 'star' : 'star0'} s={4} /></span>)}</div>
      <p className="sub">{calendar(r.month).year}년의 마지막 날, 스스로에게 묻는 {many} 가지입니다. 답은 장부와 기록에서 가져왔습니다.</p>
      <ol style={{ marginTop: 6 }}>
        {r.answers.map(q => (
          <li key={q.key} className="sec row" style={{ alignItems: 'flex-start' }}>
            <Pix a={q.ok ? 'star' : 'star0'} />
            <div><h2>{tpl((COPY.review as Record<string, string>)[`q.${q.key}`], q.p)}</h2>
              <p style={{ marginTop: 4 }}><b style={{ color: q.ok ? 'var(--navy)' : 'var(--stamp)' }}>{q.ok ? '그렇습니다.' : '아직 아닙니다.'}</b> {reviewText(q.key, q.ok, q.p)}</p></div>
          </li>
        ))}
      </ol>
      {race && <section className="sec"><RivalTally s={s} title={`${y}년차에 번 돈`} mine={Number(race.p.mine)} theirs={Number(race.p.theirs)} say={race.ok ? 'lost' : 'won'} /></section>}
      {next && <section className="sec wavecard"><Pix a="wave" s={3} /><div><p className="tiny">내년에 오는 파도</p><h2>{next.name}</h2><p className="sub">{eventOf(next.id).signal} {next.goal ? <>올해 남긴 {wonFit(next.goal)}만큼 내년에도 남기면</> : '한 해 동안 받은 돈이 쓴 돈보다 많으면'} 넘은 것입니다.</p></div></section>}
      <section className="sec">
        <h2 className="hd2">{y}년차</h2>
        <dl className="kv num"><dt>매출</dt><dd>{won(sum(a, 'revenue'))}{b.length ? ` (지난해 ${won(sum(b, 'revenue'))})` : ''}</dd><dt>받은 돈 − 쓴 돈<br /><span className="tiny">대출·투자는 뺐습니다</span></dt><dd style={{ color: sum(a, 'opNet') < 0 ? 'var(--stamp)' : undefined }}>{won(sum(a, 'opNet'))}</dd><dt>연말 통장</dt><dd>{won(s.cash)}</dd>{luck.taken > 0 && <><dt>올해 걸어 본 기회</dt><dd>{luck.taken}번 가운데 {luck.won}번 통함</dd></>}{luck.passed > 0 && <><dt>올해 보낸 기회</dt><dd>{luck.passed}번 가운데 {luck.dodged}번 잘 보냄</dd></>}{met.met > 0 && <><dt>모임에서 만난 사람</dt><dd>{metLine(met)}</dd></>}{moved > 0 && <><dt>인사이동</dt><dd>{moved}명이 자리를 옮김</dd></>}{hr.length > 0 && <><dt>인사 시즌</dt><dd>{[['hrPromote', '새 팀장'], ['scoutStay', '붙잡은 사람'], ['scouted', '떠난 사람']].map(([k, t]) => [t, hr.filter(l => l.kind === k).length] as const).filter(x => x[1]).map(([t, n]) => `${t} ${n}명`).join(', ')}</dd></>}</dl>
        <div style={{ marginTop: 14 }}><Calendar s={s} /><CalendarKey /></div>
      </section>
    </Shell>
  )
}
