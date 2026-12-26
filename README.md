# RUNWAY 창업자 생존일지 (가칭)

![이력서 열 장, 통장 1억원. 예순 번의 급여일을 넘겨라](site/og.png)

**지금 해 보기:** <!--PLAY-->[https://dnwndrkdud1-cell.github.io/runway-sim/](https://dnwndrkdud1-cell.github.io/runway-sim/)<!--/PLAY-->

이력서 열 장을 읽고 두세 명을 뽑아, 해마다 몰아치는 폭풍을 넘으며 1억원으로 다음 급여일을 예순 번 넘겨 보는 도트 그림 경영 게임이다.
혼자 하는 웹게임이고 설치와 로그인이 필요 없다. 플레이하는 회사와 인물, 사건은 허구다. 결산에서 운영 방식을 견줄 때만 상장사 5곳의 공개 공시를 사용한다.

**2.2.0 로컬 통합판** · [업데이트 내용](docs/CHANGELOG.md) · [실행 화면과 검증 기록](docs/qa/integration-v22-final/README.md)

- **이사를 선임한다.** 한 해의 미션과 스톡옵션을 정하고, 현장 일감과 조력자 제안을 검토한다.
- **개인 기록을 남긴다.** 이 브라우저에서 60개월·12개월·오늘의 한 판과 난이도별 TOP 10을 본다.
- **성장 경로를 비교한다.** 검수·수금·제품 출시·구독 기록을 바탕으로 닮은 점과 다른 점을 두 가지씩 본다. 실제 이름과 원문 주소는 [공식 출처](docs/COMPARABLES.md)에서 확인한다. 지급불능·정리·사기 피해가 있거나 근거가 부족하면 일반 유형만 표시한다.
- **몰아친다.** 한 해에 한 번, 석 달 동안 악재와 기회가 함께 온다. 무엇이 올지는 한 달 전에 안다.
- **겨룬다.** 폭풍의 끝에는 맞수가 승부를 걸어온다. 박수를 맞추고, 불을 끄고, 틀린 서류를 찾는다.
- **살려 준다.** 급여일을 못 넘길 것 같으면 동아줄이 내려온다. 공짜는 아니다. 그래도 떨어지면 마지막 승부가 한 번 남는다.
- **돌아본다.** 끝나면 무엇이 언제 무엇을 막았는지 장부로 보고, 결정 하나만 바꿔 같은 시장을 다시 달린다.
- **오늘의 한 판.** 날마다 모두에게 같은 열두 달짜리 판이 나온다.

<p>
<img src="docs/screens/phone-02-resume.png" width="180" alt="면접실에서 이력서를 읽는 화면">
<img src="docs/screens/phone-23-eve.png" width="180" alt="폭풍 전야. 다음 석 달에 무엇이 몇 번 오는지 적힌 서류">
<img src="docs/screens/phone-24-duel.png" width="180" alt="맞수가 걸어온 맞대결. 직접 겨루거나 맡긴다">
<img src="docs/screens/phone-30-rope.png" width="180" alt="천장에서 내려온 동아줄 세 가닥 가운데 하나를 고르는 화면">
</p>

## 바로 해 보기

| 어디서 | 여는 법 |
|---|---|
| 브라우저에서 | <!--PLAY-->[https://dnwndrkdud1-cell.github.io/runway-sim/](https://dnwndrkdud1-cell.github.io/runway-sim/)<!--/PLAY-->. 휴대폰에서도 된다 |
| Windows | `시작.cmd` 더블클릭 |
| Mac·Linux | `start.sh` 실행 |
| 내려받아 어디서나 | `dist/index.html`을 브라우저로 열기. 인터넷이 없어도 된다 |

게임 전체가 `dist/index.html` 파일 하나에 들어 있다. 저장소에는 `dist/`가 없으니 아래처럼 한 번 빌드하면 생긴다. 하는 법은 [한 장 설명서](docs/USER_MANUAL_ko.md)에 있다.

## 내 깃허브에 올리기

Windows에서 `깃허브에 올리기.cmd`를 더블클릭하면 내 계정에 공개 저장소를 만들고, 누구나 해 볼 수 있는 `https://계정.github.io/runway-sim/` 주소를 연다. [GitHub CLI](https://cli.github.com)와 git, 그리고 빌드한 `dist` 폴더가 있어야 한다. 고친 뒤에 다시 누르면 고친 것이 올라간다. 하는 일은 `scripts/publish.ps1`에 순서대로 적혀 있다.

## 직접 빌드

Node.js 22에서 만들었다.

```sh
npm ci            # 잠금 파일 그대로 설치
npm run dev       # 개발 화면
npm run build     # 오프라인 파일 dist/index.html과 Pages 폴더 dist/pages 생성
npm run typecheck
npm test          # 단위 시험
npm run test:e2e  # 브라우저 시험. 크롬이 있으면 그것을 쓰고, 없으면 npx playwright install chromium
npm run verify    # 위의 것을 차례로 모두
```

빌드의 기본 공개 주소는 `https://dnwndrkdud1-cell.github.io/runway-sim/`이다. 빌드만으로 게시되지는 않는다. 다른 주소로 미리 보려면 빌드 뒤 `npm run site -- https://계정.github.io/runway-sim/`을 실행해 `_site/`를 만든다.

| 더 있는 명령 | 하는 일 | 결과 |
|---|---|---|
| `npm run candidates` | 900명과 9,000종 변형을 만들고 검사 | `datasets/`, `data/candidates.v1.json` |
| `npm run decks` | 지원자 묶음 1,000벌의 분포 | `datasets/deck-report.json` |
| `npm run balance:suite` | 세 봇 × 시드 1,000개와 곁들임 측정 (약 6분) | `docs/qa/balance.json` |
| `npm run diversity` | 이야기의 폭 1,400판 | `docs/qa/diversity.json` |
| `npm run events` | 기회·악재·모임·인사이동·인사 시즌의 답마다 다른 결과 (약 4분) | `docs/qa/events.json` |
| `npm run teams` | 같은 이력서로 뽑을 수 있는 375팀 | `datasets/all-teams.json` |
| `npm run report` | 위 결과로 보고서 다시 쓰기 | `docs/BALANCE_REPORT.md` 등 |
| `npm run endings` | 대표 결말 다섯 판 | `docs/fixtures/endings/` |
| `npm run fixtures` | 교과서 예시 장부 두 벌 | `docs/fixtures/ledger-A-*.csv` |
| `npm run fonts` | 화면에 나오는 글자만 남겨 글꼴 줄이기 (Python, fonttools, brotli) | `src/ui/fonts.css` |
| `npm run licences` | 가져다 쓴 것의 목록 | `docs/THIRD_PARTY.md` |
| `npm run site` | 빌드한 게임에 링크 그림과 설명을 붙여 깃허브 페이지에 올릴 폴더 만들기. `SITE_URL=주소`가 필요하다 | `_site/` |
| `npm run site:art` | 링크를 보냈을 때 나오는 그림과 앱 그림 | `site/` |

깃허브의 게임을 바꾸려면 `npm run build`를 한 뒤 `깃허브에 올리기.cmd`를 다시 연다. 소스는 `main`에, 게임은 `gh-pages` 가지에 올라간다. 저장소에 `.github/workflows/pages.yml`을 두고 Settings → Pages → Source를 "GitHub Actions"로 바꾸면, `main`에 올릴 때마다 깃허브가 시험하고 빌드해 대신 올린다.

문장을 고친 뒤에는 `npm run fonts`를 한 번 돌린다. 새 글자가 제목 글꼴에 빠져 있으면 그 글자만 다른 모양으로 나온다.

## 어디에 무엇이 있나

| 폴더 | 내용 |
|---|---|
| `data/` | 계수, 난이도, 사업, 사건 45개, 파도 5가지, 기회와 악재 30가지, 모임 5가지와 거기서 만나는 사람 10명, 폭풍(변수 10가지, 맞대결 6가지, 비법 24가지, 맞수 5곳), 시나리오, 참고 자료. 숫자를 바꾸려면 여기 |
| `src/engine/` | 계산. 화면을 모르는 순수 함수이고 같은 입력이면 같은 결과가 나온다 |
| `src/content/` | 인물과 거래처를 만드는 문장. `pack.ts`는 긴 글을 빌드할 때 묶는 법 |
| `src/state/` | 저장, 도전 코드 |
| `src/ui/` | 화면. 그림은 `pixel/`, 창틀은 `kit.ts` |
| `src/share/` | 결과 카드 |
| `tests/` | `unit/` 단위 시험, `e2e/` 브라우저 시험 |
| `scripts/` | 밸런스 측정, 보고서, 글꼴 |
| `docs/` | 문서와 근거 파일 |
| `site/` | 깃허브 페이지에 함께 올리는 그림과 앱 정보 |

저장은 브라우저의 localStorage에 `runway.`로 시작하는 이름으로 들어간다. 화면의 "지난 기록"에서 JSON 파일로 내보내고 되살린다. 저장 파일이 멀쩡한지는 `npx tsx scripts/check-save.ts 파일.json`으로 확인한다.

## 문서

- 무엇을 왜 이렇게 만들었나: [게임 설계서](docs/GAME_DESIGN.md), [2.0 설계](docs/DESIGN_2.0.md), [화면 규칙](docs/UI_SYSTEM.md), [엔진 계산서](docs/ENGINE_FORMULA.md)
- 얼마나 확인했나: [결과 보고](docs/FINAL_REPORT.md), [검수 보고서](docs/QA_REPORT.md), [밸런스 보고서](docs/BALANCE_REPORT.md), [명단 다양성](docs/ROSTER_DIVERSITY_REPORT.md), [조합식](docs/TEAM_SYNERGY.md)
- 인물 자료: [만드는 법](docs/CANDIDATE_GENERATION.md), [참고한 공개 자료](docs/EVIDENCE.md)
- 다음에 할 일: [출시 점검표](docs/RELEASE_CHECKLIST.md), [바뀐 기록](docs/CHANGELOG.md), [알릴 때 쓸 재료](docs/SHARE_KIT.md), [사용 조건](docs/THIRD_PARTY.md)

## 알아 둘 것

- "RUNWAY"는 상표를 확인하기 전의 가칭이다. 같은 이름의 다른 서비스와 관계가 없다.
- 실제 채용, 투자, 창업 판단에 쓰는 도구가 아니다. 학력, 나이, 성별, 얼굴은 데이터에 없다.
- 방문 분석, 외부 요청, 로그인, 결제가 없다. 기록은 하는 사람의 브라우저에만 남는다.
- 사람이 해 본 시험은 아직 없다. 봇과 자동 시험, AI 검수만 거쳤다.
- 사용 조건은 아직 정하지 않았다. 구경하고 해 보는 것은 자유지만, 코드와 그림을 가져다 쓰려면 먼저 물어봐 주기 바란다. 가져다 쓴 글꼴과 부품의 조건은 [사용 조건](docs/THIRD_PARTY.md)에 있다.
