# 나란히 만들기

오르카에서 작업 공간(워크트리)을 나눠 여러 사람이나 에이전트가 함께 고칠 때의 규칙이다. 한 번에 네 개까지만 연다.

## 나누는 선

파일이 겹치지 않게 네 줄기로 나눈다. 줄기마다 가지 이름과 맡은 파일이 있다.

| 줄기 | 가지 | 맡은 파일 | 확인 |
|---|---|---|---|
| 규칙과 숫자 | `feat/engine-*` | `src/engine`, `data`, `tests/unit` | `npm test`, `npm run balance` |
| 그림과 움직임 | `feat/art-*` | `src/ui/pixel`, `src/ui/music.ts`, `src/ui/sfx.ts` | `npm run dev`로 눈과 귀로 |
| 화면과 글 | `feat/ui-*` | `src/ui/screens`, `src/ui/components`, `src/ui/app.css`, `src/ui/storm.css`, `src/content` | `npx playwright test`의 해당 시험 |
| 검수 | `qa/*` | `tests/e2e`, `docs` | 다른 줄기의 빌드를 해 보고 적는다. 코드를 고치지 않는다 |

## 순서

1. 새 작업 공간은 `main`에서 만든다. `orca.yaml`이 `npm ci`를 한 번 돌린다.
2. 일을 시작할 때 이 파일의 표에서 맡은 줄기를 정하고, 다른 줄기의 파일은 고치지 않는다. 꼭 필요하면 그 줄기에 부탁한다.
3. `src/engine/types.ts`와 `src/ui/app.css`는 여럿이 닿는다. 작게 고치고 먼저 합친다.
4. 끝나면 `npm run typecheck && npm test && npm run build`를 돌리고 합친다. 규칙이 바뀌었으면 밸런스를 다시 잰다.
5. 브라우저 시험은 4173번 자리를 쓴다. 한 번에 한 작업 공간에서만 돌린다.
6. 사람들이 하는 게임은 `main`에서 `npm run build`를 하고 `깃허브에 올리기.cmd`를 열어야 바뀐다. 그 전에 4번을 꼭 거친다.

## 부탁할 때 쓰는 글

> AGENTS.md와 docs/PARALLEL.md를 읽고 "규칙과 숫자" 줄기를 맡아 주세요. 할 일: (한 가지). 끝나면 바뀐 파일, 돌린 시험과 결과, 못 한 것을 적어 주세요.
