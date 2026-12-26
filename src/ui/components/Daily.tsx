import { CONTEXTS, dailyOf, difficultyOf, sectorOf } from '../../engine'
import { DAYS, back, dailyText, dayName, readDaily, streakOf, type Mark } from '../daily'
import { copyText, hosted } from '../download'
import { Pix } from '../pixel/Scenes'
import { useApp } from '../store'
import { num, wonShort } from '../text'
import { Btn, Sheet, cx } from './common'

/** 누르면 바로 오늘의 한 판이 열리는 주소. 다른 화면 안에 끼워진 채로는 만들 수 없다. */
export const dailyLink = () => (!hosted() && /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}#daily` : undefined)
const COL: Record<string, string> = { u: 'up', d: 'down', c: 'cris', x: 'dead' }
export const Grid12 = ({ m }: { m: Mark }) => <span className="grid12" role="img" aria-label={`${m.month}개월, ${num(m.score)}점`}>{[...m.grid].map((c, i) => <i key={i} className={COL[c]} />)}</span>

/** 오늘의 조건과 내 기록. 여기서 바로 시작한다. */
export function DailySheet({ today, onStart, onClose }: { today: string; onStart: () => void; onClose: () => void }) {
  const { set, vault } = useApp(), d = dailyOf(today), log = readDaily(vault), me = log[today], run = streakOf(log, today), level = difficultyOf(d.config.difficulty)
  const copy = async (m: Mark) => { const ok = await copyText(dailyText(today, m, null, dailyLink())); set(a => ({ ...a, notice: { text: ok ? '결과를 복사했습니다. 메신저에 붙여 넣어 보세요' : '복사하지 못했습니다', tone: ok ? 'info' : 'bad' } })) }
  return (
    <Sheet title="오늘의 한 판" onClose={onClose}>
      <p><b>{dayName(today)}.</b> 오늘은 누구나 같은 이력서 10장, 같은 폭풍을 만납니다. 급여일 열두 번만 넘기면 됩니다.</p>
      <div className="row wrap" style={{ gap: 6, margin: '10px 0 12px' }}><span className={cx('tag', d.config.difficulty !== 'normal' && 'bad')}>{level.name}</span><span className="tag">{sectorOf(d.sector).name}</span><span className="tag">{CONTEXTS[d.context].name}</span><span className="tag">자본 {wonShort(d.config.capital)}</span></div>
      <ol className="week" aria-label={`지난 이레의 기록. ${run}일째 이어 하는 중`}>
        {Array.from({ length: 7 }, (_, i) => { const k = back(today, 6 - i), x = log[k]; return <li key={k} className={cx(x && (x.best.ok ? 'ok' : 'try'), k === today && 'now')}><span>{DAYS[dailyOf(k).day]}</span><i>{x ? <Pix a={x.best.ok ? 'plane' : 'flame'} s={1.5} /> : null}</i><small className="num">{x ? `${x.best.month}달` : ''}</small></li> })}
      </ol>
      {run > 0 && <p className="sub" style={{ marginTop: 8 }}><b>{run}일째</b> 이어 하고 있습니다.</p>}
      {me && <div className="note" style={{ marginTop: 10 }}><div className="row between wrap" style={{ gap: 8 }}><span>첫 판 {me.first.month}개월, {num(me.first.score)}점</span>{me.n > 1 && <span>가장 잘한 판 {me.best.month}개월, {num(me.best.score)}점</span>}</div><div className="row between wrap" style={{ gap: 8, marginTop: 6 }}><Grid12 m={me.first} /><Btn small onClick={() => copy(me.first)}>첫 판 결과 복사</Btn></div></div>}
      <div style={{ marginTop: 14 }}><Btn main wide onClick={onStart}><Pix a="plane" />{me ? '한 번 더 도전' : '오늘의 판 시작'}</Btn></div>
      <p className="tiny" style={{ marginTop: 10 }}>월·화·목·일은 표준, 수·금은 하드코어, 토요일은 악몽입니다. 기록은 이 브라우저에만 남고, 점수로 겨루는 전체 순위는 없습니다.</p>
    </Sheet>
  )
}
