import { useLayoutEffect, useRef, useState } from 'react'
import { DIFFICULTIES, difficultyOf, sectorOf, type DifficultyId } from '../../engine'
import { modeOf, topTen, type Mode } from '../../state/ranking'
import { Blank, Btn, Seg, Sheet } from '../components/common'
import { Pix } from '../pixel/Scenes'
import { useApp, type Game } from '../store'
import { COPY, INITIAL_ONLY_TITLE, num } from '../text'
import './ranking.css'

const modes: { id: Mode; name: string }[] = [{ id: 'long', name: '60개월' }, { id: 'short', name: '12개월' }, { id: 'daily', name: '오늘의 한 판' }]
type Level = DifficultyId | 'all'
const levels: { id: Level; name: string }[] = [{ id: 'all', name: '전체' }, ...DIFFICULTIES.map(({ id, name }) => ({ id, name }))]

export function RankingSheet({ game, onClose }: { game?: Game; onClose: () => void }) {
  const { app, vault } = useApp()
  const [rows, setRows] = useState(() => vault.ranking.list())
  const [mode, setMode] = useState<Mode>(game ? modeOf(game.state.config) : rows[0]?.mode ?? 'long')
  const [level, setLevel] = useState<Level>(game?.state.config.difficulty ?? 'all')
  const [ask, setAsk] = useState(false)
  const [message, setMessage] = useState('')
  const confirm = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (ask) confirm.current?.querySelector('button')?.focus()
  }, [ask])
  const list = topTen(rows, mode, level)
  const clear = () => {
    setAsk(false)
    if (!vault.ranking.clear()) return setMessage('랭킹을 지우지 못했습니다.')
    setRows([])
    setMessage('이 브라우저의 랭킹을 지웠습니다.')
  }
  return (
    <Sheet title="내 순위 TOP 10" onClose={onClose}>
      <div className="stack sm ranking">
        <p className={app.durable ? 'sub' : 'note amber'}>{app.durable ? '이 브라우저에만 저장되는 개인 랭킹입니다.' : '저장할 수 없어 이 창에서만 보입니다. 새로고침하면 사라집니다.'}</p>
        <Seg label="판 종류" value={mode} list={modes} onPick={v => { setMode(v); setLevel('all'); setAsk(false) }} />
        <Seg label="난이도" value={level} list={levels} onPick={v => { setLevel(v); setAsk(false) }} />
        <div aria-live="polite">
          {list.length ? (
            <ol className="scores" aria-label="개인 순위">
              {list.map((r, i) => (
                <li key={r.id} aria-current={r.id === game?.id ? 'true' : undefined}>
                  <span className="place">{i === 0 && <Pix a="trophy" s={1.5} />}{i + 1}위</span>
                  <span><b>{r.initialOnly ? INITIAL_ONLY_TITLE : COPY.ending[r.ending].title}</b>{r.id === game?.id && <> <span className="tag good">이 판</span></>}
                    <span className="sub">{r.month}개월 · {difficultyOf(r.difficulty).name} · {sectorOf(r.sector).short}</span>
                  </span>
                  <span className="price num">{num(r.score)}점</span>
                </li>
              ))}
            </ol>
          ) : <Blank art="trophy" title="아직 순위가 없습니다">이 조건으로 한 판을 마치면 점수가 여기에 남습니다.</Blank>}
          {message && <p>{message}</p>}
        </div>
        <p className="tiny">동점이면 오래 버틴 판, 그다음은 먼저 기록한 판이 앞섭니다. 연습판, 되감기, 파일로 불러온 결말은 제외합니다.</p>
        {rows.length > 0 && (ask ? (
          <div className="note amber" ref={confirm}>
            <p>모든 판의 개인 랭킹을 지울까요? 저장한 판과 도감, 오늘의 한 판 기록은 그대로 둡니다.</p>
            <div className="row" style={{ marginTop: 10 }}>
              <Btn wide onClick={() => setAsk(false)}>그대로 두기</Btn>
              <Btn wide warn onClick={clear}>랭킹만 지우기</Btn>
            </div>
          </div>
        ) : <button type="button" className="link" style={{ color: 'var(--stamp)', justifySelf: 'start' }} onClick={() => setAsk(true)}>랭킹 지우기</button>)}
      </div>
    </Sheet>
  )
}
