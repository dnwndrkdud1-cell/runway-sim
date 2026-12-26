import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import cases from '../../data/comparables.v1.json' with { type: 'json' }
import { approve, btn, leaf, noSideScroll, pick, skipGuide, startCompany, watch } from './helpers'

test('신규 일반 판에서 지급불능을 겪으면 결말과 부검에 기업명·별칭·공시가 없다', async ({ page, context }, info) => {
  const w = watch(page)
  await context.setOffline(true)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(pathToFileURL('dist/index.html').href)
  await btn(page, '도전 과제').click()
  await btn(page, /친구의 도전 코드/).click()
  await page.getByLabel('코드', { exact: true }).fill('R5-TINY-3000-N0')
  await btn(page, '이 조건으로 시작').click()
  await btn(page, '대표 정하기').click()
  await btn(page, '사업 고르기').click()
  await btn(page, '이력서 10장 펼치기').click()
  await skipGuide(page)
  await pick(page, ['개발', '보안·시험', '영업'])
  await startCompany(page)
  await expect(page.locator('#tab-board')).toHaveCount(1)
  for (let i = 0; i < 60; i++) if (!(await approve(page))) break
  await expect(page.getByRole('heading', { level: 1 })).toContainText('지급불능')
  const card = page.getByRole('region', { name: '성장 경로 비교' })
  for (const name of ['end', 'report']) {
    if (name === 'report') {
      await btn(page, '부검 보고서 보기').click()
      await leaf(page, '점수')
    }
    await expect(card).toContainText('일반 유형')
    await expect(card.locator('.growth-source, .growth-group')).toHaveCount(0)
    await expect(card.getByText('공식 출처와 성장 기록')).toHaveCount(0)
    const text = await page.locator('main').textContent()
    for (const { source, alias } of Object.values(cases)) {
      for (const item of [source.issuer, source.url, alias]) expect(text).not.toContain(item)
    }
    await noSideScroll(page)
    await card.evaluate(el => el.scrollIntoView({ block: 'center' }))
    await page.screenshot({ path: info.outputPath('insolvent-' + name + '.png'), scale: 'css' })
  }
  expect(w).toEqual({ errors: [], outside: [] })
})
