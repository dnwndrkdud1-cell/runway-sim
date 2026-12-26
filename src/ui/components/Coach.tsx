import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Npc, Typed } from '../pixel/Scenes'
import { sfx } from '../sfx'
import { useApp } from '../store'
import { Btn } from './common'

/** 처음 온 사람에게 통장이 직접 화면을 짚어 준다. 한 번 보면 다시 나오지 않고, 언제든 건너뛸 수 있다. */
const GUIDES: Record<'desk' | 'play', { at: string; text: string; /** 압축 속도에서 할 말 */ fast?: string }[]> = {
  desk: [
    { at: '.who', text: '안녕하세요, 저는 대표님의 통장이에요. 지원자 열 명이 왔어요. 얼굴을 누르거나 화살표로 한 명씩 만나 보세요.' },
    { at: '.itabs', text: '이력서는 약속이에요. 정말인지는 면접 세 번, 작업 샘플 두 번으로 확인할 수 있어요.' },
    { at: '.dock', text: '마음에 들면 도장을 찍어 뽑으세요. 두 명에서 네 명이면 충분해요. 급여는 제가 내니까요.' },
  ],
  play: [
    { at: '.hud', text: '여기가 저예요. 활주로에 켜진 불만큼 버틸 수 있어요. 불이 다 꺼지기 전에 돈이 들어와야 해요.' },
    { at: '.itabs', text: '달마다 서류가 올라와요. 빨간 숫자가 붙은 서류에는 답을 해 주세요.', fast: '서류가 올라와요. 답하지 않은 것은 제가 무난한 쪽으로 처리하고 결산에 적어 둘게요.' },
    { at: '.go', text: '도장을 찍으면 한 달이 지나가요. 지나간 달은 되돌릴 수 없어요. 그럼, 이륙!', fast: '도장을 찍으면 석 달이 지나가요. 중요한 일이 생기면 그 달에 멈출게요. 그럼, 이륙!' },
  ],
}
export function Coach({ id }: { id: keyof typeof GUIDES }) {
  const { app, set } = useApp()
  const [n, setN] = useState(0), [box, setBox] = useState<DOMRect | null>(null), go = useRef<HTMLDivElement>(null)
  const fast = app.game?.pace === 'fast', list = GUIDES[id].map(x => (fast && x.fast ? { ...x, text: x.fast } : x)), seen = app.prefs.guides.includes(id), step = list[n]
  const end = () => set(a => ({ ...a, prefs: { ...a.prefs, guides: [...new Set([...a.prefs.guides, id])] } }))
  useLayoutEffect(() => {
    if (seen) return
    const fit = () => setBox(document.querySelector(step.at)?.getBoundingClientRect() ?? null)
    fit()
    const t = setTimeout(fit, 420) // 덮개가 걷힌 뒤 한 번 더 맞춘다
    addEventListener('resize', fit)
    return () => { clearTimeout(t); removeEventListener('resize', fit) }
  }, [step.at, seen]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (seen) return
    go.current?.querySelector<HTMLElement>('.btn.main')?.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') end() }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [n, seen]) // eslint-disable-line react-hooks/exhaustive-deps
  if (seen) return null
  const low = box ? box.top > innerHeight * 0.45 : false, last = n === list.length - 1
  return createPortal(
    <div className="coach" role="dialog" aria-modal="true" aria-label="처음 안내" ref={go}>
      {box && <i className="hole" style={{ left: Math.max(2, box.left - 4), top: Math.max(2, box.top - 4), width: Math.min(innerWidth - 4, box.width + 8), height: box.height + 8 }} />}
      <div className="talk" style={box ? (low ? { bottom: innerHeight - box.top + 22 } : { top: box.bottom + 26 }) : { top: '40%' }}>
        <span className="who-name">통장</span>
        <span className="face"><Npc who="bank" head s={2.4} expr="talk" live={app.prefs.motion} /></span>
        <div>
          <p aria-live="polite"><Typed key={n} text={step.text} still={!app.prefs.motion} /></p>
          <div className="row" style={{ marginTop: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="link" style={{ color: '#C4CBEE' }} onClick={end}>안내 건너뛰기</button>
            <Btn small main onClick={() => { if (last) { sfx.good(); end() } else setN(n + 1) }}>{last ? '시작' : '다음'}</Btn>
          </div>
        </div>
      </div>
    </div>, document.body)
}
