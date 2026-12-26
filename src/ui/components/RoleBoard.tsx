import { useState } from 'react'
import { ROLES, ROLE_HINTS, ROLE_NAMES, SKILL_NAMES, allocSum, roleSkill, roleWeights, type Role, type RoleAlloc, type SectorId, type Skill, type TeamMetrics } from '../../engine'
import { Btn, cx } from './common'

export interface BoardPerson { id: string; alias: string; job: string; away?: number }
export const SHORT: Record<Role, string> = { build: '개발', sell: '영업', deliver: '납품', secure: '보안', care: '고객', finance: '재무' }
const heat = (v: number) => (v <= 0 ? undefined : { background: `color-mix(in srgb, #1F2A64 ${Math.round(8 + v * 0.9)}%, #fff)`, color: v >= 70 ? '#fff' : 'var(--ink)' })

/** 사람 × 역할 배분판. 칸을 누르고 ±10으로 바꾼다. 아래 줄이 역할별 충족률이다. */
export function RoleBoard({ people, alloc, metrics, first, sector, onChange, note }: { people: BoardPerson[]; alloc: Record<string, RoleAlloc>; metrics: TeamMetrics; /** 아직 적응 중인 첫 달의 값. 주면 두 줄로 나누어 보여 준다. */ first?: TeamMetrics; sector: SectorId; onChange?: (id: string, a: RoleAlloc) => void; note?: string }) {
  const [sel, setSel] = useState<{ id: string; r: Role } | null>(null)
  const cur = sel && people.some(p => p.id === sel.id) ? sel : null
  const a = cur ? alloc[cur.id] : null
  const rest = a ? 100 - allocSum(a) : 0
  const put = (v: number) => { if (!cur || !a || !onChange) return; const n = Math.max(0, Math.min(a[cur.r] + rest, Math.round(v))); onChange(cur.id, { ...a, [cur.r]: n }) }
  const w = cur ? (Object.entries(roleWeights(sector, cur.r)) as [Skill, number][]).sort((x, y) => y[1] - x[1]) : []
  return (
    <div>
      <table className="mx">
        <thead><tr><th scope="col">사람</th>{ROLES.map(r => <th key={r} scope="col" style={{ textAlign: 'center' }}>{SHORT[r]}</th>)}</tr></thead>
        <tbody>
          {people.map(p => {
            const x = alloc[p.id], left = 100 - allocSum(x)
            return (
              <tr key={p.id}>
                <th scope="row"><b style={{ color: 'var(--ink)', fontSize: 15 }}>{p.alias}</b><br /><span className="num" style={{ color: left > 0 ? 'var(--amber)' : undefined }}>{p.away ? `${p.away}달 쉼` : left > 0 ? `여유 ${left}` : '100'}</span></th>
                {ROLES.map(r => (
                  <td key={r}><button type="button" className="c num" style={heat(x[r])} aria-pressed={cur?.id === p.id && cur.r === r} disabled={!onChange} onClick={() => setSel({ id: p.id, r })}
                    onKeyDown={e => { if (!onChange || cur?.id !== p.id || cur.r !== r) return; if (e.key === 'ArrowUp') { e.preventDefault(); put(x[r] + 10) } if (e.key === 'ArrowDown') { e.preventDefault(); put(x[r] - 10) } }}
                    aria-label={`${p.alias}, ${ROLE_NAMES[r]} ${x[r]}%`}>{x[r] || ''}</button></td>
                ))}
              </tr>
            )
          })}
        </tbody>
        <tfoot>
          {([[first ? '첫 달(%)' : '', first], [first ? '석 달 뒤(%)' : '충족률(%)', metrics]] as [string, TeamMetrics | undefined][]).map(([name, m]) => m && (
            <tr key={name}>
              <th scope="row" style={{ verticalAlign: 'middle' }}>{name}</th>
              {ROLES.map(r => { const v = Math.round(m.coverage[r]), low = v < 45; return <td key={r} className="cov num" style={{ color: low ? 'var(--stamp)' : v < 65 ? 'var(--amber)' : 'var(--navy)', fontWeight: 700 }}>{low ? '▼' : ''}{v}</td> })}
            </tr>
          ))}
        </tfoot>
      </table>
      {onChange && (
        cur && a ? (
          <div style={{ marginTop: 8 }}>
            <p><b>{people.find(p => p.id === cur.id)!.alias}, {ROLE_NAMES[cur.r]}</b> <span className="sub">남은 시간 {rest}%</span></p>
            <div className="stepper">
              <Btn onClick={() => put(a[cur.r] - 10)} disabled={a[cur.r] <= 0} aria-label="10% 줄이기">−10</Btn>
              <input type="number" inputMode="numeric" min={0} max={100} step={5} value={a[cur.r]} aria-label="배분 비율" onChange={e => { const v = Number(e.target.value); if (Number.isFinite(v)) put(v) }} style={{ width: 72, minHeight: 48, textAlign: 'center', border: '3px solid var(--bd)', background: '#fff', fontSize: 18, fontWeight: 700 }} />
              <Btn onClick={() => put(a[cur.r] + 10)} disabled={rest <= 0} aria-label="10% 늘리기">+10</Btn>
            </div>
            {rest <= 0 && <p className="tiny" style={{ marginTop: 6 }}>시간을 모두 썼습니다. 다른 역할을 먼저 줄이면 옮길 수 있습니다.</p>}
            <p className="tiny" style={{ marginTop: 6 }}>{ROLE_HINTS[cur.r]} 이 분야에서 보는 역량: {w.map(([k, v]) => `${SKILL_NAMES[k]} ${Math.round(v * 100)}%`).join(', ')}</p>
          </div>
        ) : <p className="tiny" style={{ marginTop: 6 }}>칸을 누르면 그 사람의 시간을 바꿀 수 있습니다. 진할수록 많이 씁니다.</p>
      )}
      {note && <p className="tiny" style={{ marginTop: 6 }}>{note}</p>}
    </div>
  )
}

/** 충족률이 왜 이 숫자인지: 누가 얼마나 쓰고, 필요량은 얼마인지 */
export function CoverageWhy({ m, role, sector, ramp }: { m: TeamMetrics; role: Role; sector: SectorId; ramp?: boolean }) {
  const rows = m.people.map(p => {
    const e = (m.effort[p.id].total * (1 - m.overhead) * p.alloc[role]) / 100
    return { p, e, w: (e * (role === 'build' && p.style === 'S1' ? 0.95 : 1) * roleSkill(p.skills, sector, role)) / 100 }
  }).filter(x => x.e > 0.01).sort((a, b) => b.e - a.e)
  return (
    <div className="stack sm">
      <p>필요한 처리량 <b className="num">{m.need[role].toFixed(1)}점</b>, 지금 낼 수 있는 처리량 <b className="num">{m.power[role].toFixed(1)}점</b>.</p>
      {rows.length === 0 && <p className="note amber">이 역할에 시간을 쓰는 사람이 없습니다.</p>}
      <ul>
        {rows.map(({ p, e, w }) => (
          <li key={p.id} className="row between" style={{ borderTop: '1px solid var(--line)', padding: '6px 0', fontSize: 15 }}>
            <span>{p.alias} {p.alloc[role]}%{ramp !== false && m.effort[p.id].ramp < 1 ? <span className="tiny"> 적응 중 {Math.round(m.effort[p.id].ramp * 100)}%</span> : null}{p.fatigue > 55 ? <span className="tiny"> 피로 {Math.round(p.fatigue)}</span> : null}</span>
            <span className="num">노력 {e.toFixed(1)} → 처리량 {w.toFixed(1)}</span>
          </li>
        ))}
      </ul>
      <p className="tiny">처리량은 쓴 노력에 이 일에 맞는 역량을 곱한 값입니다. {ROLE_HINTS[role]} 이 분야에서 보는 역량: {(Object.keys(roleWeights(sector, role)) as Skill[]).map(k => SKILL_NAMES[k]).join(', ')}</p>
    </div>
  )
}
export const roleClass = (v: number) => cx(v < 45 ? 'low' : v < 65 ? 'mid' : '')
