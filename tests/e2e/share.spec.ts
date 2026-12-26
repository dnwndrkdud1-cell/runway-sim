import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { btn, names, noSideScroll, pick, snap, skipGuide, startCompany, toDesk, toEnd, watch } from './helpers'

const png = (f: string) => { const b = readFileSync(f); expect(b.subarray(1, 4).toString()).toBe('PNG'); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20), bytes: b.length } }

test('공유 이미지 3종을 실제로 내려받고, 글과 코드를 복사하고, 코드로 같은 이력서를 받는다', async ({ page, context, browserName }, info) => {
  if (browserName === 'chromium') await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  const w = watch(page)
  await toDesk(page)
  const deck = await names(page)
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  await toEnd(page)
  await expect(page.getByText(/결과를 가른 결정|회사를 지킨 결정|하나로 꼽을/)).toBeVisible({ timeout: 90_000 })
  await btn(page, '결과 공유').click()
  await expect(page.locator('main img')).toBeVisible()
  for (const [name, W, H] of [['게시물', 1080, 1350], ['스토리', 1080, 1920], ['링크', 1200, 630]] as const) {
    await btn(page, name).click()
    await expect(btn(page, new RegExp(`이미지 저장\\s*${W}×${H}`))).toBeEnabled()
    await page.waitForTimeout(400)
    const [d] = await Promise.all([page.waitForEvent('download'), btn(page, /^이미지 저장/).click()])
    const file = `docs/screens/share-${W}x${H}.png`
    await d.saveAs(file)
    const p = png(file)
    expect([p.w, p.h]).toEqual([W, H])
    expect(p.bytes).toBeGreaterThan(30_000)
  }
  await snap(page, `${info.project.name}-14-share`)
  // 공유 글: 실제 결산과 같고 이력서·회사 이름·거래처가 없다
  const text = await page.getByLabel('공유할 글').inputValue()
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('runway.index')!)[0])
  expect(text).toContain(`${save.turn}개월`)
  expect(text).toContain('가상 창업 게임 결과')
  expect(text).toContain('R4-DAWN-1001-N1')
  for (const n of deck) expect(text).not.toContain(`${n}님`)
  await btn(page, '도전 코드 복사').click()
  await expect(page.locator('.toast')).toContainText('복사했습니다')
  if (info.project.name === 'pc') {
    const clip = await page.evaluate(() => navigator.clipboard.readText())
    expect(clip).toContain('#R4-DAWN-1001-N1')
    await page.goto('about:blank')
    await page.goto(clip)
    await expect(page.getByRole('dialog')).toContainText('도전 코드로 시작')
    await btn(page, '이 조건으로 시작').click()
    await btn(page, '대표 정하기').click()
    await btn(page, '사업 고르기').click()
    await btn(page, '이력서 10장 펼치기').click()
    await skipGuide(page)
    expect(await names(page)).toEqual(deck)
  }
  await noSideScroll(page)
  expect(w.errors).toEqual([])
  expect(w.outside).toEqual([])
})

test('잘못된 도전 코드는 이유를 말한다', async ({ page }) => {
  await page.goto('/#R9-DAWN-1001-N1')
  await btn(page, '이 조건으로 시작').click()
  await expect(page.getByRole('alert')).toContainText('시나리오 9판')
  await page.getByLabel('코드', { exact: true }).fill('<script>alert(1)</script>')
  await btn(page, '이 조건으로 시작').click()
  await expect(page.getByRole('alert')).toContainText('도전 코드 모양이 아닙니다')
})
