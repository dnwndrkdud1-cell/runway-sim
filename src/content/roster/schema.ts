import type { Skill } from '../../engine/types'

export type StyleId = 'S0' | 'S1' | 'S2' | 'S3' | 'S4'
export type ProofId = 'P0' | 'P1' | 'P2' | 'P3' | 'P4'
export type Family = 'dev' | 'ops' | 'ux' | 'biz' | 'domain' | 'fin'
export const STYLE_IDS: StyleId[] = ['S0', 'S1', 'S2', 'S3', 'S4']
export const PROOF_IDS: ProofId[] = ['P0', 'P1', 'P2', 'P3', 'P4']

/** 숫자 자리 {0},{1},{2}에 들어갈 범위. 세 번째 값이 1이면 바로 앞 숫자의 lo~hi%로 정한다. */
export type Ranges = ([number, number] | [number, number, 1])[]

export interface StyleBlock {
  /** 같은 직무 안에서의 전문 방향 */
  spec: string
  /** 본인이 쓴 한 줄 */
  line: string
  /** 전문 방향을 보여주는 합성 실적 */
  proof: string
  n?: Ranges
  q: string
  a: string
}
export interface ProjectBlock {
  name: string
  /** 상황과 실행 */
  act: string
  /** 결과와 한계 */
  res: string
  n?: Ranges
  /** 재현·검증 경로 */
  ver: string
  /** 실패·재작업 회고 */
  retro: string
  /** 아직 확인되지 않은 것 */
  gap: string
}
export interface Archetype {
  id: string
  name: string
  family: Family
  core: [Skill, Skill, Skill]
  /** ENG, AI, OPS, SEC, UX, DOMAIN, SALES, PM, FIN, QA, LEARN, DOC */
  base: number[]
  pay: number
  roles: [string, string]
  weak: string
  /** 교차 문장에 쓰는 직무 낱말: 다루는 것, 반복 작업, 함께 일한 상대, 재는 값 */
  noun: { obj: string; act: string; who: string; metric: string }
  styles: Record<StyleId, StyleBlock>
  projects: Record<ProofId, ProjectBlock>
  sample: { task: string; good: string; mid: string; low: string }
  /** 문맥 적합: 직접 경험이 있는 분야 / 전환 가능한 분야 (나머지는 미검증) */
  fit: number[]
  transfer: number[]
}
