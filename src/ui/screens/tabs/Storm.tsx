import { useEffect, useState } from 'react'
import {
  HAGGLE_MAX, STORM, SUITS, calendar, effectTags, foeScore, haggleGone, haggleNext, haggleOdds, haggleUp, isBad, marketSeedOf, moreOf, payableOf, raceOf, relicFor, relicOf, rivalOf, ropesLeft, sectorOf, setsOf, standMoney, standsLeft, stormCards, suitCount, twistDef,
  type Contract, type EventInstance, type GameId, type GameState, type HelpKey, type LineKey, type MonthPlan, type UltId,
} from '../../../engine'
import { Arena, GAME } from '../../components/Arena'
import { LEAST } from '../../contest'
import { Btn, Options, Sheet, Tags, cx } from '../../components/common'
import type { Derived } from '../../derive'
import type { ArtId } from '../../pixel/art'
import { RIVAL_LOOK, lookOf, type Expr } from '../../pixel/people'
import { Face, Pix } from '../../pixel/Scenes'
import { buzz, sfx } from '../../sfx'
import { setPlan, useApp } from '../../store'
import { josa, num, won, wonShort } from '../../text'

type P = { d: Derived; plan: MonthPlan }
export const Flag = ({ kind, art, title, name, side }: { kind: string; art: ArtId; title: string; name?: string; side: string }) => <div className={cx('flag', kind)}><Pix a={art} s={1.5} /><b>{title}{name && <em>{name}</em>}</b><span className="num">{side}</span></div>

const ORD = ['첫', '두', '세', '네', '다섯']
/* ───────── 폭풍 전야 ───────── */
export function EveCard({ e, d, plan, missing }: { e: EventInstance; missing: boolean } & P) {
  const { app, set } = useApp()
  const s = app.game!.state, x = d.brief.eve!, n = x.end - x.start + 1, cards = stormCards(s.config), bad = e.def.impact.filter(isBad), good = e.def.impact.filter(i => !isBad(i)), spot = e.id === 'V6'
  return (
    <article id={`ev-${e.id}`} className="special">
      <Flag kind="storm" art="storm" title={`${ORD[x.n]} 번째 폭풍이 온다`} name={e.def.name} side={`다음 달부터 ${n === 2 ? '두' : '석'} 달`} />
      <h2 className="sr">{e.def.name}</h2>
      <p><b className="nm">{e.def.name}. </b>{e.def.body}</p>
      <div className="evegrid">
      <div className="twoside">
        <div className="dark"><h3>어두운 면</h3><Tags list={spot ? [{ text: '평판이 두 배로 떨어짐', tone: 'bad' }] : effectTags(bad)} /></div>
        <div className="light"><h3>밝은 면</h3><Tags list={spot ? [{ text: '평판이 두 배로 오름', tone: 'good' }, ...effectTags(good.filter(g => g.k !== 'do'))] : effectTags(good)} /></div>
      </div>
      <div className="ahead"><h3 className="hd2">닥칠 일</h3>
      <ol className="fore">{Array.from({ length: n }, (_, i) => {
        const c = cards.get(x.start + i)!
        return <li key={i}><b className="num">{calendar(x.start + i).month}월</b><span className="ics" aria-hidden="true">{c.blows.map((_, k) => <Pix key={k} a="siren" s={1.5} />)}{c.chance && <Pix a="ticket" s={1.5} />}{c.duel && <Pix a="duel" s={1.5} />}</span><small>악재 {c.blows.length}{c.chance ? ', 기회 1' : ''}{c.duel ? ', 맞대결' : ''}</small></li>
      })}</ol>
      <p className="tiny">무엇이 올지는 와 봐야 압니다. 달이 갈수록 {STORM.steps.map(v => `${v}배`).slice(0, n).join(', ')}로 세집니다.</p></div>
      </div>
      <h3 className="hd2 how3">어떻게 맞을까요</h3>
      <Options cols label="폭풍을 맞는 자세" value={plan.events?.[e.id]} onPick={v => setPlan(set, p => ({ events: { ...p.events, [e.id]: v } }))} list={e.def.choices.map(c => ({ id: c.id, title: c.label, desc: c.trade, tags: effectTags(c.effects) }))} />
      <p className="tiny" style={{ marginTop: 10 }}>{missing ? '하나를 골라야 결재할 수 있습니다. ' : ''}폭풍이 지나가면 비법을 하나 고릅니다. 가상 사건입니다.</p>
    </article>
  )
}

/* ───────── 동아줄 ───────── */
export function RopeCard({ e, d, plan, missing }: { e: EventInstance; missing: boolean } & P) {
  const { app, set } = useApp()
  const s = app.game!.state, left = ropesLeft(s), pick = plan.events?.[e.id], end = d.next.end, heavy = d.fixed.total > STORM.life.light
  return (
    <article id={`ev-${e.id}`} className="special">
      <Flag kind="rope" art="rope" title="동아줄이 내려왔다" side={`남은 줄 ${left}`} />
      <h2 className="sr">동아줄</h2>
      <p>{s.payables.length ? `밀린 돈이 ${won(payableOf(s))} 있습니다. ` : '이번 달에 들어올 돈을 다 받아도 나갈 돈이 모자랍니다. '}세 가닥 가운데 하나를 잡을 수 있습니다. 줄마다 매듭이 있습니다.</p>
      {heavy && <p className="tiny" style={{ marginTop: 6 }}>몸집이 커서 줄이 다 버티지 못합니다. 한 달 고정비 {num(d.fixed.total)}만원 가운데 {num(STORM.life.light)}만원을 넘는 몫은 {Math.round(STORM.life.rest * 100)}%만 건져 줍니다.</p>}
      <p className={cx('note', end < 0 ? 'red' : pick ? '' : 'amber')} style={{ margin: '10px 0' }} aria-live="polite">{pick && pick !== 'no' ? '이 줄을 잡으면' : pick === 'no' ? '줄을 놓으면' : '아직 잡지 않은 지금은'} 월말에 <b className="num">{won(Math.abs(end))}</b>이 {end < 0 ? '모자랍니다' : '남습니다'}.</p>
      <Options cols label="동아줄" value={pick} onPick={v => { if (v !== 'no') sfx.rope(); setPlan(set, p => ({ events: { ...p.events, [e.id]: v } })) }} list={e.def.choices.map(c => ({ id: c.id, title: c.label, desc: c.trade, tags: effectTags(c.effects, moreOf(d.odds.s, d.odds.m, d.odds.b)) }))} />
      <p className="tiny" style={{ marginTop: 10 }}>{missing ? '하나를 골라야 결재할 수 있습니다. ' : ''}한 번 내려온 줄은 {STORM.life.gap}달 안에 다시 내려오지 않습니다. 놓아도 줄 수는 줄지 않습니다. 가상 사건입니다.</p>
    </article>
  )
}

/* ───────── 되돌릴 수 없는 것 ───────── */
/** 겨룬 점수와 더 부른 값은 창을 닫았다 열어도, 새로고침을 해도 그대로다. begun에는 시작을 누르고 아직 끝내지 않은 승부가 남는다. */
type Lock = Pick<MonthPlan, 'play' | 'stand' | 'haggle' | 'offers'> & { begun?: { duel?: boolean; stand?: boolean } }
export const lockKey = (id: string, month: number) => `${id}:${month}`
export function useLock(): (p: Lock) => void {
  const { app, set, vault } = useApp(), g = app.game!, k = lockKey(g.id, g.state.turn + 1)
  return ({ begun, ...p }) => { const was = vault.read<{ k: string; v: Lock } | null>('played', null), v = was?.k === k ? was.v : {}; vault.write('played', { k, v: { ...v, ...p, begun: { ...v.begun, ...begun }, offers: { ...v.offers, ...p.offers } } }); setPlan(set, q => ({ ...p, ...(p.offers ? { offers: { ...q.offers, ...p.offers } } : {}) })) }
}
const lockOf = (x: { k: string; v: Lock } | null, id: string, month: number): Lock => (x && x.k === lockKey(id, month) && x.v && typeof x.v === 'object' ? x.v : {})
/** 이번 달에 이미 겨룬 것이 있으면 그대로 되살린다 */
export const lockedOf = (x: { k: string; v: Lock } | null, id: string, month: number): Omit<Lock, 'begun'> => { const { begun: _, ...plan } = lockOf(x, id, month); return plan }
/** 시작을 누르고 끝내지 않은 승부. 나갔다면 바닥 점수로 치고 다시 겨루지 못한다. */
function useBegun(): NonNullable<Lock['begun']> { const { app, vault } = useApp(), g = app.game!; return lockOf(vault.read('played', null), g.id, g.state.turn + 1).begun ?? {} }

/* ───────── 맞대결 ───────── */
export function DuelCard({ d, plan, missing }: { missing: boolean } & P) {
  const { app, set } = useApp()
  const s = app.game!.state, x = d.brief.duel!, r = rivalOf(s)!, [open, setOpen] = useState(false), keep = useLock(), mine = plan.play?.[x.id], foe = foeScore(marketSeedOf(s.config), d.brief.month, x), left = !!useBegun().duel && !open, done = mine !== undefined && !open, auto = mine === undefined && plan.play !== undefined, sum = STORM.duel.auto + x.bonus
  const G = GAME[x.def.game], total = (mine ?? 0) + x.bonus, won2 = total >= foe
  return (
    <section className="special" id="duel">
      <Flag kind="duel" art="duel" title="맞대결" name={x.def.name} side={G.name} />
      <h2 className="sr">맞대결, {x.def.name}</h2>
      <p>{foeText(x.def.headline, r.name)}. {x.def.body}</p>
      <div className="versus">
        <div className="l"><span className="photo"><Face look={lookOf('founder')} head s={2.4} expr={done ? (won2 ? 'happy' : 'sad') : 'focus'} live={app.prefs.motion} /></span><b>{s.companyName}</b><span className="num">{done ? `${total}점` : `내 점수 +${x.bonus}`}</span></div>
        <i aria-hidden="true">VS</i>
        <div className="r"><span className="photo"><Face look={RIVAL_LOOK[r.id]} head s={2.4} expr={done ? (won2 ? 'sad' : 'happy') : 'talk'} live={app.prefs.motion} /></span><b>{r.name}</b><span className="num">{done ? `${foe}점` : `${x.foe[0]}~${x.foe[1]}점`}</span></div>
      </div>
      {left && <p className="note amber" style={{ margin: '4px 0 8px' }}><b>겨루다가 나갔습니다.</b> 손으로 {LEAST}점을 낸 것으로 치고, 회사의 실력 {x.bonus}점을 더했습니다.</p>}
      {done ? <p className={cx('note', won2 ? '' : 'red')} aria-live="polite"><b>{won2 ? '이겼습니다.' : '졌습니다.'}</b> {won2 ? x.def.won : x.def.lost} 결재하면 아래 결과가 걸립니다.</p>
          : <div className="row wrap" style={{ gap: 8, marginTop: 4 }}><Btn main onClick={() => setOpen(true)}><Pix a={G.art} />직접 겨루기</Btn><Btn onClick={() => { sfx.pick(); setPlan(set, () => ({ play: {} })) }} aria-pressed={auto}>맡기기 (합쳐 {sum}점){auto ? ' ✓' : ''}</Btn></div>}
      <div className="twoside" style={{ marginTop: 12 }}>
        <div className={cx('light', done && !won2 && 'dim')}><h3>이기면</h3><Tags list={[...effectTags(x.win), { text: `맞수가 버는 돈 −${Math.round(STORM.duel.gap * 100)}%`, tone: 'good' }, { text: '비법 네 장', tone: 'good' }]} /></div>
        <div className={cx('dark', done && won2 && 'dim')}><h3>지면</h3><Tags list={[...effectTags(x.lose), { text: `맞수가 버는 돈 +${Math.round(STORM.duel.gap * 100)}%`, tone: 'bad' }]} /></div>
      </div>
      <p className="tiny" style={{ marginTop: 10 }}>{missing ? '직접 겨루거나 맡겨야 결재할 수 있습니다. ' : ''}회사의 실력 +{x.bonus}점은 {HELP(x.def.by)}에서 나오고, 비법이 보태기도 합니다. 시작하면 되돌릴 수 없습니다.</p>
      {open && <Arena game={x.def.game} title={x.def.name} seed={`${s.config.seed}:${d.brief.month}`} bonus={x.bonus} me={lookOf('founder')} myName={s.companyName} foe={{ name: r.name, look: RIVAL_LOOK[r.id], score: foe }}
        onStart={() => keep({ play: { [x.id]: LEAST }, begun: { duel: true } })} onDone={v => keep({ play: { [x.id]: v }, begun: { duel: false } })} onAuto={() => { setPlan(set, () => ({ play: {} })); setOpen(false) }} onClose={() => setOpen(false)} />}
    </section>
  )
}
/** 맞수의 이름을 넣고 조사를 맞춘다 */
export const foeText = (t: string, name: string) => t.replace(/\{foe\}(가|와|는|를)?/g, (_, j?: string) => (j ? josa(name, ({ 가: '이/가', 와: '과/와', 는: '은/는', 를: '을/를' } as const)[j as '가']) : name))
const HELP_NAME: Record<HelpKey, string> = { docs: '문서화', finance: '재무 충족률', sell: '영업 충족률', reputation: '평판', secure: '보안 증거', reliability: '신뢰도', care: '고객 충족률', diff: '차별화' }
export const HELP = (by: HelpKey[]) => by.map((k, i) => (i < by.length - 1 ? josa(HELP_NAME[k], '과/와') : HELP_NAME[k])).join(' ')

/* ───────── 마지막 승부 ───────── */
export function StandCard({ d, plan, missing }: { missing: boolean } & P) {
  const { app, set } = useApp()
  const s = app.game!.state, b = d.brief.stand!, best = b.ways.slice().sort((x, y) => y.bonus - x.bonus)[0].def.id, [how, setHow] = useState<GameId>(plan.stand?.how ?? best), [open, setOpen] = useState(false), keep = useLock()
  const st = plan.stand, done = st?.score !== undefined && !open, r = standMoney(b, st?.how ?? how, st?.score), way = b.ways.find(w => w.def.id === (st?.how ?? how))!, line = Math.max(0, b.line - way.bonus), more = standsLeft(s), handOff = STORM.stand.auto >= line, base = STORM.stand.line[s.config.difficulty], left = !!useBegun().stand && !open
  return (
    <section className="special" id="stand">
      <Flag kind="brink" art="flame" title="마지막 승부" side={more > 0 ? `비법으로 ${more}번 더` : '한 판에 한 번'} />
      <h2 className="sr">마지막 승부</h2>
      <p>밀린 돈 <b className="num">{won(b.owed)}</b>과 이번 달에 나갈 돈까지 <b className="num">{won(b.need)}</b>이 있어야 문을 닫지 않습니다. 셋 가운데 하나로 구해 옵니다. 이기면 모두 구하고, 지면 끝입니다.</p>
      <p className="note" style={{ margin: '10px 0' }}><b>손으로 {line}점이면 살아납니다.</b> 살아나는 점수 {b.line}점에서 회사의 실력 {way.bonus}점을 뺐습니다.{b.line > base && ` 몸집이 커서 ${b.line - base}점이 더 높습니다.`}</p>
      {!done && !left && <Options cols label="승부를 볼 길" value={st?.how ?? how} onPick={v => { setHow(v as GameId); if (st) setPlan(set, () => ({ stand: undefined })) }} list={b.ways.map(w => ({ id: w.def.id, title: `${w.def.name}`, desc: w.def.desc, tags: [{ text: GAME[w.def.id].name, tone: 'flat' as const }, { text: `회사의 실력 +${w.bonus}`, tone: 'good' as const }] }))} />}
      {left && <p className="note amber"><b>겨루다가 나갔습니다.</b> 손으로 {LEAST}점을 낸 것으로 치고, 회사의 실력 {way.bonus}점을 더했습니다.</p>}
      {!done && !left && <div className="row wrap" style={{ gap: 8, marginTop: 10 }}><Btn red onClick={() => setOpen(true)}><Pix a={GAME[how].art} />직접 겨루기</Btn><Btn onClick={() => { sfx.pick(); setPlan(set, () => ({ stand: { how } })) }} aria-pressed={!!st}>맡기기 (합쳐 {Math.min(100, STORM.stand.auto + way.bonus)}점, {handOff ? '살아남' : '모자람'}){st ? ' ✓' : ''}</Btn></div>}
      {st && !open && <p className={cx('note', r.won ? '' : 'red')} style={{ marginTop: 10 }} aria-live="polite"><b>{way.def.name}, {r.total}점.</b> {won(r.money)}을 구{r.won ? '했습니다. 이번 달에는 문을 닫지 않습니다.' : `하는 데 그쳤습니다. 이번 달에 들어올 돈으로 ${won(b.need - r.money)}을 채우지 못하면 끝입니다.`}</p>}
      <p className="tiny" style={{ marginTop: 10 }}>{missing ? '겨루거나 맡겨야 결재할 수 있습니다. ' : ''}남은 점수만큼 조금 더 구하고, 구한 돈은 갚지 않아도 됩니다. 나갈 돈이 적은 회사일수록 살아나기 쉽습니다.</p>
      {open && <Arena game={how} title={way.def.name} seed={`${s.config.seed}:${d.brief.month}:s`} bonus={way.bonus} me={lookOf('founder')} myName={s.companyName} stand={{ need: b.need, line: b.line, play: v => standMoney(b, how, v) }}
        onStart={() => keep({ stand: { how, score: LEAST }, begun: { stand: true } })} onDone={v => keep({ stand: { how, score: v }, begun: { stand: false } })} onAuto={() => { setPlan(set, () => ({ stand: { how } })); setOpen(false) }} onClose={() => setOpen(false)} />}
    </section>
  )
}

/* ───────── 비법 고르기 ───────── */
export const RELIC_ART: Record<string, ArtId> = { K01: 'purse', K02: 'dun', K03: 'early', K04: 'slip', K05: 'sack', K06: 'jar', K07: 'cookie', K08: 'quilt', K09: 'book', K10: 'bell', K11: 'shred', K12: 'pay', K13: 'duck', K14: 'key', K15: 'toggle', K16: 'coffee', K17: 'box', K18: 'draft', K19: 'card', K20: 'diary', K21: 'horn', K22: 'smile', K23: 'clover', K24: 'secret' }
export const SUIT_ART: Record<string, ArtId> = { coin: 'coin', heart: 'heart', gear: 'gear', star: 'star' }
export const RARE = ['흔함', '귀함', '전설']
export function RelicFace({ id, sector, small }: { id: string; sector: GameState['sector']; small?: boolean }) {
  const r = relicOf(id)!, suit = SUITS.find(x => x.id === r.suit)!
  return <span className={cx('rcard', `r${r.rare}`, `s-${r.suit}`, small && 'small')}><span className="top"><Pix a={SUIT_ART[r.suit]} s={1} />{suit.name}<em>{RARE[r.rare]}</em></span><span className="art" aria-hidden="true"><Pix a={RELIC_ART[id]} s={small ? 2 : 4} /></span><b>{r.name}</b><span className="tx">{relicFor(id, sector).text}</span></span>
}
export function RelicCard({ d, plan }: P) {
  const { app, set } = useApp()
  const s = app.game!.state, l = d.brief.draft!, still = !app.prefs.motion, [open, setOpen] = useState(still ? l.length : 0), pick = plan.relic
  useEffect(() => { if (open >= l.length) return; const t = setTimeout(() => { setOpen(o => o + 1); const r = relicOf(l[open])!.rare; if (r === 2) sfx.fanfare(); else if (r) sfx.star(); else sfx.flip() }, open ? 330 : 420); return () => clearTimeout(t) }, [open]) // eslint-disable-line react-hooks/exhaustive-deps
  const move = (e: React.KeyboardEvent, i: number) => { const k = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0; if (!k) return; e.preventDefault(); const n = (i + k + l.length) % l.length; choose(l[n]); (e.currentTarget.parentElement?.children[n] as HTMLElement | undefined)?.focus() }
  const choose = (id: string) => { sfx.pick(); buzz(12); setPlan(set, () => ({ relic: id })) }
  const next = pick ? { ...s, relics: [...s.relics, { id: pick, month: d.brief.month }] } : s
  // 확률을 바꾸는 비법은 이미 화면에 적힌 이번 달 확률을 건드리지 않는다
  const slow = l.filter(id => { const h = relicOf(id)!.hook; return !!(h?.bet || (h?.haggle && !(sectorOf(s.sector).model === 'saas' && relicOf(id)!.saas))) })
  return (
    <section className="special" id="relic">
      <Flag kind="draft" art="scroll" title="비법을 고르세요" side={`${l.length}장 가운데 하나`} />
      <h2 className="sr">비법 고르기</h2>
      <p>{s.turn < 3 ? '선배 창업자가 물려준 서랍입니다. 하나만 가져갈 수 있습니다.' : l.length > 3 ? '폭풍을 넘고 맞대결까지 이겼습니다. 한 장이 더 놓였습니다.' : '폭풍을 넘긴 회사에만 열리는 서랍입니다.'} 이 판이 끝날 때까지 듣습니다.</p>
      <div className={cx('drawer', l.length > 3 && 'four')} role="radiogroup" aria-label="비법">
        {l.map((id, i) => <button key={id} type="button" role="radio" aria-checked={pick === id} tabIndex={pick === id || (!pick && !i) ? 0 : -1} className={cx('flipper', i < open && 'open')} onClick={() => { setOpen(l.length); choose(id) }} onKeyDown={e => move(e, i)} aria-label={`${relicOf(id)!.name}, ${RARE[relicOf(id)!.rare]}. ${relicFor(id, s.sector).text}`}><span className="back" aria-hidden="true"><Pix a="scroll" s={3} /></span><RelicFace id={id} sector={s.sector} /></button>)}
      </div>
      <Suits s={next} glow={pick} />
      <p className="tiny" style={{ marginTop: 8 }}>{pick ? '' : '하나를 골라야 결재할 수 있습니다. '}{slow.length > 0 && `${slow.map(id => `‘${relicOf(id)!.name}’`).join(', ')}의 확률은 다음 달부터 달라집니다. `}돈을 내고 뽑는 일은 없습니다.</p>
    </section>
  )
}
/** 네 무늬를 얼마나 모았는가. 셋이면 한 벌이다. */
export function Suits({ s, glow }: { s: Pick<GameState, 'relics'>; glow?: string }) {
  return <ul className="suits">{SUITS.map(x => { const n = suitCount(s, x.id), full = n >= 3; return <li key={x.id} className={cx(full && 'full', glow && relicOf(glow)?.suit === x.id && 'glow')}><span className="row" style={{ gap: 6 }}><Pix a={SUIT_ART[x.id]} s={1.5} /><b>{x.name}</b><span className="pips" role="img" aria-label={`${n}장`}>{[0, 1, 2].map(i => <i key={i} className={i < n ? 'on' : ''} />)}</span></span><small>{full ? `한 벌 ‘${x.set}’. ` : '셋이면 '}{x.text}</small></li> })}</ul>
}

/* ───────── 기세 ───────── */
const ULT: { id: UltId; name: string; art: ArtId; line: string }[] = [{ id: 'push', name: '총력전', art: 'bolt', line: '이번 달은 모두가 이 일에 매달린다.' }, { id: 'collect', name: '몽땅 수금', art: 'coin', line: '받을 돈을 수수료 없이 이번 달로 당긴다.' }, { id: 'dodge', name: '판 뒤집기', art: 'swap', line: '이번 달 악재를 없던 일로 한다.' }]
export function HeatButton({ s, d, plan, onOpen }: { s: GameState; onOpen: () => void } & P) {
  const full = d.brief.ult, on = plan.ult && ULT.find(x => x.id === plan.ult), v = Math.floor(s.heat)
  if (!d.brief.bold) return null
  return <button type="button" className={cx('heat', full && 'full', !!on && 'set')} onClick={onOpen} aria-label={on ? `기세, 이번 달에 ${on.name}` : full ? '기세 폭발, 가득 찼습니다. 쓰는 법 고르기' : `기세 ${v}, 100이 되면 한 번 쓸 수 있습니다`}><Pix a={on ? on.art : 'flame'} s={full ? 2 : 1.5} /><span>{on ? on.name : full ? '기세 폭발' : '기세'}</span><i aria-hidden="true"><em style={{ width: `${v}%` }} /></i></button>
}
export function HeatSheet({ d, plan, onClose }: { onClose: () => void } & P) {
  const { app, set } = useApp(), s = app.game!.state, full = d.brief.ult, h = STORM.heat
  const ar = s.schedule.reduce((a, x) => a + (x.kind === 'balance' && x.month > d.brief.month ? x.amount : 0), 0), blows = d.brief.events.filter(e => e.def.flash === 'blow' && !e.noop)
  const tags = (id: UltId) => (id === 'push' ? [{ text: `일하는 힘 +${Math.round(STORM.ult.effort * 100)}%`, tone: 'good' as const }, { text: `피로 +${STORM.ult.fatigue}`, tone: 'bad' as const }] : id === 'collect' ? [{ text: ar ? `이번 달 +${wonShort(ar)}` : '당길 돈 없음', tone: ar ? 'good' as const : 'flat' as const }] : blows.map(e => ({ text: `‘${e.def.name}’ 없던 일`, tone: 'good' as const })))
  return (
    <Sheet title={full ? '기세가 가득 찼다' : `기세 ${Math.floor(s.heat)}/100`} onClose={onClose}>
      <p>{full ? '세 가지 가운데 하나를 이번 달에 씁니다. 쓰면 0부터 다시 찹니다.' : '좋은 일이 있을 때마다 찹니다. 가득 차면 셋 가운데 하나를 한 번 쓸 수 있습니다.'}</p>
      <div style={{ marginTop: 12 }}><Options label="기세를 쓰는 법" value={plan.ult ?? undefined} onPick={v => { if (plan.ult === v) { setPlan(set, () => ({ ult: undefined })); return } sfx.roar(); buzz([30, 30, 60]); setPlan(set, () => ({ ult: v as UltId })); onClose() }} list={ULT.map(x => ({ id: x.id, title: x.name, desc: x.line, ...(full && !(x.id === 'collect' && !ar) ? { tags: tags(x.id) } : {}), ...(!full ? { off: '아직 덜 찼습니다' } : x.id === 'dodge' && !blows.length ? { off: '이번 달에는 뒤집을 악재가 없습니다' } : x.id === 'collect' && !ar ? { off: '당길 돈이 없습니다' } : {}) }))} /></div>
      {plan.ult && <div style={{ marginTop: 10 }}><Btn wide onClick={() => { setPlan(set, () => ({ ult: undefined })); onClose() }}>이번 달에는 아끼기</Btn></div>}
      <p className="tiny" style={{ marginTop: 12 }}>맞대결 승리 +{h.duelWon}, 패배 +{h.duelLost}, 위기 탈출 +{h.crisisOver}, 출시 +{h.release}, 걸어서 통한 기회 +{h.betWon}, 올해의 경주 승리 +{h.raceWon}, 폭풍 한 달 +{h.storm}, 새 조합식 +{h.synergy}, 검수 통과 +{h.accepted}, 한 달 +{h.month}.</p>
    </Sheet>
  )
}

/* ───────── 맞수 ───────── */
/** 지금 맞수가 할 법한 말. 숫자는 여기에 적힌 것 말고는 알려 주지 않는다. */
function lineOf(s: GameState, d: Derived): LineKey {
  const last = s.duels[s.duels.length - 1], r = raceOf(s, Math.floor(s.turn / 12) + 1)
  if (d.brief.duel) return 'duel'
  if (last && last.month === s.turn) return last.won ? 'lost' : 'won'
  if (s.phase === 'crisis') return 'low'
  if (d.brief.eve) return 'eve'
  if (s.turn < 3) return 'hi'
  return r && r.theirs > r.mine ? 'ahead' : 'behind'
}
export function RivalCard({ s, d, tight }: { s: GameState; d: Derived; tight?: boolean }) {
  const { app } = useApp(), r = rivalOf(s)
  if (!r) return null
  const year = Math.floor(s.turn / 12) + 1, x = raceOf(s, year) ?? { mine: 0, theirs: 0 }, top = Math.max(1, x.mine, x.theirs), gap = x.mine - x.theirs, key = lineOf(s, d)
  return (
    <section className={cx('rival', tight && 'tight')} aria-label={`맞수 ${r.name}`}>
      <div className="row" style={{ gap: 10 }}><span className="photo"><Face look={RIVAL_LOOK[r.id]} head s={2} expr={gap > 0 ? 'worry' : 'happy'} live={app.prefs.motion} /></span><div className="grow"><b>맞수 {r.name}</b><p className="tiny">{r.boss} 대표. {r.way}</p></div></div>
      <p className="says">“{r.lines[key]}”</p>
      <div className="lanes" role="img" aria-label={`올해 번 돈. 우리 ${won(x.mine)}, ${r.name} ${won(x.theirs)}`}>
        <span>우리</span><i><em className="me" style={{ width: `${(x.mine / top) * 100}%` }} /></i><b className="num">{wonShort(x.mine)}</b>
        <span>맞수</span><i><em className="foe" style={{ width: `${(x.theirs / top) * 100}%` }} /></i><b className="num">{wonShort(x.theirs)}</b>
      </div>
      <p className="tiny">{s.turn % 12 === 0 ? `${year}년차 경주가 시작됩니다. 12월에 번 돈을 견줍니다.` : gap === 0 ? '올해는 막상막하입니다.' : `올해 ${wonShort(Math.abs(gap))}원 ${gap > 0 ? '앞서 있습니다' : '뒤져 있습니다'}. 12월에 견줍니다.`}</p>
    </section>
  )
}

/** 한 해나 한 판을 마친 뒤 맞수와 견준 결과와 그의 말 */
export function RivalTally({ s, title, mine, theirs, say }: { s: GameState; title: string; mine: number; theirs: number; say: LineKey }) {
  const { app } = useApp(), r = rivalOf(s)
  if (!r) return null
  const top = Math.max(1, mine, theirs), win = mine >= theirs
  return (
    <div className="rival">
      <div className="row" style={{ gap: 10 }}><span className="photo"><Face look={RIVAL_LOOK[r.id]} head s={2} expr={win ? 'worry' : 'happy'} live={app.prefs.motion} /></span><div className="grow"><b>{title}</b><p className="tiny">{r.name}, {r.boss} 대표</p></div><span className={cx('tag', win ? 'good' : 'bad')}>{win ? '우리가 앞섬' : '맞수가 앞섬'}</span></div>
      <div className="lanes" role="img" aria-label={`번 돈. 우리 ${won(mine)}, ${r.name} ${won(theirs)}`}><span>우리</span><i><em className="me" style={{ width: `${(mine / top) * 100}%` }} /></i><b className="num">{wonShort(mine)}</b><span>맞수</span><i><em className="foe" style={{ width: `${(theirs / top) * 100}%` }} /></i><b className="num">{wonShort(theirs)}</b></div>
      <p className="says">“{r.lines[say]}”</p>
    </div>
  )
}

/* ───────── 더 부르기 ───────── */
const FACE = ['', '고객이 웃으며 고개를 끄덕입니다.', '고객이 계산기를 두드립니다.', '고객이 물을 한 모금 마십니다.', '고객이 시계를 봅니다.', '고객이 문 쪽을 봅니다.']
export const calledUp = (c: Contract, k: number) => Math.round((c.amount * (1 + haggleUp(k))) / 10) * 10
export function Haggle({ c, plan, small }: { c: Contract; plan: MonthPlan; small?: boolean }) {
  const s = useApp().app.game!.state, lock = useLock(), k = plan.haggle?.[c.id] ?? 0, gone = k > 0 && haggleGone(s, c, k), pick = plan.offers?.[c.id]
  const call = () => {
    const n = k + 1, lost = haggleGone(s, c, n)
    if (lost) { sfx.door(); sfx.bad(); buzz([80, 40, 120]) } else { sfx.haggle(n); buzz(10 + n * 6) }
    lock({ haggle: { ...plan.haggle, [c.id]: n }, ...(lost || !pick || pick === 'decline' ? { offers: { [c.id]: 'sign' as const } } : {}) })
  }
  if (gone) return <p className={cx('note red haggle', small && 'small')} aria-live="polite"><b>고객이 자리를 떴습니다.</b> 값을 {Math.round(haggleUp(k) * 100)}% 더 부르다 놓쳤습니다. 여기까지 떠날 확률은 {Math.round(haggleOdds(s, k) * 100)}%였습니다.</p>
  const more = k < HAGGLE_MAX, p = more ? haggleNext(s, k + 1) : 0
  return (
    <div className={cx('haggle', small && 'small')}>
      <p aria-live="polite">{k > 0 && <><span className="sr">{won(calledUp(c, k))}. </span><span className="tag good">+{Math.round(haggleUp(k) * 100)}%</span>{!small && <span className="face"> {FACE[k]}</span>}</>}{!k && !small && <span className="face sub">이 값이 다일까?</span>}</p>
      <div className="row wrap" style={{ gap: 6 }}>{more && <Btn small onClick={call}><Pix a="horn" s={1} />{k ? '한 번 더' : '더 부르기'}<small className="num">+{Math.round(haggleUp(k + 1) * 100)}%, 떠날 확률 {Math.max(1, Math.round(p * 100))}%</small></Btn>}{k > 0 && pick === 'decline' && <span className="tiny">거절하면 부른 값도 없던 일이 됩니다.</span>}</div>
    </div>
  )
}
/** 값을 더 부르면 고객의 말과 얼굴이 달라진다. 부르지 않았으면 null */
export function clientSays(s: GameState, c: Contract, plan: MonthPlan): { expr: Expr; text: string } | null {
  const k = plan.haggle?.[c.id] ?? 0, v = won(calledUp(c, k))
  if (!k) return null
  if (haggleGone(s, c, k)) return { expr: 'sad', text: `${v}은 어렵겠습니다. 다른 곳을 알아보겠습니다.` }
  return ([null, { expr: 'happy', text: `${v}이요? 좋습니다. 그만큼 잘해 주세요.` }, { expr: 'focus', text: `${v}이라… 계산기 좀 두드려 보겠습니다.` }, { expr: 'worry', text: `${v}까지는 생각하지 않고 왔는데요.` }, { expr: 'worry', text: `${v}이면 윗분께 여쭤봐야 합니다. 다음 약속도 있고요.` }, { expr: 'tired', text: `${v}. 정말 여기까지입니다.` }] as const)[k]
}
/** 이 제안의 고객이 이미 자리를 떴는가 */
export const goneAlready = (s: GameState, c: Contract, plan: MonthPlan) => { const k = plan.haggle?.[c.id] ?? 0; return k > 0 && haggleGone(s, c, k) }

/* ───────── 가진 비법, 지금의 폭풍 ───────── */
/** 무대 오른쪽 위, 기세 옆에 늘어놓은 비법. 누르면 무엇에 듣는지 펼쳐진다. */
export function RelicRow({ s }: { s: GameState }) {
  const [open, setOpen] = useState(false)
  if (!s.relics.length) return null
  return (
    <>
      <button type="button" className="relicrow" onClick={() => setOpen(true)} aria-label={`가진 비법 ${s.relics.length}개 보기`}>{s.relics.map(r => <span key={r.id} className={cx(`r${relicOf(r.id)!.rare}`, r.month === s.turn && 'new')}><Pix a={RELIC_ART[r.id]} s={1.5} /></span>)}</button>
      {open && <Sheet title={`가진 비법 ${s.relics.length}개`} onClose={() => setOpen(false)}><MyRelics s={s} /><div style={{ marginTop: 14 }}><Suits s={s} /></div></Sheet>}
    </>
  )
}
/** 폭풍 한가운데에서 이 달이 몇 번째이고 규칙이 어떻게 뒤틀려 있는가 */
export function StormNote({ d }: { d: Derived }) {
  const s = useApp().app.game!.state, x = d.brief.storm
  if (!x) return null
  const t = twistDef(x.storm.twist, s, x.storm)
  return <div className="note stormnote"><p><b>폭풍 {x.i + 1}/{x.of}, {t.name}.</b> {x.i + 1 === x.of ? '마지막 달입니다. 이번 달만 넘기면 비법을 고릅니다.' : '악재와 기회가 함께 몰려옵니다.'}</p><Tags list={effectTags(t.impact)} /></div>
}
/** 가진 비법을 한눈에 */
export function MyRelics({ s }: { s: GameState }) {
  if (!s.relics.length) return null
  return <div className="myrelics"><ul>{s.relics.map(r => <li key={r.id} title={`${relicOf(r.id)!.name}. ${relicFor(r.id, s.sector).text}`} className={`r${relicOf(r.id)!.rare}`}><Pix a={RELIC_ART[r.id]} s={2} /><span><b>{relicOf(r.id)!.name}</b><small>{relicFor(r.id, s.sector).text}</small></span></li>)}</ul>{setsOf(s).map(x => <p key={x.id} className="tiny"><b>한 벌 ‘{x.set}’</b> {x.text}</p>)}</div>
}
