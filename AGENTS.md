# RUNWAY 창업자 생존일지: 함께 만드는 규칙

이력서 10장으로 팀을 꾸려 해마다 오는 폭풍을 넘으며 AI·IT 회사를 60개월 버티는 2D 도트 웹게임이다. 파일 하나(`dist/index.html`)로 인터넷 없이 돈다.
답과 커밋 메시지, 화면 글, 주석은 한국어로 쓴다.

## 명령

| 하는 일 | 명령 |
|---|---|
| 처음 한 번 | `npm ci` |
| 고치면서 보기 | `npm run dev` |
| 타입 검사, 단위 시험 | `npm run typecheck`, `npm test` |
| 한 파일로 빌드 | `npm run build` |
| 브라우저 시험(PC와 휴대폰) | `npm run test:e2e`. 약 20분. 하나만은 `npx playwright test month -g "이름" --project=phone` |
| 밸런스 다시 재기 | `npm run balance:suite`, `npm run events`, `npm run diversity`, `npm run endings`, 끝으로 `npm run report` |
| 새 글자가 생겼을 때 | `npm run fonts` (파이썬과 `pip install fonttools brotli`) |
| 깃허브의 게임 바꾸기 | `npm run build`를 한 뒤 사람이 `깃허브에 올리기.cmd`를 연다. 소스는 `main`, 게임은 `gh-pages` 가지로 간다 |

## 어기면 안 되는 것

1. 사람과 회사, 금액은 모두 만든 자료다. 실제 이력서, 고객, 회사 자료를 넣지 않는다.
2. 바깥 서버를 부르지 않는다. 외부 API, 로그인, 결제, 분석 도구를 넣지 않는다. 빌드가 검사한다.
3. 학력, 나이, 성별, 출신, 장애, 국적, 가족, 주소로 결과를 계산하거나 그런 자료를 만들지 않는다. 실패를 한 직원 탓으로 쓰지 않는다.
4. 같은 시드와 같은 선택이면 결과가 같아야 한다. `Math.random`과 `Date`는 엔진에서 쓰지 않고 `src/engine/rng.ts`만 쓴다.
5. 돈은 만원 단위 정수다. 장부의 줄을 거치지 않고 현금을 바꾸지 않는다.
6. 이미 나간 판의 저장은 그대로 이어져야 한다. 계산이 달라지면 시나리오 판을 올리고 예전 규칙을 남긴다(`src/engine/version.ts`, `tests/unit/old-rules.test.ts`).
7. 누르는 곳은 44px 이상. 움직임 줄이기 설정을 지킨다. 색만으로 뜻을 나타내지 않는다.
8. 다른 회사의 로고, 캐릭터, 그림을 쓰지 않는다. 그림은 모두 `src/ui/pixel`에서 점으로 그린다.
9. 회사 홈페이지, CRM, ERP, SNS에는 손대지 않는다. 공개 범위를 바꾸는 일은 사람이 정한다.
10. 화면에 적은 말은 실제로 일어나는 일과 같아야 한다. 확률은 적힌 그대로 굴리고(`src/engine/odds.ts`), 버틸 달과 월말 예상은 한 함수에서만 가져온다. `tests/unit/honest.test.ts`가 지킨다.

## 어디에 무엇이 있나

- `data/*.json` 숫자와 사건 글. `src/content` 이력서 글과 이름.
- `src/engine` 계산. 화면을 모른다. `tick.ts`가 한 달을 넘기고 `replay.ts`가 처음부터 다시 돌린다.
- 폭풍, 맞수, 비법, 동아줄은 `data/storms.v1.json`과 `src/engine/storm.ts`, `rival.ts`, `relic.ts`. 오늘의 한 판은 `daily.ts`.
- `src/ui` 화면. `screens`가 화면, `components`가 부품, `pixel`이 그림과 움직임, `music.ts`와 `sfx.ts`가 소리. 한 판 승부의 셈은 `contest.ts`.
- `src/state` 저장과 내보내기. `tests/unit`, `tests/e2e`, `scripts`(측정과 보고서).
- 문서는 `docs`. 2.0 설계 `DESIGN_2.0.md`, 계산식 `ENGINE_FORMULA.md`, 화면 규칙 `UI_SYSTEM.md`, 바뀐 기록 `CHANGELOG.md`.

## 마치기 전에

`npm run typecheck && npm test && npm run build`가 통과해야 한다. 화면을 바꿨으면 휴대폰 375×812와 PC 1366×768에서 눈으로 본다.
하지 않은 것을 했다고 쓰지 않는다. 실제 사람이 해 보지 않았으면 그렇게 적는다.
나란히 일하는 법은 `docs/PARALLEL.md`에 있다.
