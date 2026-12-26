import { useState } from 'react'
import { CONTEXTS, DIFFICULTIES, SCENARIO, SECTORS, SKILL_NAMES, contextOf, normalizeSeed, sectorOf, seedFromNumber, type PaceId, type SectorId, type Skill } from '../../engine'
import { Btn, Dock, Options, RadioTiles, Seg, Shell, Talk, Tags } from '../components/common'
import { Face, FounderScene, Pix, SectorScene, Typed, VaultScene } from '../pixel/Scenes'
import type { ArtId } from '../pixel/art'
import { founderKind, founderLook, lookOf, type FounderKind } from '../pixel/people'
import { deskOf, founderOf, randomSeed, recontext, setDraft, useApp } from '../store'
import { won, wonShort } from '../text'

/* ───────── 판 정하기 ───────── */
const SAY_CAPITAL: Record<number, string> = {
  3000: '퇴직금이 전부다. 석 달 안에 첫 돈이 들어와야 한다.', 10000: '1억원. 많아 보이지만 급여일 몇 번이면 사라진다.',
  30000: '3억원. 사람을 더 뽑고 싶어진다. 그게 함정일 수도 있다.', 100000: '투자까지 받아 10억원. 지분 20%는 이미 내 것이 아니다.',
}
export function Setup() {
  const { app, set, go, goBack } = useApp()
  const d = app.draft, still = !app.prefs.motion
  const [seed, setSeed] = useState(d.seed)
  const ok = normalizeSeed(seed)
  const change = (x: Partial<typeof d>) => setDraft(set, () => ({ opened: [], interviews: [], samples: [], rerolls: 0, picks: [], refused: {}, alloc: {}, touched: false, ...x }))
  const cap = SCENARIO.capitals.find(c => c.id === d.capital)!, me = lookOf('founder')
  return (
    <Shell title="어떤 판을 시작할까요" onBack={goBack} step={1}
      view={<VaultScene still={still} capital={d.capital} label={cap.name} mood={d.difficulty} pace={d.pace} look={me} />}
      talk={<Talk name="대표(나)" face={<Face look={me} head s={2.4} expr={d.capital === 3000 ? 'worry' : d.capital >= 30000 ? 'happy' : 'ok'} live={!still} />}><p><Typed text={SAY_CAPITAL[d.capital] ?? cap.desc} still={still} /></p></Talk>}
      dock={<Dock><Btn main onClick={() => go('founder')}>대표 정하기</Btn></Dock>}>
      <section className="sec"><h2 className="hd2">자본금</h2>
        <Seg label="자본금" value={d.capital} onPick={v => change({ capital: v })} list={SCENARIO.capitals.map(c => ({ id: c.id, name: c.name.replace('원', '') }))} />
        <p className="sub" style={{ marginTop: 8 }}>{cap.desc}</p></section>
      <section className="sec"><h2 className="hd2">난이도</h2>
        <Seg label="난이도" value={d.difficulty} onPick={v => change({ difficulty: v })} list={DIFFICULTIES.map(x => ({ id: x.id, name: x.name }))} />
        <p className="sub" style={{ marginTop: 8 }}>{DIFFICULTIES.find(x => x.id === d.difficulty)!.desc}</p></section>
      <section className="sec"><h2 className="hd2">판의 길이</h2>
        <Seg label="판의 길이" value={d.months ?? 60} onPick={v => change({ months: v === 12 ? 12 : undefined })} list={[{ id: 60, name: '다섯 해' }, { id: 12, name: '한 해' }]} />
        <p className="sub" style={{ marginTop: 8 }}>{d.months ? '열두 번의 급여일만 넘기면 됩니다. 짧은 대신 폭풍이 두 번 옵니다.' : '예순 번의 급여일을 넘기는 본판입니다. 폭풍은 해마다 옵니다.'}</p></section>
      <section className="sec"><h2 className="hd2">진행 속도</h2>
        <Seg label="진행 속도" value={d.pace} onPick={v => setDraft(set, () => ({ pace: v as PaceId }))} list={SCENARIO.paces.map(x => ({ id: x.id as PaceId, name: x.name }))} />
        <p className="sub" style={{ marginTop: 8 }}>{SCENARIO.paces.find(x => x.id === d.pace)!.desc}</p></section>
      <details className="sec">
        <summary>시드 직접 정하기</summary>
        <label className="sub" htmlFor="seed">시드가 같으면 지원자 10명과 시장이 같습니다.</label>
        <div className="row" style={{ marginTop: 6 }}>
          <input id="seed" type="text" value={seed} maxLength={16} autoComplete="off" autoCapitalize="characters" spellCheck={false} onChange={e => { setSeed(e.target.value); const n = normalizeSeed(e.target.value); if (n) change({ seed: n }) }} />
          <Btn small onClick={() => { const s = randomSeed(); setSeed(s); change({ seed: s }) }}>새로</Btn>
        </div>
        {!ok && <p role="alert" style={{ color: 'var(--stamp)', marginTop: 6 }}>영문자, 숫자, 하이픈으로 4~16자를 적어 주세요. 지금은 {d.seed}를 씁니다.</p>}
      </details>
    </Shell>
  )
}

/* ───────── 대표 ───────── */
const AXES: Skill[] = ['ENG', 'AI', 'OPS', 'SEC', 'UX', 'DOMAIN', 'SALES', 'PM', 'FIN', 'QA', 'LEARN', 'DOC']
export function Founder() {
  const { app, set, go, goBack } = useApp()
  const d = app.draft, R = SCENARIO.founderPoints, still = !app.prefs.motion
  const [own, setOwn] = useState(!SCENARIO.founderPresets.some(p => p.id === d.preset))
  const used = Object.values(d.points).reduce((a, b) => a + (b ?? 0), 0), axes = Object.values(d.points).filter(v => (v ?? 0) > 0).length
  const skills = founderOf(d), kind = founderKind(d.points), preset = SCENARIO.founderPresets.find(p => p.id === d.preset)
  const bump = (k: Skill, v: number) => setDraft(set, x => {
    const cur = x.points[k] ?? 0, n = Math.max(0, Math.min(R.maxPerAxis, cur + v, cur + (R.total - used)))
    if (cur === 0 && n > 0 && axes >= R.axes) return {}
    const points = { ...x.points, [k]: n }
    if (!n) delete points[k]
    return { points, preset: 'own', touched: false }
  })
  return (
    <Shell title="당신은 어떤 대표인가요" onBack={goBack} step={2}
      view={<FounderScene kind={kind} name={d.companyName.trim() || '이름 없는 회사'} still={still} />}
      talk={<Talk name={preset?.name ?? '나만의 대표'}><p><Typed text={preset?.desc ?? '내 강점은 내가 정한다.'} still={still} /></p></Talk>}
      dock={<Dock note={d.daily ? <>오늘의 한 판<br />{sectorOf(d.sector).name}</> : undefined}>{d.daily ? <Btn main onClick={() => go('resume')}>이력서 10장 펼치기</Btn> : <Btn main onClick={() => go('sector')}>사업 고르기</Btn>}</Dock>}>
      <section className="sec">
        {!own ? (
          <>
            <RadioTiles label="대표 유형" value={d.preset} onPick={v => setDraft(set, () => ({ preset: v, points: { ...SCENARIO.founderPresets.find(p => p.id === v)!.points } as typeof d.points, touched: false }))}
              list={SCENARIO.founderPresets.map(p => ({ id: p.id, name: p.name, pic: <Face look={founderLook(p.id as FounderKind)} head expr={d.preset === p.id ? 'happy' : 'ok'} /> }))} />
            <Tags list={Object.entries(preset?.points ?? {}).map(([k, v]) => ({ text: `${SKILL_NAMES[k as Skill]} +${v}`, tone: 'good' as const }))} />
            <button type="button" className="link" onClick={() => setOwn(true)}>강점 세 가지에 {R.total}점 직접 나누기</button>
          </>
        ) : (
          <>
            <div className="row between"><h2>남은 점수 {R.total - used}</h2><span className="sub">{axes}/{R.axes}가지</span></div>
            <ul style={{ marginTop: 8 }}>
              {AXES.map(k => {
                const p = d.points[k] ?? 0
                return (
                  <li key={k} className="row" style={{ borderTop: '2px dotted var(--line)', padding: '5px 0' }}>
                    <span className="grow">{SKILL_NAMES[k]} <span className="tiny num">기본 {SCENARIO.founderBase[k]}</span></span>
                    <Btn small onClick={() => bump(k, -5)} disabled={!p} aria-label={`${SKILL_NAMES[k]} 5점 빼기`}>−</Btn>
                    <output className="num" style={{ width: '2.4em', textAlign: 'center', font: 'var(--f3)' }}>{skills[k]}</output>
                    <Btn small onClick={() => bump(k, 5)} disabled={p >= R.maxPerAxis || used >= R.total || (!p && axes >= R.axes)} aria-label={`${SKILL_NAMES[k]} 5점 더하기`}>＋</Btn>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="link" onClick={() => { setOwn(false); setDraft(set, () => ({ preset: 'seller', points: { ...SCENARIO.founderPresets[1].points } as typeof d.points })) }}>준비된 유형에서 고르기</button>
          </>
        )}
      </section>
      <section className="sec">
        <label htmlFor="co"><b>회사 이름</b></label>
        <input id="co" type="text" value={d.companyName} maxLength={30} autoComplete="off" placeholder="이름 없는 회사" style={{ marginTop: 6 }} onChange={e => setDraft(set, () => ({ companyName: e.target.value.slice(0, 30) }))} />
        <p className="tiny" style={{ marginTop: 6 }}>가상 회사 이름만 적어 주세요. 이 브라우저 밖으로 나가지 않습니다.</p>
      </section>
      {!own && <section className="sec"><h2 className="h3">대표의 능력치</h2><div className="stats">{AXES.map(k => <div key={k} className={d.points[k] ? 'up' : ''}><span>{SKILL_NAMES[k]}</span><span className="gauge" aria-hidden="true"><i style={{ width: `${skills[k]}%` }} /></span><b className="num">{skills[k]}</b></div>)}</div></section>}
    </Shell>
  )
}

/* ───────── 사업 ───────── */
const SEC_ART: Record<SectorId, { art: ArtId; name: string; who: string }> = { consumer: { art: 'phone', name: '소비자', who: '앱을 쓰는 사람' }, b2b: { art: 'docs', name: '기업', who: '총무팀 담당자' }, gov: { art: 'stamp', name: '공공', who: '기관 전산 담당' }, mfg: { art: 'wrench', name: '제조', who: '공장 관리자' }, research: { art: 'chip', name: '연구', who: '연구소 책임자' } }
/** 봇에게 똑같이 맡겨 본 결과로 적은 어려움. docs/BALANCE_REPORT.md의 사업별 표에서 왔다. */
const HARD: Record<SectorId, string> = { consumer: '버티기 수월한 편', research: '버티기 수월한 편', b2b: '버티기 보통', mfg: '버티기 까다로운 편', gov: '버티기 가장 어려움' }
export function Sector() {
  const { app, set, go, goBack } = useApp()
  const d = app.draft, sec = sectorOf(d.sector), still = !app.prefs.motion
  const [crew] = useState(() => { try { return deskOf(d).slice(2, 5) } catch { return [] } })
  const price = (id: SectorId) => { const s = sectorOf(id); return s.model === 'saas' ? `고객당 월 ${s.saas!.priceTiers[0]}~${s.saas!.priceTiers[3]}만원` : `계약 ${wonShort(s.amount[0])}~${wonShort(s.amount[1])}` }
  return (
    <Shell title="무엇을 팔 회사인가요" onBack={goBack} step={3}
      view={<SectorScene id={d.sector} crew={crew} still={still} />}
      talk={<Talk name={SEC_ART[d.sector].who}><p><Typed text={sec.why} still={still} /></p></Talk>}
      dock={<Dock note={<>시작 자본<br />{won(d.capital)}</>}><Btn main onClick={() => go('resume')}>이력서 10장 펼치기</Btn></Dock>}>
      <section className="sec">
        <RadioTiles<SectorId> className="five" label="사업 분야" value={d.sector} onPick={v => setDraft(set, x => ({ sector: v, ...recontext(x, sectorOf(v).contexts[0]) }))}
          list={SECTORS.map(s => ({ id: s.id, name: SEC_ART[s.id].name, full: `${SEC_ART[s.id].name}, ${s.name}`, pic: <Pix a={SEC_ART[s.id].art} s={2} /> }))} />
        <h2 style={{ marginTop: 14 }}>{sec.name}</h2>
        <p style={{ marginTop: 4 }}>{sec.pitch}</p>
        <Tags list={[{ text: price(sec.id), tone: 'flat' }, { text: `영업 ${sec.cycle[0]}~${sec.cycle[1]}개월`, tone: 'flat' }, { text: HARD[sec.id], tone: sec.id === 'gov' ? 'bad' : 'flat' }]} />
      </section>
      <section className="sec">
        <h3>첫 고객을 만날 곳</h3>
        <Options label="세부 시장" value={d.context} onPick={v => setDraft(set, x => recontext(x, v))} list={sec.contexts.map(c => ({ id: c, title: CONTEXTS[c].name, desc: contextOf(c).blurb }))} />
      </section>
      <section className="sec">
        <p className="note amber"><b>진짜 위험.</b> {sec.risk}</p>
        <p style={{ marginTop: 10 }} className="sub">자주 막히는 역량: {sec.keySkills.map(k => SKILL_NAMES[k]).join(', ')}</p>
      </section>
    </Shell>
  )
}
export { seedFromNumber }
