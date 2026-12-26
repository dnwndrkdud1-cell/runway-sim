import { SKILL_NAMES, type BottleneckView, type RuleView } from '../../engine'
import { cx } from './common'

const STATE = { on: '성립', ready: '팀은 준비됨', near: '하나 부족', off: '부족' } as const
const order = { on: 0, ready: 1, near: 2, off: 3 }

export function Recipe({ v, open }: { v: RuleView; open?: boolean }) {
  return (
    <details className={cx('fx', v.state === 'on' && 'on')} open={open}>
      <summary style={{ display: 'block', color: 'inherit' }}>
        <span className="row between" style={{ alignItems: 'flex-start' }}><b>{v.name}</b><span className={cx('st', v.state)}>{STATE[v.state]}</span></span>
        <span className="eq" style={{ marginTop: 5 }}>{v.pair.map((k, i) => <span key={k} style={{ display: 'contents' }}>{i > 0 && <i style={{ fontStyle: 'normal' }}>＋</i>}<span>{SKILL_NAMES[k]}</span></span>)}</span>
        <span className="sub" style={{ display: 'block', marginTop: 4 }}>{v.effect} <span className="more tiny">조건 보기</span></span>
      </summary>
      <div style={{ paddingTop: 6 }}>
        <p className="tiny" style={{ marginBottom: 4 }}>{v.why}</p>
        {v.conds.map((c, i) => <p key={i} className={cx('cond', c.ok && 'ok')}><i>{c.ok ? '○' : '×'}</i><span className="num">{c.label} {c.now}{c.unit ?? ''} / {c.need}{c.unit ?? ''}{c.kind === 'proof' && !c.ok ? ' (시작한 뒤 쌓임)' : ''}</span></p>)}
      </div>
    </details>
  )
}
/** 조합식 18종. 가까운 것부터 보여주고 먼 것은 접어 둔다. */
export function Recipes({ views }: { views: RuleView[] }) {
  const list = views.slice().sort((a, b) => order[a.state] - order[b.state])
  const near = list.filter(v => v.state !== 'off'), far = list.filter(v => v.state === 'off')
  return (
    <div>
      {near.length === 0 && <p className="sub">아직 가까운 조합식이 없습니다. 역할 배분을 바꾸거나 다른 강점을 가진 사람을 더해 보세요.</p>}
      {near.map(v => <Recipe key={v.id} v={v} />)}
      {far.length > 0 && <details style={{ borderTop: '1px solid var(--line)' }}><summary>멀리 있는 조합식 {far.length}개</summary>{far.map(v => <Recipe key={v.id} v={v} />)}</details>}
    </div>
  )
}
export function Bottlenecks({ list, limit = 9 }: { list: BottleneckView[]; limit?: number }) {
  if (!list.length) return <p className="sub">지금 눈에 띄는 병목은 없습니다.</p>
  return <ul className="stack">{list.slice(0, limit).map(b => <li key={b.id}><p style={{ fontWeight: 700 }}>{b.name} <span className="tag bad" style={{ fontWeight: 400 }}>{b.effect}</span></p><p className="sub">{b.reason}. {b.fix}</p></li>)}</ul>
}
