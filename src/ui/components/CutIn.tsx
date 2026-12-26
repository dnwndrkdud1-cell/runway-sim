import { useEffect, useRef, useState } from 'react'
import { CUT_SEC, type Cut, type CutKind } from '../cuts'
import type { ArtId } from '../pixel/art'
import { Pix } from '../pixel/Scenes'
import { buzz, sfx } from '../sfx'
import { cx } from './common'

const FACE: Record<CutKind, { big: string; art: ArtId; sound: () => void }> = {
  crisis: { big: '지급 위기!', art: 'siren', sound: () => sfx.alarm() },
  chance: { big: '기회!', art: 'ticket', sound: () => sfx.chance() }, blow: { big: '악재!', art: 'siren', sound: () => sfx.alarm() }, hr: { big: '인사 시즌', art: 'rosette', sound: () => sfx.fanfare() }, wave: { big: '파도!', art: 'wave', sound: () => sfx.surf() },
  won: { big: '통했다!', art: 'trophy', sound: () => sfx.fanfare() }, lost: { big: '빗나갔다', art: 'no', sound: () => sfx.bad() }, missed: { big: '놓쳤다', art: 'ticket', sound: () => sfx.bad() }, dodged: { big: '잘 보냈다', art: 'umbrella', sound: () => sfx.good() },
  net: { big: '초대장!', art: 'mail', sound: () => sfx.chance() }, card: { big: '명함 한 장', art: 'card', sound: () => sfx.page() }, move: { big: '인사이동!', art: 'swap', sound: () => sfx.fanfare() },
  scam: { big: '사기였다!', art: 'mask', sound: () => sfx.alarm() }, safe: { big: '사기를 피했다!', art: 'shield', sound: () => sfx.fanfare() }, real: { big: '진짜였다!', art: 'card', sound: () => sfx.fanfare() },
  eve: { big: '폭풍이 온다', art: 'storm', sound: () => sfx.thunder() }, storm: { big: '폭풍!', art: 'storm', sound: () => sfx.thunder() }, duel: { big: '맞대결!', art: 'duel', sound: () => sfx.drum() }, duelWon: { big: '이겼다!', art: 'crown', sound: () => { sfx.fanfare(); sfx.clap() } }, duelLost: { big: '졌다', art: 'duel', sound: () => sfx.bad() },
  rope: { big: '동아줄!', art: 'rope', sound: () => sfx.rope() }, brink: { big: '마지막 승부', art: 'flame', sound: () => sfx.roar() }, back: { big: '돌아왔다!', art: 'plane', sound: () => sfx.fanfare() }, relic: { big: '비법!', art: 'scroll', sound: () => sfx.star() }, set: { big: '한 벌 완성!', art: 'crown', sound: () => sfx.fanfare() }, gone: { big: '떠났다', art: 'no', sound: () => sfx.door() },
}
/** 휴대폰이 떨 만한 일 */
const HARD: CutKind[] = ['crisis', 'blow', 'storm', 'eve', 'brink', 'scam', 'duelLost']
/** 화면을 가로지르는 띠. 아래 화면을 막지 않고, 어디든 누르면 바로 넘어간다. */
export function CutIn({ list, onDone }: { list: Cut[]; onDone: () => void }) {
  const [i, setI] = useState(0), [out, setOut] = useState(false), done = useRef(onDone)
  done.current = onDone
  const c = list[i], f = c && FACE[c.kind]
  useEffect(() => {
    if (!c) { done.current(); return }
    f.sound()
    if (HARD.includes(c.kind)) buzz([70, 40, 110])
    let gone = false
    const next = () => { if (gone) return; gone = true; setOut(false); setI(x => x + 1) }
    const a = setTimeout(() => setOut(true), CUT_SEC * 1000 - 250), b = setTimeout(next, CUT_SEC * 1000)
    const skip = () => next()
    const arm = setTimeout(() => { document.addEventListener('pointerdown', skip); document.addEventListener('keydown', skip) }, 120)
    return () => { clearTimeout(a); clearTimeout(b); clearTimeout(arm); document.removeEventListener('pointerdown', skip); document.removeEventListener('keydown', skip) }
  }, [i]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!c) return null
  return (
    <div className={cx('cutin', c.kind, out && 'out')} key={i} aria-hidden="true">
      <div className="band">
        <span className="ic a"><Pix a={f.art} s={6} /></span>
        <span className="tx"><b>{f.big}</b><small>{c.sub}</small></span>
        <span className="ic b"><Pix a={f.art} s={6} /></span>
      </div>
    </div>
  )
}
