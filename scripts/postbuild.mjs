// 빌드 결과를 검사하고(외부 요청 0건, 크기) 실행 파일 옆에 필요한 것을 함께 둔다.
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

let html = readFileSync('dist/index.html', 'utf8')
// 큰 스타일과 코드를 본문 끝으로 옮긴다. 파일이 내려오는 동안 활주로 불빛이 먼저 보인다.
const cut = (open, close) => { const a = html.indexOf(open); if (a < 0) throw new Error(`${open} 없음`); const b = html.indexOf(close, a) + close.length, part = html.slice(a, b); html = html.slice(0, a) + html.slice(b); return part }
if (html.indexOf('<script type="module"') < html.indexOf('</head>')) {
  const script = cut('<script type="module"', '</script>'), style = cut('<style rel="stylesheet"', '</style>'), end = html.lastIndexOf('</body>')
  html = `${html.slice(0, end)}${style}\n${script}\n${html.slice(end)}`
  writeFileSync('dist/index.html', html)
}
const kb = n => Math.round(n / 1024)
const scripts = [...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)], js = scripts.filter(m => !m[1].includes('application/json')).map(m => m[2]).join('')
/** 실행되지 않는 글 자료. 코드와 따로 센다. */
const text = scripts.filter(m => m[1].includes('application/json')).map(m => m[2]).join('')
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('')
const fonts = [...css.matchAll(/base64,([A-Za-z0-9+/=]+)/g)].reduce((a, m) => a + m[1].length * 0.75, 0)

const problems = []
if (!text) problems.push('글 자료가 실리지 않았습니다')
if (gzipSync(js).length > 300 * 1024) problems.push('코드가 300KB를 넘습니다')
if (/<(script|link|img|iframe)[^>]+(src|href)=["']?https?:/i.test(html)) problems.push('외부 주소에서 불러오는 태그가 있습니다')
for (const bad of ['XMLHttpRequest', 'WebSocket(', 'EventSource(', 'sendBeacon', 'eval(', 'new Function(']) if (js.includes(bad)) problems.push(`코드에 ${bad}가 있습니다`)
if (/[^.\w]fetch\(/.test(js)) problems.push('코드에 fetch 호출이 있습니다')
if (/url\(["']?https?:/i.test(css)) problems.push('스타일이 외부 주소를 부릅니다')
const evidence = JSON.parse(readFileSync('data/evidence.v1.json', 'utf8')).entries.map(e => new URL(e.sourceUrl).host)
const allowed = new Set([...evidence, 'www.w3.org', 'kind.krx.co.kr', 'www.konantech.com', 'www.saltlux.com', 'www.sec.gov'])
// 묶은 글은 눈으로 읽히지 않으므로 원래 자료에서 주소를 찾는다
const source = [...readdirSync('data').map(f => `data/${f}`), ...readdirSync('src/content/roster').map(f => `src/content/roster/${f}`)].filter(f => /\.(json|ts)$/.test(f)).map(f => readFileSync(f, 'utf8')).join('\n')
const hosts = [...new Set([...(html + source).matchAll(/https?:\/\/([a-z0-9.-]+)/gi)].map(m => m[1].toLowerCase()))]
for (const h of hosts) if (!allowed.has(h)) problems.push(`목록에 없는 주소: ${h}`)

const info = {
  name: 'RUNWAY(가칭)', version: JSON.parse(readFileSync('package.json', 'utf8')).version, sha256: createHash('sha256').update(html).digest('hex'),
  sizeKB: { html: kb(Buffer.byteLength(html)), htmlGzip: kb(gzipSync(html).length), jsGzip: kb(gzipSync(js).length), textGzip: kb(gzipSync(text).length), cssGzipWithoutFonts: kb(gzipSync(css.replace(/base64,[A-Za-z0-9+/=]+/g, '')).length), fonts: kb(fonts) },
  textHosts: hosts, externalRequests: 0,
}
writeFileSync('dist/build-info.json', JSON.stringify(info, null, 2) + '\n')
if (existsSync('docs/THIRD_PARTY.md')) copyFileSync('docs/THIRD_PARTY.md', 'dist/THIRD_PARTY.md')
console.log(`단일 파일 ${info.sizeKB.html}KB (gzip ${info.sizeKB.htmlGzip}KB: 코드 ${info.sizeKB.jsGzip}KB, 글 자료 ${info.sizeKB.textGzip}KB, 글꼴 ${info.sizeKB.fonts}KB)`)
if (problems.length) { console.error('빌드 검사 실패\n- ' + problems.join('\n- ')); process.exit(1) }
console.log('외부에서 불러오는 것 없음. 글에 적힌 주소: ' + hosts.join(', '))
