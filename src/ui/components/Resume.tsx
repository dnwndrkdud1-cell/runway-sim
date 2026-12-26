import { useState, type ReactNode } from 'react'
import { GRADE_NAME, PROOF_META, SKILLS, SKILL_NAMES, STYLE_META, contextOf, resolveCandidate, resumeOf, skillRange, type EvidenceLevel, type Skill } from '../../engine'
import { num } from '../text'
import { useApp } from '../store'
import { Face, Pix } from '../pixel/Scenes'
import { PROOF_MARK, STYLE_PAPER, lookOf } from '../pixel/people'
import { cx } from './common'
import { FORMS, formOf } from './forms'

export const LEVEL_NAME = ['서류', '면접', '샘플', '함께 일함'] as const

/** 추정 구간. 숨은 값은 절대 넘기지 않고, 근거 단계에 따라 폭이 좁아진다. */
export function SkillEvidence({ seed, id, level, truth, only, limit = 12 }: { seed: string; id: string; level: EvidenceLevel; truth?: Record<Skill, number>; only?: Skill[]; limit?: number }) {
  const [all, setAll] = useState(false)
  const list = SKILLS.filter(k => !only || only.includes(k)).map(k => skillRange(seed, id, k, level, truth?.[k])).sort((a, b) => b.mid - a.mid)
  const show = all ? list : list.slice(0, limit)
  return (
    <div>
      {show.map(r => (
        <div key={r.skill} className={cx('range', `l${level}`)}>
          <span>{SKILL_NAMES[r.skill]}</span>
          <span className="bar" aria-hidden="true"><i style={{ left: `${r.lo}%`, right: `${100 - r.hi}%` }} /></span>
          <span className="v num">{r.lo}~{r.hi}</span>
        </div>
      ))}
      {list.length > limit && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? '접기' : `나머지 ${list.length - limit}가지 역량`}</button>}
    </div>
  )
}

/** 이력서 앞면. 서식은 사람마다 다르고, 사실·주장·조건은 어느 서식에서나 같은 도장으로 구분한다. */
export function ResumeCard({ id, picked, sampled, no }: { id: string; picked?: boolean; sampled?: boolean; no: number }) {
  const c = resolveCandidate(id)!, r = resumeOf(id)!, { app } = useApp(), k = formOf(id), f = FORMS[k], foot = f.foot?.replace('{who}', c.alias)
  const cells: [string, string, ReactNode][] = [['name', f.name, <><b>{c.alias}</b> <span className="tiny">(가상)</span></>], ['job', f.job, c.archetypeName], ['spec', f.spec, r.spec], ['pay', f.pay, <span className="num">월 {num(c.salary)}만원</span>]]
  return (
    <div className={cx('cvbody', `f-${k}`)}>
      <h2 className="sr">이력서</h2>
      <p className="top" aria-hidden="true">{f.art && <Pix a={f.art} s={2} />}<span>{f.top}</span>{f.side && <small>{f.side}</small>}</p>
      <div className="head">
        <div className="pic"><span className="ph"><Face look={lookOf(id)} s={k === 'chat' ? 2 : 3} head={k === 'chat'} pose="hold" expr={picked ? 'happy' : 'ok'} live={app.prefs.motion} /></span>{picked && <span className="hiremark" aria-hidden="true">채용</span>}</div>
        <dl>{cells.map(([key, name, v]) => <div key={key} className={key}><dt>{name}</dt><dd><span>{v}</span></dd></div>)}</dl>
      </div>
      <ul className="claims">
        {r.claims.map((k, i) => (
          <li key={i}><span className={cx('mark', k.kind === 'claim' && 'claim')}>{k.kind === 'claim' ? '주장' : '사실'}</span><span>{k.text}{k.verify && <span className="tiny" style={{ display: 'block' }}>확인할 자료: {k.verify}</span>}</span></li>
        ))}
        {sampled && <li><span className="mark ok">샘플</span><span>{r.sampleResult}</span></li>}
        <li><span className="mark term">조건</span><span>{r.terms.join('. ')}{r.terms.length ? '.' : ''}<span className="tiny" style={{ display: 'block' }}>{r.termNote}</span></span></li>
        <li><span className="mark limit">한계</span><span>{r.limit}</span></li>
      </ul>
      {foot && <p className="foot" aria-hidden="true">{k === 'poster' ? [0, 1, 2, 3, 4, 5].map(i => <span key={i}>{foot}</span>) : foot}</p>}
      <p className="tiny who3">서식은 {f.title}, 얼굴은 {STYLE_PAPER[c.style]}({STYLE_META[c.style].name}), {PROOF_MARK[c.proof]}({PROOF_META[c.proof].name})입니다. 옷과 소품은 직무를 뜻합니다. {no}번 서류, {c.baseId}</p>
    </div>
  )
}

interface Ask { level: EvidenceLevel; left: { interviews: number; samples: number }; onInterview?: () => void; onSample?: () => void }
const AskRow = ({ level, left, onInterview, onSample }: Ask) => (onInterview || onSample) ? (
  <div className="row" style={{ marginTop: 12 }}>
    <button type="button" className="btn small grow" disabled={level >= 1 || !left.interviews} onClick={onInterview}><Pix a="mail" />{level >= 1 ? '면접함' : '면접하기'}<small>{left.interviews}번</small></button>
    <button type="button" className="btn small grow" disabled={level >= 2 || !left.samples} onClick={onSample}><Pix a="check" s={1.5} />{level >= 2 ? '샘플 봄' : '작업 샘플'}<small>{left.samples}번</small></button>
  </div>
) : null

/** 추정 역량과 그 폭을 좁히는 방법 */
export function ResumeSkills({ seed, id, ...ask }: { seed: string; id: string } & Ask) {
  return (
    <section>
      <div className="row between"><h2>추정 역량</h2><span className="sub">{LEVEL_NAME[ask.level]} 기준 ±{[15, 9, 4, 4][ask.level]}</span></div>
      <div style={{ marginTop: 8 }}><SkillEvidence seed={seed} id={id} level={ask.level} limit={6} /></div>
      <AskRow {...ask} />
      <p className="tiny" style={{ marginTop: 8 }}>면접은 구간을 ±9로, 작업 샘플은 ±4로 좁힙니다. 능력이 바뀌지는 않습니다.</p>
    </section>
  )
}
/** 면접 질문과 답, 작업 샘플 */
export function ResumeTalk({ id, ...ask }: { id: string } & Ask) {
  const r = resumeOf(id)!
  return (
    <section>
      <h2>{ask.level >= 1 ? '면접에서 나온 답' : '면접에서 물어볼 것'}</h2>
      {r.questions.map((q, i) => (
        <div key={i} className="qa">
          <p className="q">{q.q}</p>
          {ask.level >= 1 ? <p className="a">{q.a}</p> : <p className="a off">{ask.onInterview ? (ask.left.interviews ? '면접하면 답을 들을 수 있습니다.' : '면접 세 번을 모두 써서 답을 들을 수 없습니다.') : '면접하지 않아 답을 모릅니다.'}</p>}
        </div>
      ))}
      <div className="qa"><p className="q">작업 샘플: {r.sampleTask}</p><p className={cx('a', ask.level < 2 && 'off')}>{ask.level >= 2 ? r.sampleResult : ask.onSample && !ask.left.samples ? '작업 샘플 두 번을 모두 썼습니다.' : '아직 받아 보지 않았습니다.'}</p></div>
      <AskRow {...ask} />
    </section>
  )
}
/** 이 시장과의 궁합, 본인이 쓴 회고 */
export function ResumeFit({ id, degree }: { id: string; degree?: boolean }) {
  const c = resolveCandidate(id)!, r = resumeOf(id)!
  return (
    <>
      <section className="sec">
        <h2>{contextOf(c.context).name}: {GRADE_NAME[c.grade]}</h2>
        <p>{r.contextNote}</p>
        <p className="tiny" style={{ marginTop: 6 }}>이 시장에서 확인할 것: {r.gate}</p>
      </section>
      <section className="sec">
        <h2>본인이 쓴 회고</h2>
        <p>{r.retro}</p>
        <p style={{ marginTop: 8 }}><b>스스로 적은 약점.</b> {r.weak}</p>
        <p className="tiny" style={{ marginTop: 8 }}>{STYLE_META[c.style].name}. {STYLE_META[c.style].hint} {PROOF_META[c.proof].name}: {PROOF_META[c.proof].tell}.</p>
        {degree && <p className="tiny" style={{ marginTop: 8 }}>학위 정보: 이 게임의 데이터에 없습니다. 이 표시를 켜거나 꺼도 계산은 같습니다.</p>}
      </section>
    </>
  )
}
/** 한 장으로 이어 보는 상세 (게임 중 추가 채용에서 쓴다) */
export function ResumeDetail({ seed, id, level }: { seed: string; id: string; level: EvidenceLevel }) {
  const ask = { level, left: { interviews: 0, samples: 0 } }
  return <div><div className="sec"><ResumeSkills seed={seed} id={id} {...ask} /></div><div className="sec"><ResumeTalk id={id} {...ask} /></div><ResumeFit id={id} /></div>
}
