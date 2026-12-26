import { ROSTER_1 } from './a1'
import { ROSTER_2 } from './a2'
import { ROSTER_3 } from './a3'
import { ROSTER_4 } from './a4'
import { ROSTER_5 } from './a5'
import { ROSTER_6 } from './a6'
import type { Archetype } from './schema'

/** 직무 서른여섯 가지. 빌드할 때는 vite.config.ts가 이 파일을 세로로 묶은 글(pack.ts)로 바꿔 넣어 받을 양을 줄인다. */
export const ROSTER: Archetype[] = [...ROSTER_1, ...ROSTER_2, ...ROSTER_3, ...ROSTER_4, ...ROSTER_5, ...ROSTER_6]
