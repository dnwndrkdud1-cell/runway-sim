import { expect, test } from '@playwright/test'
import { btn, leaf, names, noSideScroll, skipGuide, snap, toDesk, watch } from './helpers'

test('처음 3분: 시작 → 이력서 10장 모두 열기 → 면접 3회 → 샘플 2회', async ({ page }, info) => {
  const w = watch(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('이력서 10장')
  await expect(page.getByText('통장 잔액 100,000,000원')).toBeVisible()
  await page.waitForTimeout(2400) // 제목 글자가 다 떨어질 때까지
  await snap(page, `${info.project.name}-01-start`, false)
  await toDesk(page)
  expect((await names(page)).length).toBe(10)
  await expect(page.getByText('아직 9장을 열어 보지 않았습니다')).toBeVisible()
  await snap(page, `${info.project.name}-02-resume`, false)

  await leaf(page, '역량')
  // 숨은 능력 수치가 화면 글이나 저장에 새지 않는다: 구간만 보인다
  await expect(page.locator('.range .v').first()).toHaveText(/^\d+~\d+$/)

  const before = await page.locator('.range .v').allTextContents()
  await btn(page, /^면접하기/).click()
  await expect(btn(page, /^면접함/)).toBeDisabled()
  const after = await page.locator('.range .v').allTextContents()
  const width = (s: string) => { const [a, b] = s.split('~').map(Number); return b - a }
  expect(Math.max(...after.map(width))).toBeLessThan(Math.max(...before.map(width)))
  await btn(page, /^작업 샘플/).click()
  await expect(btn(page, /^샘플 봄/)).toBeDisabled()

  for (let i = 1; i < 10; i++) {
    await btn(page, '다음 이력서').click()
    await expect(page.locator('.count span').first()).toHaveText(`${i + 1}/10`)
    if (i <= 2) await btn(page, /^면접하기/).click()
    if (i === 1) await btn(page, /^작업 샘플/).click()
  }
  await expect(page.getByText('모두 열어 보았습니다')).toBeVisible()
  await expect(btn(page, /^면접하기/)).toBeDisabled() // 3번 모두 썼다
  await expect(btn(page, /^작업 샘플/)).toBeDisabled()

  // 다시 보아도 추정 구간은 그대로다
  await page.locator('.who button').first().click()
  await page.waitForTimeout(500)
  const again = await page.locator('.range .v').allTextContents()
  await page.locator('.who button').nth(4).click()
  await page.waitForTimeout(500)
  await page.locator('.who button').first().click()
  await page.waitForTimeout(500)
  expect(await page.locator('.range .v').allTextContents()).toEqual(again)
  await noSideScroll(page)
  expect(w.errors).toEqual([])
  expect(w.outside).toEqual([])
})

test('화살표 키로 이력서를 넘기고 새로고침해도 책상이 남는다', async ({ page }) => {
  await toDesk(page)
  const list = await names(page)
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.count span').first()).toHaveText('2/10')
  await page.keyboard.press('ArrowLeft')
  await expect(page.locator('.count span').first()).toHaveText('1/10')
  await page.locator('.dock button').first().click()
  await page.waitForTimeout(100)
  await page.reload()
  await btn(page, '이력서 책상으로 돌아가기').click()
  expect(await names(page)).toEqual(list)
  await expect(page.locator('.who button.in')).toHaveCount(1)
})

test('첫 판의 열 명은 서로 다른 종이로 오고, 어느 종이에서도 글이 넘치지 않는다', async ({ page }, info) => {
  const phone = info.project.name === 'phone'
  if (phone) await page.setViewportSize({ width: 360, height: 640 })
  await page.goto('/')
  await btn(page, /^연습판/).click()
  await btn(page, '이력서 10장 펼치기').click()
  await skipGuide(page)
  const seen: string[] = [], bad: string[] = []
  for (let i = 0; i < 10; i++) {
    if (i) await btn(page, '다음 이력서').click()
    await expect(page.locator('.count span').first()).toHaveText(`${i + 1}/10`)
    await page.waitForTimeout(500) // 종이가 넘어오는 움직임이 끝난 뒤에 잰다
    const r = await page.locator('.cvbody').last().evaluate(el => {
      const box = el.getBoundingClientRect(), out: string[] = []
      for (const e of el.querySelectorAll<HTMLElement>('.top span,.top small,dt,dd,dd span,.mark,li > span,.who3,.foot')) {
        const b = e.getBoundingClientRect()
        if (b.width && (b.left < box.left - 1 || b.right > box.right + 1)) out.push(`밖으로 나감: ${e.textContent!.slice(0, 20)}`)
        if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline') out.push(`넘침: ${e.textContent!.slice(0, 20)}`)
      }
      return { form: [...el.classList].find(c => c.startsWith('f-'))!, marks: [...el.querySelectorAll('.claims .mark')].map(m => m.textContent), pay: el.querySelector('dl .pay dd')!.textContent, out }
    })
    seen.push(r.form)
    // 종이가 달라도 적힌 것의 종류와 순서는 같다
    expect(r.marks.slice(-2)).toEqual(['조건', '한계'])
    expect(r.marks.filter(m => m === '사실').length).toBeGreaterThan(0)
    expect(r.marks).toContain('주장')
    expect(r.pay).toMatch(/^월 [\d,]+만원$/)
    for (const x of r.out) bad.push(`[${r.form}] ${x}`)
    await noSideScroll(page)
    if (['f-pass', 'f-slip', 'f-term'].includes(r.form)) await snap(page, `${info.project.name}-22-paper-${r.form.slice(2)}`, false)
  }
  expect(new Set(seen).size).toBe(10)
  expect(bad.join('\n')).toBe('')
})
