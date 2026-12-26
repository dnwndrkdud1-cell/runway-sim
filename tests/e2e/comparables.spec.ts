import { expect, test, type Page } from '@playwright/test'
import { SCENARIO_VERSION, seedFromNumber, startGame, tick, type GameConfig, type MonthPlan } from '../../src/engine'
import { policyMonth, policySetup } from '../../src/engine/policies'
import { encodeSave, makeSave } from '../../src/state/save'
import { btn, leaf, noSideScroll, pick, startCompany, toDesk, toEnd } from './helpers'

async function finishWipe(page: Page) {
  await page.locator('.wipe i').evaluateAll(async tiles => {
    await Promise.all(tiles.flatMap(tile => tile.getAnimations().map(animation => animation.finished)))
  })
}

test('60개월 실제 진행 후 성장 경로와 공식 자료를 열고 부검에서 같은 비교를 읽는다', async ({ page, baseURL }, info) => {
  const errors: string[] = []
  page.on('pageerror', e => errors.push(e.message))
  page.on('request', r => {
    if (!r.url().startsWith(baseURL + '/') && !/^(data|blob):/.test(r.url())) errors.push(r.url())
  })
  await toDesk(page, 'R4-NOVC-2045-S3', { pace: '압축' })
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  await toEnd(page, '결재, 석 달 뒤로')
  const card = page.getByRole('region', { name: '성장 경로 비교' })
  await expect(card).toContainText('60개월')
  await expect(card.locator('h2')).toHaveText('소금룩스')
  await expect(card.locator('ol')).toHaveCount(2)
  for (const list of await card.locator('ol').all()) await expect(list.locator('li')).toHaveCount(2)
  const title = await card.locator('h2').innerText()
  const saved = () => page.evaluate(() => localStorage.getItem('runway.save.' + JSON.parse(localStorage.getItem('runway.index')!)[0].id))
  const before = await saved()
  expect(before).toBeTruthy()
  await expect(card.locator('.growth-source')).toBeHidden()
  await noSideScroll(page)
  await expect(page.getByRole('progressbar')).toHaveCount(0, { timeout: 90_000 })
  await page.evaluate(() => document.fonts.ready)
  await card.evaluate(c => c.scrollIntoView({ block: 'start' }))
  await page.screenshot({ path: info.outputPath('viewport.png') })
  await card.locator('..').screenshot({ path: info.outputPath('ending.png') })
  await card.getByText('이번 판에서 읽은 기록').click()
  await expect(card).toContainText('영업 순현금')
  await card.getByText('공식 출처와 성장 기록').click()
  await expect(card.locator('.growth-source')).toBeVisible()
  await expect(card.locator('.growth-source')).toContainText('https://')
  await expect(card.locator('a')).toHaveCount(0)
  await noSideScroll(page)
  expect(await card.evaluate(c => c.scrollWidth <= c.clientWidth)).toBe(true)
  await card.locator('..').screenshot({ path: info.outputPath('evidence.png') })
  await btn(page, '부검 보고서 보기').click()
  await leaf(page, '점수')
  await expect(card.locator('h2')).toHaveText(title)
  await finishWipe(page)
  await expect(page.getByRole('tab', { name: '점수' })).toHaveAttribute('aria-selected', 'true')
  await card.evaluate(c => c.scrollIntoView({ block: 'start' }))
  await noSideScroll(page)
  await page.screenshot({ path: info.outputPath('autopsy.png') })
  expect(await saved()).toBe(before)
  expect(errors).toEqual([])
})

test('피해 기록이 있는 판은 60개월 생존해도 일반 유형만 나온다', async ({ page }, info) => {
  await toDesk(page, 'R4-NOVC-2027-S3', { pace: '압축' })
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  await toEnd(page, '결재, 석 달 뒤로')
  await expect(page.locator('main')).toContainText('사기당함 2')
  const card = page.getByRole('region', { name: '성장 경로 비교' })
  await expect(card).toContainText('일반 유형')
  await expect(card.locator('.growth-source, ol')).toHaveCount(0)
  await card.locator('..').screenshot({ path: info.outputPath('general.png') })
  await noSideScroll(page)
})

test('공공 분야 저장 파일을 오프라인으로 열어 가상 별칭과 공시를 구분한다', async ({ page, context }, info) => {
  const config: GameConfig = { scenarioVersion: SCENARIO_VERSION, seed: seedFromNumber(3003), difficulty: 'normal', capital: 30000 }
  const setup = policySetup('expert', config, 'gov'), plans: MonthPlan[] = []
  let s = startGame(config, setup).state
  while (s.phase !== 'ended') {
    const plan = policyMonth('expert', s)
    plans.push(plan)
    s = tick(s, plan)
  }
  const save = encodeSave(makeSave({ config, setup, plans }, s, 'publictest', '2026-12-26T15:00:00Z'))
  await page.goto('/')
  await context.setOffline(true)
  await btn(page, '지난 기록').click()
  await page.locator('input[type=file]').setInputFiles({ name: 'public.json', mimeType: 'application/json', buffer: Buffer.from(save) })
  await btn(page, '결과 보기').first().click()
  const card = page.getByRole('region', { name: '성장 경로 비교' })
  await expect(card.locator('h2')).toHaveText('코난은 살아있다 테크놀로지')
  expect(await card.innerText()).not.toContain('코난테크놀로지')
  await card.getByText('공식 출처와 성장 기록').click()
  await expect(card.locator('.growth-source')).toContainText('공식 출처 · 코난테크놀로지')
  await finishWipe(page)
  await expect(page.locator('.toast')).toHaveCount(0, { timeout: 12_000 })
  await expect(page.getByRole('progressbar')).toHaveCount(0, { timeout: 90_000 })
  await noSideScroll(page)
  await card.locator('..').screenshot({ path: info.outputPath('public.png') })
  await btn(page, '부검 보고서 보기').click()
  await leaf(page, '점수')
  await finishWipe(page)
  await expect(card.locator('h2')).toHaveText('코난은 살아있다 테크놀로지')
  await card.evaluate(c => c.scrollIntoView({ block: 'start' }))
  await page.waitForTimeout(1800) // 대표의 말풍선이 끝까지 찍힌 모습
  await page.screenshot({ path: info.outputPath('public-autopsy.png') })
})
