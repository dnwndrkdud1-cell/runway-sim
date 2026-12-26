import { expect, test } from '@playwright/test'
import { btn, leaf, noSideScroll, pick, snap, toDesk, watch } from './helpers'

test('팀 짜기: 충족률, 배분 100% 한도, 조합식, 처우 제안', async ({ page }, info) => {
  const w = watch(page)
  await toDesk(page)
  await pick(page, ['개발', '납품·검수'])
  await snap(page, `${info.project.name}-03-compare`, false)
  await btn(page, '팀 짜기').click()
  await expect(page.getByRole('heading', { name: '나 포함 3명' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '이 팀의 강점' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '풀지 못한 병목' })).toBeVisible()

  await snap(page, `${info.project.name}-04-team`)
  await leaf(page, '역할')
  const cov = page.locator('.mx tfoot tr:last-child td')
  await expect(cov).toHaveCount(6)
  // 개발 칸을 줄이면 개발 충족률이 내려간다
  const build = page.locator('.mx tbody tr').nth(1).locator('button').first()
  const num = async () => Number((await cov.first().textContent())!.replace(/\D/g, ''))
  const c0 = await num()
  await build.click()
  await btn(page, '10% 줄이기').click()
  await btn(page, '10% 줄이기').click()
  await btn(page, '10% 줄이기').click()
  expect(await num()).toBeLessThan(c0)
  // 합계 100%를 넘길 수 없다
  await page.getByLabel('배분 비율').fill('100')
  for (const r of await page.locator('.mx tbody tr').all()) {
    const v = (await r.locator('button').allTextContents()).reduce((a, x) => a + Number(x || 0), 0)
    expect(v).toBeLessThanOrEqual(100)
  }
  await btn(page, '추천 배분으로').click()
  expect(await num()).toBe(c0)

  await leaf(page, '조합')
  // 조합식: 조건과 상태가 보인다
  const r = page.locator('details.fx').first()
  await r.locator('summary').click()
  await expect(r.locator('.cond').first()).toBeVisible()

  await leaf(page, '처우')
  // 처우: 낮춘 조건은 수락되거나 거절되고, 거절돼도 원래 조건으로 남는다
  const seg = page.locator('.seg[aria-label$="처우"]').first()
  await seg.locator('button').nth(1).click()
  await expect(seg).toContainText(/수락함|거절함/)
  await expect(seg.locator('[aria-pressed=true]')).toHaveCount(1)
  await noSideScroll(page)
  expect(w.errors).toEqual([])
})

test('아무도 뽑지 않으면 막고, 넷부터는 더 넓은 사무실 값을 알려 준다', async ({ page }) => {
  await toDesk(page)
  await expect(btn(page, '한 명 이상 골라 주세요')).toBeDisabled()
  await pick(page, ['개발', '납품·검수', '보안·시험', '영업', '재무·정산'])
  await btn(page, '팀 짜기').click()
  await expect(page.getByText(/대표까지 6명입니다\. 다섯째 사람부터는 .*350만원/)).toBeVisible()
  await btn(page, '예산 짜기').click()
  await expect(page.locator('dl.kv', { hasText: '더 넓은 사무실(2자리)' })).toContainText('700')
})

test('추가 모집은 두 번까지, 비용이 예산에 반영된다', async ({ page }) => {
  await toDesk(page)
  await btn(page, '비교').click()
  for (let i = 1; i <= 2; i++) {
    await btn(page, '지원자를 더 받고 싶다면').click()
    await btn(page, /4명 더 받기/).click()
    await expect(page.getByRole('heading', { name: `지원자 ${10 + i * 4}명` })).toBeVisible()
  }
  await btn(page, '지원자를 더 받고 싶다면').click()
  await expect(btn(page, '두 번 모두 썼습니다')).toBeDisabled()
  await page.keyboard.press('Escape')
  await pick(page, ['개발'])
  await btn(page, '팀 짜기').click()
  await btn(page, '예산 짜기').click()
  await expect(page.getByText('추가 모집 1,020만원은 이미 뺐습니다')).toBeVisible()
})
