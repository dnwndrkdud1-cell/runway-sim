import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { approve, btn, leaf, monthNow, pick, skipGuide, startCompany, toDesk } from './helpers'

test('내보내기 → 모두 지우기 → 불러오기 → 이어하기, 잘못된 파일은 거절', async ({ page }, info) => {
  await toDesk(page)
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  for (let i = 0; i < 12; i++) await approve(page)
  expect(await monthNow(page)).toBe(12)
  const raw = await page.evaluate(() => localStorage.getItem('runway.save.' + localStorage.getItem('runway.current')!))
  await page.reload()
  await btn(page, '지난 기록').click()
  const [d] = await Promise.all([page.waitForEvent('download'), btn(page, '파일로 내보내기').first().click()])
  const file = join(tmpdir(), `runway-${info.project.name}.json`)
  await d.saveAs(file)
  expect(JSON.parse(readFileSync(file, 'utf8')).run).toEqual(JSON.parse(raw!).run)
  // 브라우저가 계산한 판과 Node가 다시 계산한 판이 끝자리까지 같다
  const node = JSON.parse(execFileSync(process.execPath, ['--import', 'tsx', 'scripts/check-save.ts', file], { encoding: 'utf8' }))
  expect(node).toMatchObject({ ok: true, same: true, digest: JSON.parse(raw!).digest, turn: 12, ledgerProblems: [] })

  const input = page.locator('input[type=file]')
  const give = async (name: string, body: string | Buffer) => { await input.setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(body) }) }
  const before = await page.evaluate(() => JSON.stringify(localStorage))
  await give('bad.json', '{"app":"runway","schema":2,"run":{"config":{"seed":"<script>"}}}')
  await expect(page.locator('.toast.bad')).toBeVisible()
  await give('big.json', 'x'.repeat(2 * 1024 * 1024 + 10))
  await expect(page.locator('.toast.bad')).toContainText('2MB')
  await give('note.txt', '안녕')
  await expect(page.locator('.toast.bad')).toContainText('JSON')
  const evil = JSON.parse(raw!)
  evil.run.setup.companyName = '<img src=x onerror=alert(1)>'
  evil.run.plans[0].ad = 1e9
  await give('evil.json', JSON.stringify(evil))
  await expect(page.locator('.toast.bad')).toContainText('홍보비')
  expect(await page.evaluate(() => JSON.stringify(localStorage))).toBe(before) // 실패한 불러오기는 아무것도 바꾸지 않는다

  await expect(page.locator('.toast')).toHaveCount(0)
  await leaf(page, '설정')
  await btn(page, '이 브라우저의 기록 모두 지우기').click()
  await btn(page, '지우기').last().click()
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('runway.save')).length)).toBe(0)
  await input.setInputFiles(file)
  await expect(page.locator('.toast')).toContainText('불러왔습니다')
  await leaf(page, '판')
  await btn(page, '이어하기').first().click()
  await expect(page.locator('nav.nav')).toBeVisible()
  await approve(page)
  expect(await monthNow(page)).toBe(13)
})

test('진행 속도는 새로 고쳐도 남고, 차림표에서 바꿀 수 있다', async ({ page }) => {
  await toDesk(page, undefined, { pace: '압축' })
  await pick(page, ['개발', '영업'])
  await startCompany(page)
  await page.reload()
  await btn(page, /^이어하기/).click()
  await expect(btn(page, '한 달만')).toBeVisible()
  await btn(page, /차림표/).click()
  await btn(page, '기본').click()
  await page.keyboard.press('Escape')
  await expect(btn(page, '석 달 진행')).toBeVisible()
  await page.reload()
  await btn(page, /^이어하기/).click()
  await expect(btn(page, '석 달 진행')).toBeVisible()
})

test('저장이 깨지면 바로 전 달 백업으로 되돌린다', async ({ page }) => {
  await toDesk(page)
  await pick(page, ['개발'])
  await startCompany(page)
  for (let i = 0; i < 3; i++) await approve(page)
  await page.evaluate(() => localStorage.setItem('runway.save.' + localStorage.getItem('runway.current')!, '{깨진 글'))
  await page.reload()
  await btn(page, /^이어하기/).click()
  await expect(page.locator('.toast')).toContainText('되돌렸습니다')
  await expect(page.locator('nav.nav')).toBeVisible()
})

test('회사 이름에 태그를 넣어도 실행되지 않고 30자로 잘린다', async ({ page }) => {
  let alerted = false
  page.on('dialog', d => { alerted = true; void d.dismiss() })
  await page.goto('/')
  await btn(page, '대표가 되기').click()
  await btn(page, '대표 정하기').click()
  await page.getByLabel('회사 이름').fill('<img src=x onerror=alert(1)>가나다라마바사아자차카타파하가나다라마바사')
  await btn(page, '사업 고르기').click()
  await btn(page, '이력서 10장 펼치기').click()
  await skipGuide(page)
  await page.locator('.dock button').first().click()
  await startCompany(page)
  const name = await page.evaluate(() => JSON.parse(localStorage.getItem('runway.save.' + localStorage.getItem('runway.current')!)!).run.setup.companyName as string)
  expect(name).not.toMatch(/[<>&"']/)
  expect(name.length).toBeLessThanOrEqual(30)
  expect(alerted).toBe(false)
  expect(await page.locator('img[src=x]').count()).toBe(0)
})
