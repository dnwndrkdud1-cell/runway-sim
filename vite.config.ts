import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { gzipSync } from 'node:zlib'
import { runnerImport } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { defineConfig } from 'vitest/config'

// 화면 코드는 React 방식으로 쓰고, 실행할 때는 같은 방식으로 움직이는 작은 Preact를 넣는다. 받을 양이 50KB쯤 줄어든다.
const alias = { 'react/jsx-runtime': 'preact/jsx-runtime', 'react/jsx-dev-runtime': 'preact/jsx-dev-runtime', 'react-dom/client': 'preact/compat/client', 'react-dom': 'preact/compat', react: 'preact/compat' }

/**
 * 직무, 연습판, 사건, 폭풍, 화면 문구, 출처의 긴 글은 빌드할 때만 묶어서(src/content/pack.ts) 코드가 아닌 자료로 싣는다.
 * index.html 안의 <script type="application/json">은 실행되지 않으므로 기기가 읽고 푸는 코드가 그만큼 줄어든다.
 * 풀어서 처음과 다르면 빌드를 멈춘다.
 */
function packText() {
  const json = (p: string) => JSON.parse(readFileSync(new URL(p, import.meta.url), 'utf8'))
  const { events, waves, flash, contacts, ...head } = json('./data/events.v1.json'), { vars, duels, life, stand, suits, relics, rivals, ...storm } = json('./data/storms.v1.json')
  /** 이름, 묶을 목록, 원래 파일. 파일을 부르면 숫자는 그대로 두고 글만 풀어 쓴 것으로 바꿔 준다. */
  const DATA: Record<string, [RegExp, string]> = {
    events: [/\/data\/events\.v1\.json$/, `{ ...${JSON.stringify(head)}, events, waves, flash, contacts }`],
    storms: [/\/data\/storms\.v1\.json$/, `{ ...${JSON.stringify(storm)}, vars, duels, life: life[0], stand, suits, relics, rivals }`],
    copy: [/\/data\/copy\.ko\.json$/, 'copy[0]'],
    evidence: [/\/data\/evidence\.v1\.json$/, 'evidence[0]'],
  }
  const NAMES = ['ROSTER', 'TUTORIAL', 'events', 'waves', 'flash', 'contacts', 'vars', 'duels', 'life', 'stand', 'suits', 'relics', 'rivals', 'copy', 'evidence'], ID = '\0runway-text'
  let text = ''
  const read = async <T,>(p: string) => (await runnerImport<T>(fileURLToPath(new URL(p, import.meta.url)))).module
  return {
    name: 'runway-text', apply: 'build' as const, enforce: 'pre' as const,
    resolveId: (id: string) => { if (id === 'runway-text') return ID; const k = Object.keys(DATA).find(k => DATA[k][0].test(id)); return k ? `${ID}-${k}` : null },
    async load(id: string) {
      if (id === ID) {
        const { open, pack } = await read<typeof import('./src/content/pack')>('./src/content/pack.ts'), { ROSTER } = await read<typeof import('./src/content/roster/index')>('./src/content/roster/index.ts'), { TUTORIAL } = await read<typeof import('./src/content/roster/tutorial')>('./src/content/roster/tutorial.ts')
        const lists = [ROSTER, TUTORIAL, events, waves, flash, contacts, vars, duels, [life], stand, suits, relics, rivals, [json('./data/copy.ko.json')], [json('./data/evidence.v1.json')]]
        const p = JSON.parse(JSON.stringify(pack(lists, s => gzipSync(s, { level: 9 }).length)))
        if (!isDeepStrictEqual(open(p), lists)) throw new Error('글을 묶었다 푼 것이 처음과 다르다')
        // 자료 안에서 태그처럼 보이는 자리만 바꿔 적는다
        text = JSON.stringify(p).replace(/<(?=[/!s])/gi, '\\u003c')
        return `import { open } from '/src/content/pack.ts'\nexport const [${NAMES.join(', ')}] = open(JSON.parse(document.getElementById('runway-text').textContent))`
      }
      const k = Object.keys(DATA).find(k => id === `${ID}-${k}`)
      if (k) return { code: `import { ${NAMES.filter(n => new RegExp(`\\b${n}\\b`).test(DATA[k][1].replace(/"[^"]*"/g, ''))).join(', ')} } from 'runway-text'\nexport default ${DATA[k][1]}`, moduleType: 'js' as const }
      if (/\/content\/roster\/index\.ts$/.test(id)) return `export { ROSTER } from 'runway-text'`
      if (/\/content\/roster\/tutorial\.ts$/.test(id)) return `export { TUTORIAL } from 'runway-text'`
    },
    transformIndexHtml: { order: 'post' as const, handler: () => { if (!text) throw new Error('묶은 글이 없다'); return [{ tag: 'script', attrs: { type: 'application/json', id: 'runway-text' }, children: text, injectTo: 'body' as const }] } },
  }
}
export default defineConfig({
  base: './',
  resolve: { alias },
  plugins: [packText(), viteSingleFile({ removeViteModuleLoader: true })],
  build: { target: 'es2022', modulePreload: { polyfill: false }, assetsInlineLimit: 100_000_000, cssCodeSplit: false, reportCompressedSize: true, chunkSizeWarningLimit: 4000 },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node', testTimeout: 60_000 },
})
