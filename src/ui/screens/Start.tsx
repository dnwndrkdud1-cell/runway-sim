import { useLayoutEffect, useRef, useState } from 'react'
import { SCENARIO, contextOf, dailyOf, dealDeck, difficultyOf } from '../../engine'
import { ENGINE_VERSION } from '../../engine/version'
import { decodeChallenge, encodeChallenge, weeklySeed } from '../../state/challenge'
import { Btn, Icon, Sheet } from '../components/common'
import { DailySheet } from '../components/Daily'
import { dayKey, readDaily, streakOf } from '../daily'
import { Pix, TitleScene, Typed } from '../pixel/Scenes'
import { newDraft, useApp } from '../store'
import { RankingSheet } from './Ranking'
import { changedText, rulesNote, wonShort } from '../text'

/** 시작 화면에 서 있는 사람들. 날마다 다른 지원자 셋이 나온다. */
const today = dealDeck({ seed: `DAY-${Math.floor(Date.now() / 86400000) % 9000 + 1000}`, difficulty: 'normal', capital: 10000 }, 1).ids
const CREW = [today[1], today[4], today[7]]
const MORE = [{ to: 'rules', name: '1분 규칙', art: 'book' }, { to: 'records', name: '지난 기록', art: 'cal' }, { to: 'codex', name: '도감', art: 'scroll' }, { to: 'sources', name: '출처', full: '계산법과 출처', art: 'calc' }] as const

/** 주소에 담겨 온 창은 처음 한 번만 연다. 판을 마치고 돌아왔을 때 다시 뜨지 않는다. */
let greeted = false
export function Start({ code, daily }: { code?: string; daily?: boolean }) {
  const { app, set, go, vault } = useApp()
  const [ask, setAsk] = useState<'code' | 'challenge' | 'daily' | 'ranking' | null>(() => { const x = greeted ? null : code ? 'code' : daily ? 'daily' : null; greeted = true; return x })
  const [text, setText] = useState(code ?? '')
  const [err, setErr] = useState('')
  const cur = vault.current()
  const slot = cur ? vault.list().find(x => x.id === cur) : undefined
  const live = app.game && app.game.state.phase !== 'ended' ? { turn: app.game.state.turn, name: app.game.state.companyName } : slot && !slot.ending ? { turn: slot.turn, name: slot.name } : null
  const drafting = app.draft.opened.length > 0 && !live
  const resume = () => {
    if (app.game && app.game.state.phase !== 'ended') return go('play')
    const r = cur ? vault.get(cur) : null
    if (!r || !r.ok) { vault.setCurrent(null); set(a => ({ ...a, notice: { text: r && !r.ok ? r.why : '저장된 판이 없습니다', tone: 'bad' } })); return }
    set(a => ({ ...a, game: { id: r.save.id, run: r.save.run, state: r.state, pace: r.save.pace ?? a.draft.pace, parent: r.save.parent }, plan: null, notice: r.restored ? { text: '저장이 손상되어 바로 전 달로 되돌렸습니다', tone: 'info' } : r.changed ? { text: changedText(r), tone: 'info' } : rulesNote(r.save.run.config) && r.state.phase !== 'ended' ? { text: rulesNote(r.save.run.config), tone: 'info' } : null }))
    go(r.state.phase === 'ended' ? 'end' : 'play')
  }
  const begin = (x: Parameters<typeof newDraft>[0] = {}) => { set(a => ({ ...a, draft: newDraft({ pace: a.draft.pace, ...x }) })); go(x.tutorial ? 'sector' : 'setup') }
  const useCode = () => {
    const r = decodeChallenge(text)
    if (!r.ok) return setErr(r.why)
    setAsk(null)
    // 기존 R4 코드에는 버전 필드가 없으므로 새 초안의 기본값을 덮어쓴다.
    begin({ scenarioVersion: undefined, ...r.value })
  }
  const wk = weeklySeed(new Date()), [now] = useState(() => dayKey(new Date())), day = dailyOf(now), run = streakOf(readDaily(vault), now)
  const beginDaily = () => { set(a => ({ ...a, draft: newDraft({ pace: 'standard', seed: day.config.seed, difficulty: day.config.difficulty, capital: day.config.capital, months: 12, daily: now, sector: day.sector, context: day.context }) })); go('founder') }
  const box = useRef<HTMLDivElement>(null), [menu, setMenu] = useState(330)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const fit = () => setMenu(el.offsetHeight)
    fit()
    if (typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const still = !app.prefs.motion
  return (
    <main className="title">
      <TitleScene crew={CREW} still={still} menu={menu}><p className="logo-sub"><span className="sr">RUNWAY, </span>창업자 생존일지<small> 가칭</small></p></TitleScene>
      <div className="menu" ref={box}>
        <div className="talk">
          <h1><Typed text={'이력서 10장, 현금 1억.\n당신의 회사는 몇 개월 버틸까?'} still={still || app.prefs.seenIntro} onDone={() => { if (!app.prefs.seenIntro) set(a => ({ ...a, prefs: { ...a.prefs, seenIntro: true } })) }} /></h1>
          <p className="cashline"><span><Pix a="coin" />통장 잔액 100,000,000원</span><span><Pix a="cal" s={1.5} />급여일 D-30</span></p>
        </div>
        {live ? (
          <>
            <Btn main wide onClick={resume}><Pix a="plane" />이어하기<small>{live.name}, {live.turn + 1}개월차</small></Btn>
            <Btn wide onClick={() => begin()}>새 회사 차리기</Btn>
          </>
        ) : (
          <>
            {drafting && <Btn main wide onClick={() => go('resume')}><Pix a="docs" />이력서 책상으로 돌아가기</Btn>}
            <Btn main={!drafting} wide onClick={() => begin()}>{!drafting && <Pix a="stamp" />}대표가 되기</Btn>
          </>
        )}
        <Btn red wide onClick={() => setAsk('daily')}><Pix a="flame" />오늘의 한 판<small>열두 달, {difficultyOf(day.config.difficulty).name}{run ? `, ${run}일째` : ''}</small></Btn>
        <div className="row">
          <Btn wide onClick={() => begin({ tutorial: true, difficulty: 'story', capital: 10000 })}>연습판<small>폭풍 없이</small></Btn>
          <Btn wide onClick={() => { setErr(''); setAsk('challenge') }}>도전 과제</Btn>
        </div>
        <nav className="icons" aria-label="더 보기">
          <button type="button" className="rank-open" onClick={() => setAsk('ranking')}><Pix a="trophy" />랭킹</button>
          {MORE.map(m => <button key={m.to} type="button" aria-label={'full' in m ? m.full : undefined} onClick={() => go(m.to)}><Pix a={m.art} />{m.name}</button>)}
          <button type="button" aria-pressed={app.prefs.sound} onClick={() => set(a => ({ ...a, prefs: { ...a.prefs, sound: !a.prefs.sound } }))}><Icon n={app.prefs.sound ? 'sound' : 'mute'} />소리 {app.prefs.sound ? '켜짐' : '꺼짐'}</button>
        </nav>
        <claude-share />
        <p className="tiny">게임 속 인물과 사건은 허구입니다. 공시 비교는 별도입니다.<br />기획 세종AI연구센터 · v{ENGINE_VERSION}</p>
      </div>
      {ask === 'ranking' && <RankingSheet onClose={() => setAsk(null)} />}
      {ask === 'daily' && <DailySheet today={now} onStart={beginDaily} onClose={() => setAsk(null)} />}
      {ask === 'challenge' && (
        <Sheet title="도전 과제" onClose={() => setAsk(null)}>
          <p className="sub" style={{ marginBottom: 12 }}>같은 지원자, 같은 시장, 같은 폭풍으로 시작합니다. 정답은 없습니다.</p>
          <div className="opts">
            <button type="button" className="opt plain" onClick={() => begin({ seed: wk.seed })}><b>이번 주 공통 시장</b><p>{wk.year}년 {wk.week}주차. 이번 주에는 모두 같은 이력서 10장을 받습니다.</p></button>
            {SCENARIO.challenges.map(c => (
              <button key={c.id} type="button" className="opt plain" onClick={() => begin({ seed: c.seed, difficulty: c.difficulty as 'normal', capital: c.capital, ...('months' in c && c.months ? { months: 12 as const } : {}), ...(c.id === 'C3' ? { sector: 'gov' as const, context: 2 } : {}) })}>
                <b>{c.name}</b><p>{c.rule}</p><span className="tags"><span className="tag">{difficultyOf(c.difficulty as 'normal').name}</span><span className="tag">자본 {wonShort(c.capital)}</span>{'months' in c && c.months ? <span className="tag">열두 달</span> : null}{c.id === 'C3' && <span className="tag">{contextOf(2).name}</span>}</span>
              </button>
            ))}
            <button type="button" className="opt plain" onClick={() => setAsk('code')}><b>친구의 도전 코드 입력</b><p>코드에는 시드, 난이도, 자본금, 판의 길이만 들어 있습니다.</p></button>
          </div>
        </Sheet>
      )}
      {ask === 'code' && (
        <Sheet title="도전 코드로 시작" onClose={() => setAsk(null)}>
          <label className="sub" htmlFor="code">코드</label>
          <input id="code" type="text" value={text} maxLength={60} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder={encodeChallenge({ seed: 'K7QD-2M9X', difficulty: 'normal', capital: 10000 })} onChange={e => { setText(e.target.value); setErr('') }} onKeyDown={e => { if (e.key === 'Enter') useCode() }} />
          {err && <p role="alert" style={{ color: 'var(--stamp)', marginTop: 8, fontSize: 15 }}>{err}</p>}
          <div style={{ marginTop: 14 }}><Btn main wide onClick={useCode} disabled={!text.trim()}>이 조건으로 시작</Btn></div>
        </Sheet>
      )}
    </main>
  )
}
