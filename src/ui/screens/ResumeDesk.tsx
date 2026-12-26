import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { GRADE_NAME, ROLES, ROLE_NAMES, SKILL_NAMES, estimateSkills, offerAccepted, offerSalary, resolveCandidate, resumeOf, roleSkill, skillRange, type Role } from '../../engine'
import { Btn, Dock, IndexTabs, Seg, Sheet, Shell, Switch, Talk, cx } from '../components/common'
import { Face, InterviewScene, Pix, Typed } from '../pixel/Scenes'
import { lookOf } from '../pixel/people'
import { sfx } from '../sfx'
import { Coach } from '../components/Coach'
import { LEVEL_NAME, ResumeCard, ResumeFit, ResumeSkills, ResumeTalk } from '../components/Resume'
import { configOf, deskOf, levelOf, setDraft, useApp } from '../store'
import { useDraftSave } from './useDraftSave'
import { num, won } from '../text'

const MAX_I = 3, MAX_S = 2
type Sort = Role | 'pay'
type Leaf = 'cv' | 'skill' | 'talk' | 'fit'

/** 면접장. 무대에서 한 명씩 만나고, 아래 서류철에서 이력서·역량·면접 답을 넘겨 본다. */
export function ResumeDesk() {
  const { app, set, go, goBack } = useApp()
  const d = app.draft, config = configOf(d), seed = config.seed, still = !app.prefs.motion
  const ids = useMemo(() => deskOf(d), [d.seed, d.difficulty, d.capital, d.context, d.rerolls, d.tutorial]) // eslint-disable-line react-hooks/exhaustive-deps
  const [at, setAt] = useState(0)
  const [view, setView] = useState<'card' | 'table'>('card')
  const [by, setBy] = useState<Sort>('pay')
  const [returning, setReturning] = useState(false)
  const [leaf, setLeaf] = useState<Leaf>('cv')
  const [more, setMore] = useState(false)
  const [dir, setDir] = useState(1)
  const [mark, setMark] = useState(0)
  /** 지금 들려오는 말: 자기소개, 면접 답, 샘플 결과, 채용·보류 */
  const [say, setSay] = useState<{ id: string; kind: 'hi' | 'answer' | 'sample' | 'in' | 'out'; n: number }>({ id: '', kind: 'hi', n: 0 })
  const [talk, setTalk] = useState(0), [cheer, setCheer] = useState(0)
  const strip = useRef<HTMLDivElement>(null), drag = useRef<{ x: number; y: number } | null>(null)
  const id = ids[Math.min(at, ids.length - 1)], c = resolveCandidate(id)!, r = resumeOf(id)!
  const picked = d.picks.some(p => p.id === id), opened = new Set(d.opened), level = levelOf(d, id)
  const unread = ids.filter(x => !opened.has(x)).length
  const left = { interviews: MAX_I - d.interviews.length, samples: MAX_S - d.samples.length }

  useEffect(() => { if (!d.opened.includes(id)) setDraft(set, x => ({ opened: [...x.opened, id] })) }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  useDraftSave(d)
  useLayoutEffect(() => {
    const s = strip.current, b = s?.children[at] as HTMLElement | undefined
    if (s && b) s.scrollTo({ left: b.offsetLeft - s.clientWidth / 2 + b.clientWidth / 2, behavior: still ? 'auto' : 'smooth' })
  }, [at, view, still])

  const jump = (i: number) => {
    const n = Math.max(0, Math.min(ids.length - 1, i))
    if (n === at) return
    setDir(n > at ? 1 : -1)
    sfx.page()
    setAt(n)
    setMark(0)
  }
  // 화살표 키로 지원자를 넘긴다 (색인표나 입력 칸 안에서는 쓰지 않는다)
  const turn = useRef(jump)
  turn.current = jump
  useEffect(() => {
    if (view !== 'card') return
    const key = (e: KeyboardEvent) => { if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !(e.target as Element | null)?.closest?.('[role=tablist],[role=dialog],input,textarea')) { e.preventDefault(); turn.current(at + (e.key === 'ArrowRight' ? 1 : -1)) } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [at, view])
  const speak = (kind: typeof say.kind) => { setSay(s => ({ id, kind, n: s.n + 1 })); if (kind === 'answer' || kind === 'sample') setTalk(v => v + 1) }
  const toggle = (x: string) => setDraft(set, q => ({ picks: q.picks.some(p => p.id === x) ? q.picks.filter(p => p.id !== x) : [...q.picks, { id: x, offer: 'standard' }], touched: false }))
  const toggleHere = () => { toggle(id); speak(picked ? 'out' : 'in'); setCheer(v => v + 1); if (picked) sfx.bad(); else { sfx.hire(); setMark(v => v + 1) } }
  const interview = () => { speak('answer'); setDraft(set, x => (x.interviews.length < MAX_I && !x.interviews.includes(id) ? { interviews: [...x.interviews, id], touched: false } : {})) }
  const sample = () => { speak('sample'); setDraft(set, x => (x.samples.length < MAX_S && !x.samples.includes(id) ? { samples: [...x.samples, id], touched: false } : {})) }
  const kind = say.id === id ? say.kind : 'hi'
  const line = kind === 'answer' ? r.questions[0].a : kind === 'sample' ? r.sampleResult : kind === 'in' ? '잘 부탁드립니다. 언제부터 나가면 될까요?' : kind === 'out' ? '알겠습니다. 다른 자리에서 뵙겠습니다.' : r.line
  // 이력서 원본에는 희망 급여를 두고, 비교표와 합계에는 수락한 조건을 쓴다.
  const wages = new Map(d.picks.map(p => {
    const kind = offerAccepted(config, p.id, p.offer) ? p.offer : 'standard'
    return [p.id, offerSalary(resolveCandidate(p.id)!.salary, kind)]
  }))
  const pay = [...wages.values()].reduce((a, v) => a + v, 0)
  const ask = { level, left, onInterview: interview, onSample: sample }
  const swipe = {
    onPointerDown: (e: React.PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY } },
    onPointerUp: (e: React.PointerEvent) => { const q = drag.current; drag.current = null; if (q && Math.abs(e.clientX - q.x) > 56 && Math.abs(e.clientY - q.y) < 40) jump(at + (e.clientX < q.x ? 1 : -1)) },
    onPointerCancel: () => { drag.current = null },
  }
  const card = view === 'card'
  return (
    <Shell className={card ? 'desk' : 'desk compare'} title={`지원자 ${ids.length}명`} onBack={goBack} scrollKey={card ? id + leaf : 'table'}
      right={<div style={{ width: 142, flex: 'none' }}><Seg label="보기 방식" value={view} onPick={setView} list={[{ id: 'card', name: '한 장씩' }, { id: 'table', name: '비교' }]} /></div>}
      view={card && (
        <>
          <InterviewScene id={id} dir={dir} wait={ids.slice(at + 1, at + 3)} hired={picked} talk={talk} cheer={cheer} still={still} name={c.alias} />
          <button type="button" className="arrow l" onClick={() => jump(at - 1)} disabled={at === 0} aria-label="이전 이력서"><Pix a="left" s={3} /></button>
          <button type="button" className="arrow r" onClick={() => jump(at + 1)} disabled={at === ids.length - 1} aria-label="다음 이력서"><Pix a="left" s={3} style={{ transform: 'scaleX(-1)' }} /></button>
          <p className="count num" aria-live="polite"><span>{at + 1}/{ids.length}</span><span className="sr">, {unread ? `아직 ${unread}장을 열어 보지 않았습니다` : '모두 열어 보았습니다'}</span></p>
          {mark > 0 && picked && <span key={mark} className="hired" aria-hidden="true">채용</span>}
        </>
      )}
      talk={card && <Talk name={`${c.alias}, ${c.archetypeName}`}>{kind === 'answer' && <p className="tiny">{r.questions[0].q}</p>}{kind === 'sample' && <p className="tiny">작업 샘플: {r.sampleTask}</p>}<p><Typed key={`${id}${kind}${say.n}`} text={line} still={still} /></p></Talk>}
      over={card && (
        <div className="who" ref={strip} role="group" aria-label="지원자 고르기">
          {ids.map((x, i) => {
            const k = resolveCandidate(x)!, on = wages.has(x)
            return <button key={x} type="button" aria-current={i === at} className={cx(opened.has(x) && 'open', on && 'in')} onClick={() => jump(i)}><Face look={lookOf(x)} head expr={on ? 'happy' : 'ok'} /><span className="sr">{i + 1}번 </span><b>{k.alias}</b><span className="sr">, 월 {wages.get(x) ?? k.salary}만원{on ? ', 채용 예정' : ''}{opened.has(x) ? '' : ', 미열람'}</span></button>
          })}
        </div>
      )}
      tabs={card && <IndexTabs label="지원 서류" panel="sheet" at={leaf} onPick={v => setLeaf(v as Leaf)} list={[{ id: 'cv', name: '이력서', icon: 'paper' }, { id: 'skill', name: '역량', icon: 'star' }, { id: 'talk', name: '면접', icon: 'mail', done: level >= 1 }, { id: 'fit', name: '궁합', icon: 'puzzle' }]} />}
      dock={(
        <Dock note={!card && d.picks.length ? <>{d.picks.length}명<br />월 {num(pay)}만원</> : undefined}>
          {card && <Btn onClick={toggleHere} aria-pressed={picked}><Pix a="stamp" />{picked ? `${c.alias} 빼기` : `${c.alias} 뽑기`}</Btn>}
          <Btn main onClick={() => go('team')} disabled={!d.picks.length}>{d.picks.length ? <>팀 짜기{card && <small>{d.picks.length}명 {num(pay)}만</small>}</> : <span style={{ font: '15px/1.3 var(--dot)' }}>한 명 이상 골라 주세요</span>}</Btn>
        </Dock>
      )}>
      {card ? (
        <article key={id} className="leaf" aria-label={`${at + 1}번 지원자 ${c.alias}`} {...swipe} style={{ '--from': `${dir * 28}px` } as React.CSSProperties}>
          {leaf === 'cv' && <ResumeCard id={id} no={at + 1} picked={picked} sampled={d.samples.includes(id)} />}
          {leaf === 'skill' && <ResumeSkills seed={seed} id={id} {...ask} />}
          {leaf === 'talk' && <ResumeTalk id={id} {...ask} />}
          {leaf === 'fit' && <ResumeFit id={id} degree={app.prefs.degree} />}
          <div className="cardfoot between">
            <Btn small onClick={() => jump(at - 1)} disabled={at === 0} aria-label="앞 사람"><Pix a="left" />앞 사람</Btn>
            <Btn small onClick={() => jump(at + 1)} disabled={at === ids.length - 1} aria-label="다음 사람">다음 사람<Pix a="left" style={{ transform: 'scaleX(-1)' }} /></Btn>
          </div>
        </article>
      ) : (
        <Compare ids={ids} wages={wages} by={by} setBy={setBy} backTo={returning ? id : undefined}
          onOpen={i => { setReturning(true); setView('card'); setLeaf('cv'); setAt(i) }}
          onToggle={x => { toggle(x); if (wages.has(x)) sfx.bad(); else sfx.hire() }} />
      )}
      {(leaf === 'fit' || !card) && (
        <div className="sec">
          <Switch on={app.prefs.degree} onChange={v => set(a => ({ ...a, prefs: { ...a.prefs, degree: v } }))} title="학위 표시" desc="켜도 꺼도 결과는 같습니다. 이 게임은 한 일로만 판단합니다." />
          <button type="button" className="link" onClick={() => setMore(true)}>지원자를 더 받고 싶다면</button>
        </div>
      )}
      {card && <Coach id="desk" />}
      {more && (
        <Sheet title="추가 모집" onClose={() => setMore(false)}>
          <p>공고를 새로 내면 지원자 4명이 더 옵니다. 모집비 100만원과 한 달 고정비 410만원, 모두 {won(510)}이 듭니다. 지금 책상 위 10명은 그대로 남습니다.</p>
          <p className="tiny" style={{ margin: '8px 0 14px' }}>한 판에 두 번까지 할 수 있습니다. 누가 올지는 시드로 정해져 있어 다시 해도 같은 사람이 옵니다.</p>
          <Btn main wide disabled={d.rerolls >= 2} onClick={() => { setDraft(set, x => ({ rerolls: x.rerolls + 1 })); setMore(false) }}>{d.rerolls >= 2 ? '두 번 모두 썼습니다' : `${won(510)}을 쓰고 4명 더 받기`}</Btn>
        </Sheet>
      )}
    </Shell>
  )
}

/** 근거 비교: 같은 역할 기준으로 나란히 놓고, 어디까지 확인했는지 함께 보여준다. */
function Compare({ ids, wages, by, setBy, backTo, onOpen, onToggle }: {
  ids: string[]; wages: ReadonlyMap<string, number>; by: Sort; setBy: (v: Sort) => void
  backTo?: string; onOpen: (i: number) => void; onToggle: (id: string) => void
}) {
  const { app } = useApp()
  const d = app.draft, seed = configOf(d).seed
  const last = useRef<HTMLButtonElement>(null)
  // 면접 뒤 순서가 바뀌어도 보던 사람을 찾는다. 정렬 단추를 누를 때는 초점을 옮기지 않는다.
  useLayoutEffect(() => {
    const button = last.current
    if (!button) return
    button.focus({ preventScroll: true })
    button.closest('li')?.scrollIntoView({ block: 'center' })
  }, [backTo])
  const rows = ids.map((id, i) => {
    const c = resolveCandidate(id)!, lv = levelOf(d, id), est = estimateSkills(seed, id, lv)
    const top = c.core.slice().sort((a, b) => est[b] - est[a]).slice(0, 2).map(k => skillRange(seed, id, k, lv))
    return { id, i, c, lv, top, salary: wages.get(id) ?? c.salary, fit: by === 'pay' ? 0 : roleSkill(est, d.sector, by), wide: [15, 9, 4, 4][lv] }
  }).sort((a, b) => (by === 'pay' ? a.salary - b.salary : b.fit - a.fit))
  return (
    <section>
      <div className="chips" role="group" aria-label="정렬 기준" style={{ marginBottom: 12 }}>
        <button type="button" className="chip" aria-pressed={by === 'pay'} onClick={() => setBy('pay')}>급여순</button>
        {ROLES.map(r => <button key={r} type="button" className="chip" aria-pressed={by === r} onClick={() => setBy(r)}>{ROLE_NAMES[r]}</button>)}
      </div>
      <ul className="stack">
        {rows.map(({ id, i, c, lv, top, salary, fit, wide }) => {
          const on = wages.has(id)
          return (
            <li key={id} className={cx('offer', on && 'on')}>
              <div className="row between" style={{ alignItems: 'flex-start' }}>
                <span className="photo"><Face look={lookOf(id)} expr={on ? 'happy' : 'ok'} /></span>
                <button type="button" ref={backTo === id ? last : undefined} className="grow" onClick={() => onOpen(i)} style={{ minHeight: 44 }}>
                  <b>{c.alias}</b> <span className="sub">{c.archetypeName}</span><br />
                  <span className="num">월 {num(salary)}만원{salary !== c.salary && ' 수락함'}</span>
                  <span className="tags" style={{ marginTop: 4 }}>
                    {backTo === id && <span className="tag good">보던 이력서</span>}
                    <span className="tag">{GRADE_NAME[c.grade]}</span>
                    <span className="tag">{lv ? `${LEVEL_NAME[lv]}까지 봄` : '서류만 봄'}</span>
                    {!d.opened.includes(id) && <span className="tag bad">미열람</span>}
                  </span>
                </button>
                <Btn small warn={on} onClick={() => onToggle(id)} aria-pressed={on} aria-label={`${c.alias} ${on ? '빼기' : '뽑기'}`}>{on ? '빼기' : '뽑기'}</Btn>
              </div>
              <div style={{ marginTop: 8 }}>
                {by !== 'pay' && <div className={cx('range', `l${lv}`)}><b>{ROLE_NAMES[by]}</b><span className="bar" aria-hidden="true"><i style={{ left: `${Math.max(0, fit - wide)}%`, right: `${100 - Math.min(100, fit + wide)}%` }} /></span><b className="v num">{Math.round(Math.max(0, fit - wide))}~{Math.round(Math.min(100, fit + wide))}</b></div>}
                {top.map(r => <div key={r.skill} className={cx('range', `l${lv}`)}><span>{SKILL_NAMES[r.skill]}</span><span className="bar" aria-hidden="true"><i style={{ left: `${r.lo}%`, right: `${100 - r.hi}%` }} /></span><span className="v num">{r.lo}~{r.hi}</span></div>)}
              </div>
            </li>
          )
        })}
      </ul>
      <p className="tiny" style={{ marginTop: 10 }}>구간은 서류만 봤을 때 ±15, 면접 뒤 ±9, 작업 샘플 뒤 ±4입니다. 순위가 아니라 빈자리를 메울 사람을 찾는 표입니다.</p>
    </section>
  )
}
