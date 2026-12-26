import { expect, test } from '@playwright/test'
import { answer, approve, btn, leaf, names, noSideScroll, pick, snap, startCompany, toDesk, toEnd, watch } from './helpers'

test('폐업 결말 → 부검 → 되감기 비교 → 같은 시드로 다시', async ({ page }, info) => {
  const w = watch(page)
  await toDesk(page, 'R4-TINY-3000-N0')
  const deck = await names(page)
  await pick(page, ['개발', '보안·시험', '영업'])
  await startCompany(page)
  let crisis = false
  for (let i = 0; i < 40; i++) {
    if (!crisis && (await page.getByRole('tab', { name: /^위기/ }).count())) { crisis = true; await page.getByRole('tab', { name: /^위기/ }).click(); await expect(page.getByRole('heading', { name: /지급하지 못한 돈/ })).toBeVisible(); await snap(page, `${info.project.name}-09-crisis`); await expect(page.getByRole('switch', { name: /긴급 운영자금/ })).toBeVisible() }
    if (!(await approve(page))) break
  }
  expect(crisis, '폐업 전에 지급 위기가 먼저 보여야 한다').toBe(true)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('지급불능')
  await expect(page.getByText(/결과를 가른 결정|회사를 지킨 결정|하나로 꼽을/)).toBeVisible({ timeout: 90_000 })
  await snap(page, `${info.project.name}-10-end`)

  await btn(page, '부검 보고서 보기').click()
  await expect(page.locator('.chain li')).not.toHaveCount(0)
  await page.waitForTimeout(1500)
  await snap(page, `${info.project.name}-11-autopsy`)
  await leaf(page, '운')
  await expect(page.getByRole('img', { name: /다른 시장 20곳/ })).toBeVisible({ timeout: 90_000 })
  // 원인을 사람 탓으로 적지 않는다
  for (const n of ['경과', '갈림길', '운', '점수']) { await leaf(page, n); expect(await page.locator('.game').innerText()).not.toMatch(/때문에 망|탓입니다|무능|잘못 뽑/) }
  await btn(page, '시간 되감기').click()
  await expect(page.getByRole('columnheader', { name: '바꾼 판' }).first()).toBeVisible()
  await snap(page, `${info.project.name}-12-lab`)
  const saved = await page.evaluate(() => Object.keys(localStorage).filter(k => /^runway\.save\.[^.]+$/.test(k)).map(k => [k, localStorage.getItem(k)]))
  await leaf(page, '이어 하기')
  await btn(page, '이 비교 결과를 기록에 남기기').click()
  await expect(btn(page, '따로 저장했습니다')).toBeVisible()
  // 원래 판은 한 글자도 바뀌지 않는다
  for (const [k, v] of saved) expect(await page.evaluate(k => localStorage.getItem(k), k as string)).toBe(v)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('runway.index')!).length)).toBe(saved.length + 1)

  await btn(page, '뒤로').click()
  await btn(page, '뒤로').click()
  await btn(page, '같은 이력서 10장으로 다시 도전').click()
  expect(await names(page)).toEqual(deck)
  await noSideScroll(page)
  expect(w.errors).toEqual([])
  expect(w.outside).toEqual([])
})

test('압축 진행으로 60개월까지: 회고 4번, 결말, 60개월 장부', async ({ page }, info) => {
  const w = watch(page)
  await toDesk(page, 'R4-NOVC-2027-S3', { pace: '압축' })
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  const n = await toEnd(page, '결재, 석 달 뒤로')
  info.annotations.push({ type: '60개월까지 결재 수', description: String(n) })
  expect(n, '압축은 석 달씩 넘어가고, 큰일이 온 달에만 멈춘다').toBeLessThanOrEqual(46)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('60개월')
  const s = await page.evaluate(() => JSON.parse(localStorage.getItem('runway.index')!)[0])
  expect(s.turn).toBe(60)
  expect(s.ending).not.toBe('insolvent')
  await expect(page.getByText(/회사를 지킨 결정|결과를 가른 결정|하나로 꼽을/)).toBeVisible({ timeout: 90_000 })
  await snap(page, `${info.project.name}-13-survive`)
  expect(w.errors).toEqual([])
})

test('갈림길에서 직접 이어 하면 그 달 다음부터 새 판으로 진행된다', async ({ page }) => {
  await toDesk(page, 'R4-TINY-3000-N0')
  await pick(page, ['개발', '영업'])
  await startCompany(page)
  await toEnd(page, '결재, 다음 달로')
  await btn(page, '부검 보고서 보기').click()
  await btn(page, '시간 되감기').click()
  await leaf(page, '다른 결정')
  if (!(await page.locator('details[open]').count())) await page.getByText(/바꿔 볼 수 있는 결정 모두/).click()
  const row = page.locator('details .pickrow').filter({ hasText: /[2-9]개월차/ }).first()
  const label = (await row.locator('.tiny').textContent())!
  await row.click()
  await expect(page.getByRole('columnheader', { name: '바꾼 판' }).first()).toBeVisible() // 고르면 비교가 바로 열린다
  await leaf(page, '이어 하기')
  await btn(page, new RegExp(`${label} 다음부터 직접`)).click()
  const m = Number(label.replace(/\D/g, ''))
  await answer(page)
  const cur = await page.evaluate(() => { const c = localStorage.getItem('runway.current')!; return JSON.parse(localStorage.getItem('runway.save.' + c)!) })
  expect(cur.turn).toBe(m)
  expect(cur.parent.month).toBe(m)
  await approve(page)
})
