/** 링크를 붙였을 때 보일 그림(1200×630)과 홈 화면 아이콘을 게임 화면에서 찍는다. 먼저 `npm run build`를 돌린다. 결과는 site/에 남긴다. */
import { existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { chromium } from '@playwright/test'

const chrome = process.env.CHROME_PATH ?? ['/usr/bin/google-chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(p => existsSync(p))
const b = await chromium.launch(chrome ? { executablePath: chrome } : {})
const page = await b.newPage({ viewport: { width: 600, height: 315 }, deviceScaleFactor: 2, locale: 'ko-KR' })
await page.goto(pathToFileURL('dist/index.html').href)
await page.locator('.menu').waitFor()
await page.addStyleTag({ content: `.title{min-height:0!important}.menu>*{display:none!important}.menu{height:62px;padding:0}.logo-sub{display:none}
.og{position:absolute;left:0;right:0;bottom:0;z-index:9;height:58px;display:flex;align-items:center;justify-content:center;gap:16px;background:#0E1230;box-shadow:inset 0 2px 0 #FFD25E;color:#fff;font:700 24px/1.2 var(--px)}.og b{font:inherit;color:#FFD25E;text-shadow:none}` })
await page.evaluate(() => { const d = document.createElement('div'); d.className = 'og'; d.innerHTML = '<span>이력서 10장, 현금 1억.</span><b>몇 개월 버틸까?</b>'; document.querySelector('.title')!.append(d) })
await page.waitForTimeout(4200)
await page.screenshot({ path: 'site/og.png' })
const icon = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href)
for (const n of [180, 512]) {
  const p = await b.newPage({ viewport: { width: n, height: n }, deviceScaleFactor: 1 })
  await p.setContent(`<body style="margin:0"><img src="${icon}" style="width:${n}px;height:${n}px;display:block;image-rendering:pixelated">`)
  await p.waitForTimeout(150)
  await p.screenshot({ path: `site/icon-${n}.png` })
  await p.close()
}
await b.close()
console.log('site/og.png, icon-180.png, icon-512.png')
