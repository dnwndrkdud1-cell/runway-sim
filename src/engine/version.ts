export const ENGINE_VERSION = '2.0.1'
export const SCHEMA_VERSION = 2
export const SCENARIO_VERSION = 'season1-v2.0'
/** 새로 시작한 일반 판 전용. 오늘의 한 판과 기존 도전 코드는 2.0을 유지한다. */
export const GOVERNANCE_SCENARIO = 'season1-v2.2'
export const hasGovernance = (c: Versioned & { daily?: string }) => c.scenarioVersion === GOVERNANCE_SCENARIO && !c.daily
export const RNG_VERSION = 'hash53-1'
type Versioned = { scenarioVersion?: string }
/** 이 시나리오로 시작한 판은 그때의 지원자 묶음과 사건 일정 그대로 이어진다. 새 직무, 모임, 인사이동, 새 사건이 끼어들지 않는다. */
export const OLD_SCENARIO = 'season1-v1.2'
export const isOld = (c: Versioned) => c.scenarioVersion === OLD_SCENARIO
/** 1.6에서 시작한 판. 폭풍, 맞수, 비법, 더 부르기가 없다. */
export const CALM_SCENARIO = 'season1-v1.3'
/** 폭풍이 있는 판인가. 이 이름보다 앞선 시나리오에는 2.0의 규칙을 하나도 걸지 않는다. */
export const isStormy = (c: Versioned) => c.scenarioVersion !== OLD_SCENARIO && c.scenarioVersion !== CALM_SCENARIO
/** 옛 시나리오에 있던 직무의 수 */
export const OLD_JOBS = 24
/** 이 판이 끝나는 달. 오늘의 한 판은 열두 달이다. */
export const lastOf = (c: { months?: number }) => c.months ?? 60
