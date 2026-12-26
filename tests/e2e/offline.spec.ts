import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import { answer, approve, btn, leaf, pick, skipGuide, startCompany, toDesk, watch } from './helpers'

test('첫 로드 뒤 네트워크를 끊어도 새 판·저장·장부·공유가 된다', async ({ page, context }) => {
  const w = watch(page)
  await page.goto('/')
  await context.setOffline(true)
  await btn(page, /^연습판/).click()
  await btn(page, '이력서 10장 펼치기').click()
  await skipGuide(page)
  await expect(page.locator('.who button b').first()).toHaveText(/뚝딱|가늠|이음|버팀|맵시|길눈|척척|셈찬|깐깐|새싹/)
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  for (let i = 0; i < 4; i++) await approve(page)
  await page.locator('nav.nav button', { hasText: '장부' }).click()
  await leaf(page, '통장')
  const [d] = await Promise.all([page.waitForEvent('download'), btn(page, '장부 CSV 저장').click()])
  expect(d.suggestedFilename()).toMatch(/^RUNWAY_장부_.*\.csv$/)
  expect(w.errors).toEqual([])
  expect(w.outside).toEqual([])
})

test('파일을 두 번 눌러 연 것처럼 file://로 열어도 되고, 밖으로 나가는 요청이 없다', async ({ page }) => {
  const w = watch(page)
  await page.goto(pathToFileURL('dist/index.html').href)
  await btn(page, '대표가 되기').click()
  await btn(page, '대표 정하기').click()
  await btn(page, '사업 고르기').click()
  await btn(page, '이력서 10장 펼치기').click()
  await skipGuide(page)
  await page.locator('.dock button').first().click()
  await startCompany(page)
  await approve(page)
  await page.reload()
  await expect(btn(page, /^이어하기/)).toBeVisible()
  expect(w.errors).toEqual([])
  expect(w.outside).toEqual([])
})

test('첫 화면과 결재 반응 속도를 잰다', async ({ page }, info) => {
  await page.goto('/')
  const lcp = await page.evaluate(() => new Promise<number>(r => { let v = 0; new PerformanceObserver(l => { for (const e of l.getEntries()) v = e.startTime }).observe({ type: 'largest-contentful-paint', buffered: true }); setTimeout(() => r(v), 900) }))
  await toDesk(page)
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  // 도장 효과(0.3초)를 끄고 계산과 화면 갱신만 잰다
  await page.evaluate(() => { const k = 'runway.prefs'; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k)!), motion: false })) })
  await page.reload()
  await btn(page, /^이어하기/).click()
  const ms: number[] = []
  for (let i = 0; i < 12; i++) {
    await answer(page)
    if (!(await btn(page, /^결재, 다음 달로/).count())) break
    ms.push(await page.evaluate(() => new Promise<number>(res => { const b = [...document.querySelectorAll('button')].find(x => x.getAttribute('aria-label')?.startsWith('결재, 다음 달로'))!; const t = performance.now(); b.click(); requestAnimationFrame(() => requestAnimationFrame(() => res(performance.now() - t))) })))
    const next = btn(page, /년차 시작/)
    if (await next.count()) await next.click()
  }
  info.annotations.push({ type: '속도', description: `LCP ${Math.round(lcp)}ms, 결재 반영 ${ms.map(x => Math.round(x)).join('/')}ms` })
  expect(lcp).toBeLessThan(2000)
  expect(Math.max(...ms)).toBeLessThan(250)
})
