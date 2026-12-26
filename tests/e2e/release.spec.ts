import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import { btn, leaf, noSideScroll, pick, skipGuide, startCompany, toEnd, watch } from './helpers'

test('한 브라우저의 12개월 네 난이도와 되감기 저장, 다른 브라우저의 빈 순위', async ({ page, context, browser }, info) => {
  test.setTimeout(180_000)
  page.setDefaultTimeout(12_000)
  const w = watch(page)
  await context.setOffline(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const url = pathToFileURL('dist/index.html').href
  const rank = page.getByRole('dialog', { name: '내 순위 TOP 10' })
  const rows = rank.getByRole('listitem')
  const levels = [['S', '입문'], ['N', '표준'], ['H', '하드코어'], ['X', '악몽']]
  const record = () => page.evaluate(() => localStorage.getItem('runway.ranking.v1'))
  for (const [code, name] of levels) {
    await page.goto('about:blank')
    await page.goto(url + '#R5-SCVS-A6WU-' + code + '3Y')
    await btn(page, '이 조건으로 시작').click()
    await btn(page, '대표 정하기').click()
    await btn(page, '사업 고르기').click()
    await btn(page, '이력서 10장 펼치기').click()
    await skipGuide(page)
    await pick(page, ['개발', '납품·검수'])
    await startCompany(page)
    await toEnd(page, '결재, 다음 달로')
    await btn(page, '내 랭킹 보기').click()
    await expect(rank.getByRole('button', { name: '12개월' })).toHaveAttribute('aria-pressed', 'true')
    await expect(rank.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText('이 판')
    await expect(rows).toContainText('12개월 · ' + name)
    await btn(page, '닫기').click()
  }
  const saved = await record()
  expect(JSON.parse(saved!)).toHaveLength(4)
  await btn(page, '부검 보고서 보기').click()
  await btn(page, '시간 되감기').click()
  await leaf(page, '이어 하기')
  await btn(page, '이 비교 결과를 기록에 남기기').click()
  await expect(btn(page, '따로 저장했습니다')).toBeVisible()
  expect(await record()).toBe(saved)
  await page.goto(url)
  await page.reload()
  await btn(page, '랭킹').click()
  await expect(rows).toHaveCount(4)
  await noSideScroll(page)
  await page.screenshot({ path: info.outputPath('levels.png'), scale: 'css' })
  for (const [, name] of levels) {
    await btn(page, name).click()
    await expect(rows).toHaveCount(1)
    await expect(rows).toContainText(name)
  }
  for (const mode of ['60개월', '오늘의 한 판']) {
    await rank.getByRole('button', { name: mode }).click()
    await expect(rows).toHaveCount(0)
  }
  const isolated = await browser.newContext({ offline: true, reducedMotion: 'reduce' })
  try {
    const other = await isolated.newPage()
    await other.goto(url)
    await btn(other, '랭킹').click()
    await expect(other.getByRole('dialog')).toContainText('아직 순위가 없습니다')
  } finally { await isolated.close() }
  expect(await record()).toBe(saved)
  expect(w).toEqual({ errors: [], outside: [] })
})
