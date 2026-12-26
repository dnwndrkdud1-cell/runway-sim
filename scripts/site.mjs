// dist/index.html을 누구나 여는 주소에 올릴 폴더로 꾸민다. 쓰는 법: node scripts/site.mjs 주소 [폴더=_site]
// 게임 파일은 그대로이고, 링크를 붙였을 때 보일 그림과 설명만 더한다.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'

const out = process.argv[3] ?? '_site', base = (process.argv[2] ?? process.env.SITE_URL ?? '').replace(/\/*$/, '/')
if (!['_site', 'dist/pages'].includes(out)) { console.error('폴더는 _site나 dist/pages만 쓴다'); process.exit(1) }
if (!/^https:\/\/[a-z0-9.-]+\/(?:[\w.-]+\/)?$/i.test(base)) { console.error('올릴 주소를 알려 주세요: SITE_URL=https://계정.github.io/runway-sim/ node scripts/site.mjs'); process.exit(1) }
const title = 'RUNWAY 창업자 생존일지', line = '이력서 10장, 현금 1억. 폭풍과 맞수 사이에서 당신의 회사는 몇 개월 버틸까? 설치도 로그인도 없는 도트 경영 게임입니다.'
const tags = [
  ['property', 'og:type', 'website'], ['property', 'og:locale', 'ko_KR'], ['property', 'og:site_name', title], ['property', 'og:title', title], ['property', 'og:description', line], ['property', 'og:url', base],
  ['property', 'og:image', `${base}og.png`], ['property', 'og:image:width', '1200'], ['property', 'og:image:height', '630'], ['property', 'og:image:alt', '노을 지는 옥상 활주로에 선 대표와 팀, 그 위에 RUNWAY 제목'], ['name', 'twitter:card', 'summary_large_image'],
].map(([k, n, v]) => `<meta ${k}="${n}" content="${v}">`)
const html = readFileSync('dist/index.html', 'utf8')
if (!html.includes('</title>')) throw new Error('dist/index.html이 이상합니다')

rmSync(out, { recursive: true, force: true })
mkdirSync(out)
writeFileSync(`${out}/index.html`, html.replace('</title>', `</title>\n${tags.join('\n')}\n<link rel="canonical" href="${base}">\n<link rel="apple-touch-icon" href="icon-180.png">\n<link rel="manifest" href="app.webmanifest">`))
for (const f of readdirSync('site')) copyFileSync(`site/${f}`, `${out}/${f}`)
for (const f of ['THIRD_PARTY.md', 'build-info.json']) if (existsSync(`dist/${f}`)) copyFileSync(`dist/${f}`, `${out}/${f}`)
// 주소를 잘못 적어도 게임으로 돌아온다
writeFileSync(`${out}/404.html`, `<!DOCTYPE html><html lang="ko"><meta charset="utf-8"><title>${title}</title><meta name="viewport" content="width=device-width"><meta http-equiv="refresh" content="2;url=${base}"><body style="background:#0E1230;color:#FFF1C4;font:16px/1.6 sans-serif;padding:40px">여기에는 활주로가 없습니다. <a style="color:#FFD25E" href="${base}">게임으로 돌아가기</a></body></html>`)
writeFileSync(`${out}/.nojekyll`, '')
for (const f of ['og.png', 'icon-180.png', 'icon-512.png', 'app.webmanifest']) if (!existsSync(`${out}/${f}`)) throw new Error(`${f}이 없습니다`)
console.log(`${out}에 ${readdirSync(out).length}개 파일. 주소는 ${base}`)
