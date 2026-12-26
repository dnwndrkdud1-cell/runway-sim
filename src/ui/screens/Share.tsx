import { useEffect, useMemo, useState } from 'react'
import { SIZES, cardData, cardText, type CardSize } from '../../share/card'
import { renderCard } from '../../share/draw'
import { Btn, Head, Seg } from '../components/common'
import { copyText, downloads, hosted, saveFile } from '../download'
import { useApp } from '../store'
import { COPY } from '../text'
import { useAutopsy } from '../useAutopsy'
import { endingOf } from './End'

export function Share() {
  const { app, set, goBack } = useApp()
  const g = app.game!, s = g.state
  const { out } = useAutopsy(g)
  const [size, setSize] = useState<CardSize>('post')
  const [src, setSrc] = useState('')
  const [canSave, setCanSave] = useState(true)
  const [busy, setBusy] = useState(false)
  const causes = useMemo(() => {
    const l = out ? (s.outcome!.ending === 'insolvent' ? (out.worst.length ? out.worst : out.best) : out.best.length ? out.best : out.worst) : []
    // 결과가 석 달도 달라지지 않는 갈림길은 뺀다. 이력서 내용과 거래처는 카드에 넣지 않는다.
    return l.filter(i => i.ending !== s.outcome!.ending || Math.abs(i.month - s.turn) > 2).slice(0, 2).map(({ point: p, month, ending }) => `${p.month && p.kind !== 'habit' ? `${p.month}개월차 ` : ''}${p.kind === 'hire' || p.kind === 'swap' || p.kind === 'staff' ? '팀에 누구를 들일까' : `${p.kind === 'offer' ? '계약 조건' : p.title}: ${p.chosen}`}. 바꿨다면 ${month}개월${month === s.turn ? `, ${COPY.ending[ending as keyof typeof COPY.ending].title}` : ''}`)
  }, [out, s])
  const d = useMemo(() => cardData(s, endingOf(s).title, causes), [s, causes])
  const link = !hosted() && /^https?:$/.test(location.protocol) ? `${location.origin}${location.pathname}#${d.code}` : undefined
  const text = cardText(d, link)
  useEffect(() => { let on = true; renderCard(d, size).then(r => { if (on) setSrc(r.canvas.toDataURL('image/png')) }); return () => { on = false } }, [d, size])
  useEffect(() => { if (hosted()) downloads().then(x => setCanSave(!!x)) }, [])
  const tell = (t: string, bad = false) => set(a => ({ ...a, notice: { text: t, tone: bad ? 'bad' : 'info' } }))
  const save = async () => {
    setBusy(true)
    const { canvas } = await renderCard(d, size)
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'))
    const ok = blob ? await saveFile(`RUNWAY_결과_${s.config.seed}_${s.outcome!.month}개월_${SIZES[size].w}x${SIZES[size].h}.png`, blob) : 'blocked'
    setBusy(false)
    if (ok === 'saved') tell('이미지를 저장했습니다')
    else { setCanSave(false); tell('저장이 막혀 있습니다. 이미지를 길게 눌러 저장해 주세요', true) }
  }
  const copy = async (t: string, name: string) => { const ok = await copyText(t); tell(ok ? `${name} 복사했습니다` : '복사하지 못했습니다. 아래 글을 직접 선택해 주세요', !ok) }
  return (
    <main className="page plain share">
      <Head title="결과 공유" onBack={goBack} />
      <div className="twin">
      <div>
      <Seg label="이미지 크기" value={size} onPick={setSize} list={(Object.keys(SIZES) as CardSize[]).map(k => ({ id: k, name: SIZES[k].name }))} />
      <div className="easel">
        {src ? <img src={src} alt={text} width={SIZES[size].w} height={SIZES[size].h} style={{ width: size === 'wide' ? '100%' : 'min(100%, 340px)', height: 'auto', display: 'block' }} /> : <p className="sub" style={{ padding: 40 }}>카드를 그리는 중입니다.</p>}
      </div>
      </div>
      <div>
      <div className="stack">
        {canSave ? <Btn main wide onClick={save} disabled={busy || !src}>이미지 저장<small>{SIZES[size].w}×{SIZES[size].h}</small></Btn> : <p className="note">이미지를 길게 누르면 저장할 수 있습니다.</p>}
        <div className="row"><Btn wide onClick={() => copy(text, '글을')}>글로 복사</Btn><Btn wide onClick={() => copy(link ?? d.code, '도전 코드를')}>도전 코드 복사</Btn></div>
      </div>
      <section className="sheet" style={{ marginTop: 18 }}>
        <h2>도전 코드 {d.code}</h2>
        <p className="sub">받은 사람은 똑같은 이력서 10장과 똑같은 시장, 똑같은 폭풍에서 시작합니다. 시드, 난이도, 자본금, 판의 길이만 들어 있고 내가 누구를 뽑았는지는 담기지 않습니다.</p>
        <textarea readOnly value={text} rows={11} aria-label="공유할 글" style={{ width: '100%', marginTop: 10, font: '14px/1.5 var(--sans)', resize: 'vertical' }} onFocus={e => e.currentTarget.select()} />
      </section>
      </div>
      </div>
    </main>
  )
}
