// 이 게임에 들어간 것과 만들 때 쓴 것의 목록(SBOM)과 사용 조건 원문을 docs/THIRD_PARTY.md에 적는다.
import { readFileSync, writeFileSync } from 'node:fs'
const lock = JSON.parse(readFileSync('package-lock.json', 'utf8')).packages
const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
const info = n => ({ name: n, ...lock[`node_modules/${n}`] })
const lic = (n, f = 'LICENSE') => readFileSync(`node_modules/${n}/${f}`, 'utf8').trim()
const shipped = [['preact', '화면'], ['galmuri', '도트 글꼴 세 가지. 쓰는 글자만 남기고 RW Pixel, RW Dot, RW Mini로 이름을 바꿈']]
const direct = Object.keys(pkg.devDependencies).filter(n => !shipped.some(s => s[0] === n))
const rest = Object.entries(lock).filter(([k, v]) => k && !v.optional).map(([k, v]) => ({ name: k.replace(/^.*node_modules\//, ''), version: v.version, license: v.license }))
const count = {}
for (const r of rest) count[r.license] = (count[r.license] ?? 0) + 1
const row = (n, use) => { const i = info(n); return `| ${n} | ${i.version} | ${i.license} | ${use} |` }
writeFileSync('docs/THIRD_PARTY.md', `# 가져다 쓴 것과 사용 조건

\`node scripts/licences.mjs\`가 package-lock.json에서 만든 목록이다. 이름과 판은 잠금 파일과 같다.

## 게임 파일(dist/index.html)에 들어 있는 것

| 이름 | 판 | 사용 조건 | 쓰임 |
|---|---|---|---|
${shipped.map(([n, u]) => row(n, u)).join('\n')}

이력서, 사건, 거래처 이름, 인물과 배경 그림, 창틀, 제목 글자, 효과음과 배경음악은 모두 이 게임을 위해 새로 만들었다. 그림은 코드가 점을 찍어 그리고 소리는 기기 안에서 만든다. 사진, 회사 로고, 소리 파일, 외부 이미지는 없다. "RUNWAY"는 상표를 확인하기 전의 가칭이다.
공개 통계는 \`data/evidence.v1.json\`에 출처와 함께 짧은 사실로만 적었고 원문을 옮기지 않았다.

## 만들고 시험할 때만 쓴 것 (게임 파일에는 없음)

| 이름 | 판 | 사용 조건 | 쓰임 |
|---|---|---|---|
${direct.map(n => row(n, { '@playwright/test': '브라우저 시험', 'axe-core': '접근성 자동 점검', vitest: '단위 시험', vite: '빌드', 'vite-plugin-singlefile': '한 파일로 묶기', typescript: '타입 검사', tsx: '스크립트 실행' }[n] ?? '타입 정의')).join('\n')}

간접으로 딸려 온 것까지 모두 ${rest.length}개: ${Object.entries(count).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}개`).join(', ')}. 전체 목록과 해시는 package-lock.json에 있다.
글꼴 자르기에는 Python fonttools(MIT)와 brotli(MIT)를 썼다.

## 사용 조건 원문

### Preact (MIT)

\`\`\`text
${lic('preact')}
\`\`\`

### Galmuri (SIL OFL 1.1)

\`\`\`text
${lic('galmuri', 'dist/LICENSE.txt')}
\`\`\`
`)
console.log(`docs/THIRD_PARTY.md: 게임에 ${shipped.length}개, 도구 ${direct.length}개, 간접 포함 ${rest.length}개`)
