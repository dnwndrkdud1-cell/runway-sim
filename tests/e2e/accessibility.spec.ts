import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'
import { answer, btn, leaf, monthNow, toDesk } from './helpers'
import { tour } from './screens'

const AXE = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
interface V { id: string; impact: string; nodes: { target: string[]; failureSummary: string }[] }

test('모든 화면 axe 검사: 심각·중대 위반 0건', async ({ page }, info) => {
  test.setTimeout(300_000)
  const bad: string[] = [], minor = new Set<string>()
  let n = 0
  await tour(page, async name => {
    n++
    await page.waitForTimeout(350)
    await page.evaluate(AXE)
    const v = await page.evaluate(async () => (await (window as unknown as { axe: { run: (d: Document, o: object) => Promise<{ violations: V[] }> } }).axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations)
    for (const x of v) for (const node of x.nodes) {
      const line = `[${name}] ${x.id} (${x.impact}) ${node.target.join(' ')} — ${node.failureSummary.split('\n').slice(1, 3).join(' ').trim()}`
      if (x.impact === 'serious' || x.impact === 'critical') bad.push(line); else minor.add(`${x.id} (${x.impact})`)
    }
  })
  info.annotations.push({ type: 'axe', description: `${n}개 화면, 가벼운 위반 종류: ${[...minor].join(', ') || '없음'}` })
  expect(bad.slice(0, 30).join('\n')).toBe('')
})

test('키보드만으로 시작해서 한 달을 결재한다', async ({ page }, info) => {
  test.skip(info.project.name === 'phone', 'PC에서만 확인')
  await page.goto('/')
  await page.waitForTimeout(1500)
  const press = async (name: string | RegExp) => {
    for (let i = 0; i < 90; i++) {
      const t = await page.evaluate(() => { const e = document.activeElement as HTMLElement | null; return e ? (e.getAttribute('aria-label') ?? e.innerText ?? '').trim() : '' })
      if (typeof name === 'string' ? t === name : name.test(t)) {
        // 초점 테두리가 보여야 한다
        expect(await page.evaluate(() => getComputedStyle(document.activeElement!).outlineStyle)).not.toBe('none')
        await page.keyboard.press('Enter')
        await page.waitForTimeout(150)
        return
      }
      await page.keyboard.press('Tab')
    }
    throw new Error(`Tab으로 ${String(name)}에 닿지 못함`)
  }
  await press('대표가 되기')
  await press('대표 정하기')
  await press('사업 고르기')
  await press('이력서 10장 펼치기')
  await press('다음')
  await press('안내 건너뛰기')
  await press(/뽑기$/)
  await press(/^팀 짜기/)
  await press('예산 짜기')
  await press('회사 시작하기')
  await page.waitForTimeout(200)
  await press('안내 건너뛰기')
  if (await btn(page, '이번 달 사건에 답하기').count()) await answer(page)
  await press(/^결재, 다음 달로/)
  await page.waitForTimeout(600)
  expect(await monthNow(page)).toBe(1)
})

test('창은 Esc로 닫히고 초점이 돌아오며, 라디오는 화살표로 움직인다', async ({ page }) => {
  await toDesk(page)
  await leaf(page, '궁합')
  const open = btn(page, '지원자를 더 받고 싶다면')
  await open.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  for (let i = 0; i < 6; i++) await page.keyboard.press('Tab')
  expect(await page.evaluate(() => !!document.activeElement?.closest('[role=dialog]'))).toBe(true) // 초점이 창 밖으로 나가지 않는다
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(open).toBeFocused()
  await btn(page, '뒤로').click()
  const first = page.getByRole('radio', { name: /소비자 AI SaaS/ })
  await first.click()
  await page.keyboard.press('ArrowDown')
  await expect(page.getByRole('radio', { name: /기업 AX 자동화/ })).toHaveAttribute('aria-checked', 'true')
})

test('움직임 줄이기 설정이면 애니메이션이 없다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toContainText('몇 개월 버틸까', { timeout: 300 })
  expect(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length)).toBe(0)
  expect(await page.evaluate(() => document.documentElement.classList.contains('still'))).toBe(true)
})
