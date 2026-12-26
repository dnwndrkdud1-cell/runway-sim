import { useRef, useState, type ReactNode } from 'react'
import evidence from '../../../data/evidence.v1.json' with { type: 'json' }
import { ARCHETYPES, BOTTLENECK_META, BREAK, COEF, CORE_COUNT, DIFFICULTIES, RELICS, RIVALS, SKILL_NAMES, STORM, SUITS, SYNERGY_RULES, TWISTS, coreId, difficultyOf, effectTags, sectorOf, type SectorId } from '../../engine'
import { ENGINE_VERSION, GOVERNANCE_SCENARIO, SCENARIO_VERSION, SCHEMA_VERSION } from '../../engine/version'
import { MAX_BYTES, decodeSave, encodeSave } from '../../state/save'
import type { SlotInfo } from '../../state/storage'
import { Blank, Btn, IndexTabs, Sheet, Shell, Switch, Talk, cx } from '../components/common'
import { BADGES } from '../badges'
import { FORMS } from '../components/forms'
import type { ArtId } from '../pixel/art'
import { CabinetScene, Face, Npc, Pix, SectorScene, Typed } from '../pixel/Scenes'
import { jobLook } from '../pixel/people'
import type { Show } from '../pixel/rooms'
import { saveFile } from '../download'
import { NO_CODEX, NO_PREFS, newDraft, newId, useApp, type Game } from '../store'
import { COPY, changedText, josa, num, rulesNote, rulesTag, wonShort } from '../text'
import { RARE, RELIC_ART } from './tabs/Storm'

/* ───────── 도감 ───────── */
type Page = 'badge' | 'relic' | 'twist' | 'syn' | 'bot' | 'end' | 'job'
const END_ART: Record<string, ArtId> = { insolvent: 'lock', windDown: 'box', acquired: 'bag' }
const SAY: Record<Page, (n: number, of: number) => string> = {
  badge: (n, of) => (n === of ? '훈장을 모두 모았어요. 진열장이 꽉 찼네요.' : n ? `훈장 ${n}개. 빈칸을 보면 다음에 해 볼 일이 보여요.` : '아직 비어 있어요. 첫 급여일을 넘기면 하나가 놓여요.'),
  job: n => (n ? `지금까지 ${n}가지 직무와 함께 일했어요.` : '함께 일한 사람의 자리가 여기 생겨요.'),
  relic: n => (n ? `비법 ${n}개를 써 봤어요. 같은 무늬 셋이면 한 벌이에요.` : '비법은 폭풍을 넘긴 회사에만 열리는 서랍에 있어요.'),
  twist: n => (n ? `폭풍 ${n}가지를 만났어요. 어두운 면에는 늘 밝은 면이 있어요.` : '폭풍이 오면 규칙이 하나 뒤틀려요. 만난 것부터 적어 둘게요.'),
  syn: n => (n ? `조합식 ${n}개를 이뤄 봤어요. 모이면 새 힘이 나요.` : '사람을 잘 섞으면 조합식이 생겨요.'),
  bot: n => (n ? `병목 ${n}가지를 겪었어요. 알면 피할 수 있어요.` : '막힌 곳을 겪으면 푸는 법이 적혀요.'),
  end: n => (n ? `결말 ${n}가지를 만났어요. 같은 끝은 없어요.` : '문을 닫는 것도 결말이에요. 하나씩 모아 봐요.'),
}
const Bank = ({ text, still, k }: { text: string; still: boolean; k: string }) => <Talk name="통장" face={<Npc who="bank" head s={2.4} expr="talk" live={!still} />}><p><Typed key={k} text={text} still={still} /></p></Talk>
export function Codex() {
  const { app, goBack } = useApp()
  const [p, setP] = useState<Page>('badge')
  const c = app.codex, ends = Object.entries(COPY.ending)
  const Item = ({ on, title, desc, hint, pic }: { on: boolean; title: string; desc: string; hint: string; pic: ReactNode }) => <li className={cx('codex', on && 'on')}><span className="frame" aria-hidden="true">{pic}</span><span><b>{on ? title : <><span className="sr">아직 만나지 못함</span><span aria-hidden="true">???</span></>}</b><span className="sub">{on ? desc : hint}</span></span></li>
  const list: { id: Page; name: string; icon: ArtId; n: number; of: number }[] = [
    { id: 'badge', name: '훈장', icon: 'trophy', n: c.badges.length, of: BADGES.length }, { id: 'relic', name: '비법', icon: 'scroll', n: c.relics.length, of: RELICS.length }, { id: 'twist', name: '폭풍', icon: 'storm', n: c.twists.length, of: TWISTS.length }, { id: 'job', name: '직무', icon: 'paper', n: c.jobs.length, of: ARCHETYPES.length }, { id: 'syn', name: '조합', icon: 'puzzle', n: c.synergies.length, of: SYNERGY_RULES.length }, { id: 'bot', name: '병목', icon: 'warn', n: c.bottlenecks.length, of: Object.keys(BOTTLENECK_META).length }, { id: 'end', name: '결말', icon: 'flag', n: c.endings.length, of: ends.length },
  ]
  const cur = list.find(x => x.id === p)!, still = !app.prefs.motion
  const show: Show[] = p === 'badge' ? BADGES.map(b => ({ id: b.id, art: b.art, on: c.badges.includes(b.id) })) : p === 'relic' ? RELICS.map(r => ({ id: r.id, art: RELIC_ART[r.id], on: c.relics.includes(r.id) })) : p === 'twist' ? TWISTS.map(t => ({ id: t.id, art: 'storm', on: c.twists.includes(t.id) })) : p === 'job' ? ARCHETYPES.map(a => ({ id: a.id, look: jobLook(a.id), on: c.jobs.includes(a.id) })) : p === 'syn' ? SYNERGY_RULES.map(r => ({ id: r.id, art: 'puzzle', on: c.synergies.includes(r.id) }))
    : p === 'bot' ? Object.keys(BOTTLENECK_META).map(k => ({ id: k, art: 'warn', on: c.bottlenecks.includes(k) })) : ends.map(([k]) => ({ id: k, art: END_ART[k] ?? 'plane', on: c.endings.includes(k) }))
  return (
    <Shell title="도감" onBack={goBack} scrollKey={p} className="album" view={<CabinetScene list={show} still={still} label={`${cur.name} 진열장. ${cur.of}칸 가운데 ${cur.n}칸이 차 있다.`} />} talk={<Bank k={p} text={SAY[p](cur.n, cur.of)} still={still} />} tabs={<IndexTabs label="도감 종류" panel="sheet" at={p} onPick={v => setP(v as Page)} list={list.map(({ id, name, icon }) => ({ id, name, icon }))} />}>
      <div className="row between"><h2>{cur.name} {cur.n}/{cur.of}</h2><span className="sub">창업 {c.plays}번, 최고 {c.best}개월</span></div>
      <span className="gauge" aria-hidden="true" style={{ display: 'block', margin: '8px 0 12px' }}><i style={{ width: `${(100 * cur.n) / cur.of}%` }} /></span>
      {p === 'job' && <ul className="faces">{ARCHETYPES.map(a => { const on = c.jobs.includes(a.id); return <li key={a.id} className={cx('codex', on && 'on')}><span className="frame" aria-hidden="true"><Face look={jobLook(a.id)} head /></span><b>{on ? a.name : <><span className="sr">아직 만나지 못함</span><span aria-hidden="true">???</span></>}</b></li> })}</ul>}
      <ul className="codexgrid">
        {p === 'badge' && BADGES.map(b => <Item key={b.id} on={c.badges.includes(b.id)} title={b.name} desc={b.desc} hint={b.todo} pic={<Pix a={b.art} s={2} />} />)}
        {p === 'relic' && RELICS.map(r => <Item key={r.id} on={c.relics.includes(r.id)} title={r.name} desc={`${SUITS.find(x => x.id === r.suit)!.name}, ${RARE[r.rare]}. ${r.text}`} hint={`${SUITS.find(x => x.id === r.suit)!.name} 무늬, ${RARE[r.rare]}`} pic={<Pix a={RELIC_ART[r.id]} s={2} />} />)}
        {p === 'twist' && TWISTS.map(t => <Item key={t.id} on={c.twists.includes(t.id)} title={t.name} desc={`${t.body} ${effectTags(t.effects.map(e => (e.k === 'mod' ? { ...e, months: 3 } : e))).map(x => x.text).join(', ')}`} hint="폭풍 전야에 신문이 알려 줍니다" pic={<Pix a="storm" s={2} />} />)}
        {p === 'syn' && SYNERGY_RULES.map(r => <Item key={r.id} on={c.synergies.includes(r.id)} title={r.name} desc={`${r.why} ${r.effect}`} hint={`${r.pair.map(k => SKILL_NAMES[k]).join(' ＋ ')}에서 생깁니다`} pic={<Pix a="puzzle" />} />)}
        {p === 'bot' && Object.entries(BOTTLENECK_META).map(([k, b]) => <Item key={k} on={c.bottlenecks.includes(k)} title={b.name} desc={`${b.effect}. ${b.fix}`} hint="한쪽으로 치우친 팀에서 생깁니다" pic={<Pix a="warn" />} />)}
        {p === 'end' && ends.map(([k, e]) => <Item key={k} on={c.endings.includes(k)} title={e.title} desc={'codex' in e ? e.codex : e.lesson} hint={k === 'insolvent' ? '밀린 돈을 다음 달 안에 갚지 못하면 만납니다' : k === 'oneYear' ? '한 해짜리 판을 끝까지 넘기면 만납니다' : k === 'windDown' || k === 'acquired' ? '판이 끝나기 전에 스스로 마칠 때 만납니다' : '60개월을 넘기면 만납니다'} pic={<Pix a={END_ART[k] ?? 'plane'} />} />)}
      </ul>
      <p className="tiny" style={{ marginTop: 12 }}>{p === 'job' ? '함께 일해 본 직무가 채워집니다. ' : ''}도감은 다음 판의 능력에 영향을 주지 않습니다.</p>
    </Shell>
  )
}

/* ───────── 기록 ───────── */
export function Records() {
  const { app, set, go, goBack, vault } = useApp()
  const [list, setList] = useState<SlotInfo[]>(vault.list())
  const [ask, setAsk] = useState<{ kind: 'wipe' } | { kind: 'del'; id: string; name: string } | null>(null)
  const [p, setP] = useState<'runs' | 'file' | 'pref'>('runs')
  const file = useRef<HTMLInputElement>(null)
  const pref = (x: Partial<typeof app.prefs>) => set(a => ({ ...a, prefs: { ...a.prefs, ...x } }))
  const tell = (t: string, bad = false) => set(a => ({ ...a, notice: { text: t, tone: bad ? 'bad' : 'info' } }))
  const open = (id: string) => {
    const r = vault.get(id)
    if (!r.ok) return tell(r.why, true)
    const game: Game = { id: r.save.id, run: r.save.run, state: r.state, pace: r.save.pace ?? app.draft.pace, parent: r.save.parent }
    if (r.state.phase !== 'ended') vault.setCurrent(id)
    set(a => ({ ...a, game, plan: null, tab: 'decide', printed: 0 }))
    go(r.state.phase === 'ended' ? 'end' : 'play')
    if (r.changed) tell(changedText(r, list.find(x => x.id === id)))
    else if (r.state.phase !== 'ended' && rulesNote(r.save.run.config)) tell(rulesNote(r.save.run.config))
  }
  const out = async (id: string) => {
    const r = vault.get(id)
    if (!r.ok) return tell(r.why, true)
    const ok = await saveFile(`RUNWAY_저장_${r.save.run.config.seed}_${r.save.turn}개월.json`, encodeSave(r.save))
    tell(ok === 'saved' ? '파일로 내보냈습니다' : '이 화면에서는 파일을 저장할 수 없습니다', ok !== 'saved')
  }
  const load = async (f: File | undefined) => {
    if (!f) return
    if (f.size > MAX_BYTES) return tell('파일이 2MB보다 큽니다', true)
    if (!/\.json$/i.test(f.name)) return tell('JSON 저장 파일만 불러올 수 있습니다', true)
    let text = ''
    try { text = await f.text() } catch { return tell('파일을 읽지 못했습니다. 다른 위치로 옮긴 뒤 다시 골라 주세요', true) }
    const r = decodeSave(text)
    if (!r.ok) return tell(r.why, true)
    const id = vault.list().some(x => x.id === r.save.id) ? newId() : r.save.id
    const ok = vault.put({ ...r.save, id }, { score: r.state.outcome?.score })
    setList(vault.list())
    tell(!ok ? '저장 공간이 부족합니다' : `${r.save.run.setup.companyName}, ${r.save.turn}개월 기록을 불러왔습니다${r.changed ? `. ${changedText(r)}` : r.state.phase !== 'ended' && rulesNote(r.save.run.config) ? `. ${rulesNote(r.save.run.config)}` : ''}`, !ok)
  }
  const groups = new Map<string, SlotInfo[]>()
  for (const x of list) { const k = `${x.seed}|${x.difficulty}|${x.capital}`; groups.set(k, [...(groups.get(k) ?? []), x]) }
  const still = !app.prefs.motion, slots: Show[] = [...list.slice(0, 24).map(x => ({ id: x.id, art: x.ending ? END_ART[x.ending] ?? 'trophy' : 'plane' as ArtId, on: true })), ...Array.from({ length: Math.max(0, 12 - list.length) }, (_, i) => ({ id: `empty${i}`, on: false }))]
  const best = list.reduce((m, x) => Math.max(m, x.turn), 0)
  return (
    <Shell title="지난 기록" onBack={goBack} scrollKey={p}
      view={<CabinetScene list={slots} still={still} label={`기록 보관장. ${list.length}개의 판이 있다.`} />}
      talk={<Bank k={`r${list.length}`} still={still} text={list.length ? `회사 ${list.length}곳의 기록이에요. 가장 오래 버틴 건 ${best}개월.` : '아직 빈 장이에요. 첫 회사를 차리면 달마다 채워 둘게요.'} />}
      tabs={<IndexTabs label="기록" panel="sheet" at={p} onPick={v => setP(v as 'runs')} list={[{ id: 'runs', name: '판', icon: 'cal' }, { id: 'file', name: '파일', icon: 'box' }, { id: 'pref', name: '설정', icon: 'gear' }]} />}>
      {!app.durable && <p className="note amber" style={{ marginBottom: 14 }}>이 브라우저에는 저장할 수 없습니다. 창을 닫으면 사라지니 파일로 내보내 주세요.</p>}
      {p === 'runs' && list.length === 0 && <Blank art="cal" title="아직 기록이 없습니다">첫 회사를 차리면 달마다 여기에 저장됩니다.</Blank>}
      {p === 'runs' && [...groups.values()].map(g => (
        <section key={g[0].id} className="sec">
          <p className="tiny num">시드 {g[0].seed}, {difficultyOf(g[0].difficulty as 'normal')?.name}, 자본 {wonShort(g[0].capital)}{g.length > 1 ? `. 같은 시장에서 ${g.length}번` : ''}</p>
          <ul className="runs">
            {g.map(x => (
              <li key={x.id}>
                <button type="button" className="run" onClick={() => open(x.id)}><span className="frame" aria-hidden="true"><Pix a={x.ending ? END_ART[x.ending] ?? 'trophy' : 'plane'} /></span><span><b>{x.name}</b> <span className="num">{x.turn}개월</span>{rulesTag(vault.rules(x.id)) && <span className="tag" style={{ marginLeft: 6 }}>{rulesTag(vault.rules(x.id))}</span>}<br /><span className="sub">{sectorOf(x.sector as SectorId)?.short}, {x.ending ? `${(COPY.ending as Record<string, { title: string }>)[x.ending]?.title}${x.score ? `, ${num(x.score)}점` : ''}` : '진행 중'}</span>{x.parent && <><br /><span className="tiny">되감기: {x.parent.month ? `${x.parent.month}개월차 ` : ''}{x.parent.title}</span></>}</span></button>
                <div className="row wrap" style={{ gap: '0 18px' }}><button type="button" className="link" onClick={() => open(x.id)}>{x.ending ? '결과 보기' : '이어하기'}</button><button type="button" className="link" onClick={() => out(x.id)}>파일로 내보내기</button><button type="button" className="link" style={{ color: 'var(--stamp)' }} onClick={() => setAsk({ kind: 'del', id: x.id, name: x.name })}>지우기</button></div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <input ref={file} type="file" accept=".json,application/json" className="sr" tabIndex={-1} aria-hidden="true" onChange={e => { load(e.target.files?.[0]); e.target.value = '' }} />
      {p === 'file' && <section className="sec"><h2 className="hd2">파일로 옮기기</h2><p>다른 기기에서 내보낸 JSON 파일을 불러옵니다. 형식이 하나라도 이상하면 불러오지 않고, 지금 기록은 건드리지 않습니다.</p><p className="sub" style={{ marginTop: 8 }}>내보내기는 ‘판’에서 회사마다 할 수 있습니다.</p><div style={{ marginTop: 14 }}><Btn onClick={() => file.current?.click()}><Pix a="box" />저장 파일 불러오기</Btn></div></section>}
      {p === 'pref' && (
        <section className="sec"><h2 className="hd2">화면과 소리</h2>
          <Switch on={app.prefs.motion} onChange={v => pref({ motion: v })} title="움직임" desc="끄면 장면이 멈춘 그림으로 나옵니다." /><Switch on={app.prefs.sound} onChange={v => pref({ sound: v })} title="소리" desc="단추, 동전, 도장 소리가 납니다." />{app.prefs.sound && <Switch on={app.prefs.music} onChange={v => pref({ music: v })} title="배경음악" desc="장면마다 다른 짧은 가락이 흐릅니다." />}
          {'vibrate' in navigator && <Switch on={app.prefs.buzz} onChange={v => pref({ buzz: v })} title="떨림" desc="악재가 터지거나 승부가 갈릴 때 휴대폰이 짧게 떱니다." />}<Switch on={app.prefs.slow} onChange={v => pref({ slow: v })} title="승부를 천천히" desc="맞대결과 마지막 승부가 느려집니다. 점수는 똑같이 셉니다." />
          {app.prefs.guides.length > 0 && <button type="button" className="link" onClick={() => { pref({ guides: [] }); tell('다음 판에서 처음 안내가 다시 나옵니다') }}>처음 안내 다시 보기</button>}
          <div className="rule" /><button type="button" className="link" style={{ color: 'var(--stamp)' }} onClick={() => setAsk({ kind: 'wipe' })}>이 브라우저의 기록 모두 지우기</button></section>
      )}
      {ask && (
        <Sheet title={ask.kind === 'wipe' ? '기록을 모두 지울까요' : `${ask.name} 기록을 지울까요`} onClose={() => setAsk(null)}>
          <p>{ask.kind === 'wipe' ? '저장한 판, 랭킹, 오늘의 한 판 기록, 도감, 설정이 모두 사라집니다. 되돌릴 수 없습니다. 남기고 싶은 판은 먼저 파일로 내보내 주세요.' : '이 판만 사라집니다. 되돌릴 수 없습니다.'}</p>
          <div className="row" style={{ marginTop: 14 }}><Btn wide onClick={() => setAsk(null)}>그대로 두기</Btn><Btn wide warn onClick={() => {
            if (ask.kind === 'wipe') { vault.wipe(); set(a => ({ ...a, game: null, plan: null, codex: NO_CODEX, prefs: NO_PREFS, draft: newDraft() })) } else { vault.remove(ask.id); if (app.game?.id === ask.id) set(a => ({ ...a, game: null, plan: null })) }
            setList(vault.list())
            setAsk(null)
          }}>지우기</Btn></div>
        </Sheet>
      )}
    </Shell>
  )
}

/* ───────── 계산법과 출처 ───────── */
const pctOf = (v: number) => `${Math.round(v * 100)}%`
const LAB = ['A06', 'A05'].map(k => `${coreId(ARCHETYPES.findIndex(a => a.id === k) * 25)}@1`)
export function Sources() {
  const { app, goBack } = useApp()
  const [p, setP] = useState<'calc' | 'fair' | 'ref' | 'made'>('calc'), still = !app.prefs.motion
  const k = COEF.sign
  const STATUS: Record<string, string> = { verified: '원문 확인', partial: '일부만 확인', channel: '조사 경로' }
  const say = { calc: '숨긴 숫자는 없어요. 게임이 쓰는 식 그대로 적었어요.', fair: '운은 시장에만 있어요. 사람을 보고 바꾸지 않아요.', ref: '참고한 자료예요. 게임 숫자를 맞춘 것은 아니에요.', made: '만든 사람과 빌려 쓴 것을 적어 두었어요.' }[p]
  return (
    <Shell title="계산법과 출처" onBack={goBack} scrollKey={p}
      view={<SectorScene id="research" crew={LAB} still={still} />} talk={<Bank k={p} text={say} still={still} />}
      tabs={<IndexTabs label="계산법과 출처" panel="sheet" at={p} onPick={v => setP(v as 'calc')} list={[{ id: 'calc', name: '계산', icon: 'calc' }, { id: 'fair', name: '공정', icon: 'shield' }, { id: 'ref', name: '자료', icon: 'news' }, { id: 'made', name: '제작', icon: 'pencil' }]} />}>
      {p === 'calc' && (
        <>
          <h2 className="hd2">숫자는 어떻게 나오나</h2>
          <div className="stack sm" style={{ gap: 10 }}>
            <p><b>한 사람의 노력.</b> 직원 {COEF.effort.staff}점, 대표 {COEF.effort.founder}점에서 시작해 적응(첫 달 55%, 둘째 달 80%), 피로, 의욕을 곱합니다. 역할이 셋을 넘으면 전환 비용이 듭니다.</p>
            <p><b>역할 충족률.</b> 그 역할에 쓴 노력 × 필요한 역량 ÷ 필요한 처리량. 필요량은 계약 수와 제품 단계에 따라 매달 달라집니다.</p>
            <p><b>계약 확률.</b> {pctOf(k.base)} + 영업 충족률 × {pctOf(k.sell)} + 시장 적합도 × {pctOf(k.fit)} + 평판 × {pctOf(k.rep)} + 현업 지식 × {pctOf(k.domain)} − 경쟁 × {pctOf(k.comp)}. {pctOf(k.min)}보다 낮거나 {pctOf(k.max)}보다 높아지지 않습니다.</p>
            <p><b>가격 압력.</b> 경쟁이 {josa(String(COEF.press.from), '을/를')} 넘으면 1마다 새 계약 금액이 {(COEF.press.k * 100).toFixed(1)}%씩 깎이고, 차별화 1이 경쟁 {COEF.press.diff}만큼을 막아 줍니다. 가장 많이 깎여도 {pctOf(COEF.press.max)}입니다. 할 일의 양은 줄지 않습니다.</p>
            <p><b>깨지는 계약.</b> 납기를 {BREAK.after}달 넘기면 달마다 {pctOf(BREAK.p)} 확률로 깨지고, 검수가 {BREAK.holds}번 보류돼도 깨집니다. 받은 돈은 모두 돌려줍니다. 깨질 수 있는 달은 미리 알려 드립니다.</p>
            <p><b>대신 서명.</b> 압축 속도와 ‘여력만큼’ 방침은, 입금이 모두 한 달씩 늦어도 석 달 동안 급여 줄 돈이 남을 때만 대신 서명합니다. 지급이 밀린 달에는 하지 않습니다.</p>
            <p><b>유지관리 고객.</b> 고객 역할 충족률이 {COEF.upkeep.careLine}%보다 낮으면 10%p마다 매달 떠날 확률이 {(COEF.upkeep.gap * 10).toFixed(1)}%p씩 오릅니다.</p>
            <p><b>매출과 현금.</b> 매출은 검수를 통과한 달에 잡고, 통장은 입금된 달에만 늘어납니다. 대출·투자·지원금은 매출이 아닙니다.</p>
            <p><b>버틸 달.</b> 가용 현금 ÷ 한 달 고정비. 한 푼도 못 버는 것으로 보고 셉니다. 정해진 입금과 지출만으로도 이번 달이나 다음 달에 모자라면 그 달을 먼저 알려 줍니다. 장부에 적는 런웨이는 가용 현금 ÷ 최근 석 달 평균 순유출이고, 대출과 투자는 빼며, 번 돈이 더 많으면 수를 쓰지 않습니다.</p>
            <p><b>적힌 확률.</b> 화면에 적힌 확률 그대로 굴립니다. 같은 달에 고른 다른 답이나 인사이동, 새 비법이 회사를 바꾸기 전의 값입니다. 대출과 투자 심사는 두 달 뒤의 회사로 다시 셈하므로 지금 조건의 확률만 적어 둡니다.</p>
            <p><b>역할 추천.</b> 잘하는 일부터 맡기되, 아무도 잘하지 못하는 역할도 필요한 만큼의 {pctOf(COEF.flex.floor)}까지는 채웁니다. 사람이 모자라면 거기까지도 닿지 못합니다. ‘서로 돕기’도 같은 추천을 따르고, 손으로 바꾼 사람은 석 달 동안 그대로 둡니다.</p>
            <p><b>월말 예상.</b> 지금 고른 결정을 넣고 결재와 같은 식으로 한 달을 미리 돌려 본 값입니다. 고객은 제때 주고, 심사 중인 대출은 0원이고, 장애나 퇴사는 없다고 봅니다. 고객이 모두 한 달 늦게 주고 납기를 넘긴 계약이 깨지는 경우도 함께 돌려, 그때 모자라거나 크게 달라지면 결재 단추에 함께 적습니다. 숨은 결과를 미리 보지 않으므로 실제와 다를 수 있습니다.</p>
            <p><b>해마다 오는 파도.</b> 둘째 해부터 1월마다 큰 파도가 하나씩 오고, 해가 갈수록 세집니다. 순서는 시드가 정하며 모든 회사에 똑같이 옵니다. 작년에 남긴 돈(받은 돈 − 쓴 돈, 대출·투자 제외)만큼 올해도 남기면 넘은 것입니다. 결말 점수에는 넣지 않습니다.</p>
            <p><b>사람이 없는 회사.</b> 만들고 지키고 돌볼 사람이 거의 없으면 구독자는 매달 {pctOf(COEF.idle.churn)}까지, 유지관리 고객은 {pctOf(COEF.idle.upkeep)}까지 더 떠나고, 체험한 사람이 유료 고객이 되는 비율은 {pctOf(COEF.idle.conv)}까지 줄어듭니다.</p>
            <p><b>폐업.</b> 급여나 비용을 못 주면 위기가 됩니다. 밀린 돈은 다음 달 안에 모두 갚아야 합니다. 갚더라도 이번 달 것이 또 밀리면, 셋째 달부터는 밀린 돈이 달마다 10% 넘게 줄어야 하고 넉 달을 넘길 수 없습니다.</p>
            <p><b>폭풍.</b> 해마다 한 번, 첫 해에는 두 달, 그 뒤로는 석 달 동안 악재와 기회가 함께 몰려옵니다. 언제 오고 규칙이 어떻게 뒤틀리는지는 시드와 난이도로만 정해지고 팀을 보고 바꾸지 않습니다. 달이 갈수록 {STORM.steps.map(v => `${v}배`).join(', ')}, 해가 갈수록 {STORM.year.blow.map(v => `${v}배`).join(', ')}로 세지고 난이도({DIFFICULTIES.map(x => `${x.name} ${x.storm}`).join(', ')})를 곱합니다. 문단속을 하면 악재 {pctOf(1 - STORM.stance.guard.blow)}, 기회 {pctOf(1 - STORM.stance.guard.chance)}를 덜고, 판돈을 올리면 악재 {pctOf(STORM.stance.bet.blow - 1)}, 기회 {pctOf(STORM.stance.bet.chance - 1)}를 더합니다.</p>
            <p><b>맞대결.</b> 손으로 낸 점수(0~100)에 회사의 실력(두 가지 힘의 평균, 최대 {STORM.duel.bonus}점)과 비법을 더해 견줍니다. 맡기면 {STORM.duel.auto}점입니다. 맞수의 점수는 난이도마다 {DIFFICULTIES.map(x => `${x.name} ${STORM.duel.foe[x.id].join('~')}`).join(', ')}에서 시드가 정하고, 맞수의 배짱({RIVALS.map(r => `${r.name} +${r.bold}`).join(', ')})을 더하고, 해마다 {STORM.duel.year}점씩 오릅니다. 화면에 적힌 범위 밖으로 나가지 않습니다.</p>
            <p><b>더 부르기.</b> 한 번 부를 때마다 금액이 {STORM.haggle.up.map(v => `${Math.round(v * 100)}%`).join(', ')}까지 오르고, 거기까지 고객이 떠날 확률은 {STORM.haggle.leave.map(v => `${Math.round(v * 100)}%`).join(', ')}입니다. 평판이 높으면 최대 {pctOf(STORM.haggle.rep)}까지 줄어듭니다. 단추에는 이번 한 번에 떠날 확률을 적습니다. 결과는 시드로 굴려 같은 고객에게 다시 불러도 같습니다.</p>
            <p><b>비법.</b> 둘째 달과 폭풍이 지난 다음 달에 셋 가운데 하나를 고릅니다. 맞대결에서 이겼으면 넷입니다. 무엇이 놓일지는 시드로 정해지고 흔함 {pctOf(STORM.rarity[0])}, 귀함 {pctOf(STORM.rarity[1])}, 전설 {pctOf(1 - STORM.rarity[0] - STORM.rarity[1])}입니다. 돈으로 뽑는 일은 없습니다.</p>
            <p><b>동아줄과 마지막 승부.</b> 이번 달에 받기로 한 돈을 모두 받아도 밀린 돈과 고정비를 치르지 못할 때 줄이 내려옵니다. 마지막 승부가 있는 달에는 오지 않습니다. 난이도마다 한 판에 {DIFFICULTIES.map(x => `${x.name} ${STORM.life.max[x.id]}번`).join(', ')}이고, 한 번 내려오면 {STORM.life.gap}달을 쉽니다. 그래도 문을 닫게 되면 한 판에 한 번 마지막 승부가 남습니다(악몽에서는 비법 ‘묻어 둔 항아리’가 있어야 합니다). 손으로 낸 점수에 회사의 실력을 더해 살아나는 점수({DIFFICULTIES.map(x => `${x.name} ${STORM.stand.line[x.id]}점`).join(', ')})를 넘으면 필요한 돈을 모두 구합니다. 남은 점수 1점마다 {(STORM.stand.over * 100).toFixed(1)}%씩 더 구하고, 모자라면 많아야 {pctOf(STORM.stand.short)}만 건집니다.</p>
            <p><b>몸집.</b> 대표까지 다섯째 사람부터는 사무실을 넓혀야 해서 한 자리에 한 달 {num(STORM.seat)}만원이 더 듭니다. 동아줄은 고정비 {num(STORM.life.light)}만원까지 그대로 건져 주고 넘는 몫은 {pctOf(STORM.life.rest)}만 건집니다. 마지막 승부에서 살아나는 점수는 고정비가 {num(STORM.stand.light)}만원을 넘으면 100만원마다 {Math.round(STORM.stand.heavy * 100)}점씩 높아집니다(최대 {STORM.stand.top}점).</p>
            <p><b>기세.</b> 맞대결 승리 +{STORM.heat.duelWon}, 위기 탈출 +{STORM.heat.crisisOver}, 출시 +{STORM.heat.release}처럼 좋은 일이 있을 때마다 찹니다. 100이 되면 총력전(노력 +{pctOf(STORM.ult.effort)}, 피로 +{STORM.ult.fatigue}), 몽땅 수금(받을 돈을 수수료 없이 이번 달로), 판 뒤집기(이번 달 악재를 없던 일로) 가운데 하나를 씁니다.</p>
            <p><b>맞수.</b> 다섯 회사 가운데 하나를 시드가 고릅니다. 맞수가 버는 돈은 업종과 해마다의 평균에 ±30%의 흔들림을 준 값이고, 맞대결 한 번에 {pctOf(STORM.duel.gap)}씩 달라집니다. 우리 통장을 보고 바꾸지 않습니다.</p>
            <p><b>기회와 악재.</b> 폭풍 달에만 몰려옵니다. 무엇이 올지는 시드와 난이도로만 정해지고, 드는 돈은 지난달에 쓴 돈에 맞춰 커집니다. 악재는 통장에 쌓아 둔 돈에도 맞춰 커집니다. 폭풍 달의 악재는 무엇이든 급한 돈부터 나가고, 돈으로 막는 답의 값은 그보다 덜 커집니다. 걸어 본 답의 주사위도 시드로 굴리므로, 타지 않은 기회의 결과도 그대로 알려 드립니다. 월말 예상은 걸어 둔 기회를 빗나간 것으로 보고 셉니다.</p>
            <p><b>모임과 사기.</b> 해마다 한 번 초대장이 옵니다. 나가면 다음 달에 명함 한 장이 연락해 옵니다. 알아낸 것 셋 가운데 수상한 것이 하나도 없으면 {pctOf(COEF.net.odds[0])}, 하나면 {pctOf(COEF.net.odds[1])}, 둘이면 {pctOf(COEF.net.odds[2])}, 셋 다면 {pctOf(COEF.net.odds[3])}가 진짜입니다. 상품권이나 개인 계좌로 보내 달라는 말처럼 그것 하나로 충분한 점은 사기꾼에게서만 나옵니다. 누구를 만날지, 진짜인지는 시드로만 정해집니다. 먼저 확인하면 사기를 당하지 않지만, 노력 {COEF.net.check}점이 들고 늦은 만큼 진짜여도 {pctOf(COEF.net.late)}만 얻습니다.</p>
            <p><b>인사이동.</b> 해마다 7월, {COEF.move.tenure}개월 넘게 함께한 사람에게 자리 희망서를 받습니다. 옮긴 사람은 하던 일의 {COEF.move.share}%를 덜어 새 자리에 쓰고 두 달 동안 노력이 {pctOf(COEF.move.pace)}로 줄지만, 그 일에 필요한 두 역량이 {COEF.move.grow[0]}과 {COEF.move.grow[1]} 오릅니다. 희망한 자리면 의욕이 {COEF.move.morale} 오르고 그 뒤 열 달 동안 노력이 {pctOf(COEF.move.zeal.up)} 늡니다. 회사가 부탁한 자리면 의욕은 그대로이고, 희망을 들어주지 못하면 {-COEF.move.denied} 떨어집니다. 부탁하는 자리는 일손이 가장 많이 모자란 역할입니다.</p>
            <p><b>인사 시즌.</b> 해마다 11월. 스카우트 제의는 그 사람의 가장 높은 역량, 의욕, 그해의 구인 시장으로 정해집니다. 옮길 확률은 그대로 {pctOf(COEF.hr.leave.keep)}, 교육 {pctOf(COEF.hr.leave.train)}, 성과급 {pctOf(COEF.hr.leave.bonus)}, 승진 {pctOf(COEF.hr.leave.promote)} 안팎이고 의욕이 높을수록 줄어듭니다. 모두의 급여를 6% 올리면 {pctOf(COEF.hr.leave.raise)}p 내려가고 동결하면 그만큼 오릅니다. 떠나면 퇴직 정산을 줍니다.</p>
            <p><b>이탈.</b> 피로와 의욕, 그리고 인사 시즌의 스카우트 제의로만 정해집니다. 모두 화면에 먼저 알립니다. 숨은 성격이나 배신은 없습니다.</p>
          </div>
        </>
      )}
      {p === 'fair' && (
        <>
          <section className="sec"><h2>같은 시드, 같은 시장</h2><p>시장과 외부 사건은 시드와 달로만 정해집니다. 팀이나 선택을 보고 바꾸지 않습니다. 같은 시드에 같은 결정을 넣으면 언제나 같은 결과가 나옵니다. 난이도는 수요, 계약, 지급 지연, 비용, 사건과 파도의 세기, 기회와 악재의 수만 바꾸고 이력서를 속이지 않습니다.</p>
            <p className="tiny num" style={{ marginTop: 8 }}>난이도별 계약 확률 보정: {DIFFICULTIES.map(d => `${d.name} ${d.win > 0 ? '+' : ''}${Math.round(d.win * 100)}%p`).join(', ')}. 엔진 {ENGINE_VERSION}, 일반 판 {GOVERNANCE_SCENARIO}, 오늘의 한 판과 R4 {SCENARIO_VERSION}, 저장 형식 {SCHEMA_VERSION}.</p></section>
          <section className="sec"><h2>사람에 대해</h2><p>이력서 {num(CORE_COUNT)}장은 직무 {ARCHETYPES.length}가지, 일하는 방식 다섯 가지, 증거 다섯 가지로 만든 가상 인물입니다. 이력서 서식 {Object.keys(FORMS).length}가지는 보기에만 다르고 계산에는 들어가지 않습니다. 학력, 나이, 성별, 지역, 얼굴은 데이터에 없습니다. 점수는 회사 운영의 결과이며 사람의 가치가 아닙니다. 실제 채용이나 투자 판단에 쓰지 마세요.</p></section>
        </>
      )}
      {p === 'ref' && (
        <>
          <h2>참고한 공개 자료</h2>
          <p className="sub">분위기를 가져온 것이지 게임 숫자를 맞춘 것이 아닙니다. 확인일 {evidence.retrievedAt}.</p>
          <ul style={{ marginTop: 12 }}>{evidence.entries.map(e => (
            <li key={e.id} className="sec" id={e.id}>
              <p className="tiny">{e.id}, {STATUS[e.status]}</p><h3>{e.title}</h3>
              <p className="sub">{e.publisher}{e.sourceDate && <>, <span style={{ whiteSpace: 'nowrap' }}>{e.sourceDate}</span></>}</p>
              {e.observedFact && <p style={{ marginTop: 6 }}><b>확인한 사실.</b> {e.observedFact} <span className="tiny">({e.scope})</span></p>}
              <p style={{ marginTop: 6 }}><b>게임에서는.</b> {e.gameInterpretation}</p>
              <p className="sub" style={{ marginTop: 6 }}>{e.scenarioAssumption}</p>
              <a className="link" href={e.sourceUrl} target="_blank" rel="noopener noreferrer">원문 열기</a>
            </li>))}</ul>
        </>
      )}
      {p === 'made' && (
        <>
          <section className="sec"><h2>만든 것</h2><p>기획 세종AI연구센터. 게임 이름 RUNWAY는 상표 확인 전의 가칭입니다. 인물, 배경, 창틀, 제목 글자, 효과음과 배경음악은 모두 이 게임을 위해 새로 만들었습니다.</p></section>
          <section className="sec"><h2>빌린 것</h2><p>글꼴은 갈무리(Galmuri)를 줄여 넣었습니다 (SIL OFL 1.1). 화면은 Preact로 만들었습니다 (MIT).</p></section>
          <section className="sec"><h2>하지 않는 것</h2><p>외부로 보내는 요청, 로그인, 결제, 방문 분석이 없습니다. 위 ‘자료’의 원문 링크는 직접 눌렀을 때만 열립니다.</p></section>
        </>
      )}
    </Shell>
  )
}
