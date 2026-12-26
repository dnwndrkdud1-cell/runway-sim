import { expect, test, type Page } from '@playwright/test'
import { approve, btn, pick, skipGuide, startCompany, toDesk, watch } from './helpers'
import { tour } from './screens'

const SIZES = [[1440, 900], [1366, 768], [1024, 768], [768, 1024], [390, 844], [375, 812], [360, 740]] as const
for (const [w, h] of SIZES) {
  test(`${w}×${h}: 가로 넘침 없음, 버튼 글자 잘림 없음, 누르는 곳 44px`, async ({ page }, info) => {
    test.skip((w < 700) !== (info.project.name === 'phone'), '다른 기기 설정에서 확인')
    test.setTimeout(240_000)
    await page.setViewportSize({ width: w, height: h })
    const bad: string[] = []
    let n = 0
    await tour(page, async name => {
      n++
      await page.waitForTimeout(150)
      const r = await page.evaluate(() => {
        const out: string[] = []
        const over = document.documentElement.scrollWidth - document.documentElement.clientWidth
        if (over > 0) out.push(`가로 ${over}px 넘침`)
        for (const e of document.querySelectorAll<HTMLElement>('button,summary,a[href],input:not(.sr),[role=switch]')) {
          const b = e.getBoundingClientRect()
          if (!b.width || !b.height || getComputedStyle(e).visibility === 'hidden') continue
          const t = (e.getAttribute('aria-label') ?? e.innerText ?? '').slice(0, 24).replace(/\n/g, ' ')
          if (e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible') out.push(`글자 잘림: ${t}`)
          // 글 속 링크와, 마우스로만 쓰는 PC 옆칸은 예외 (터치 화면에서는 옆칸도 44px)
          const inline = getComputedStyle(e).display === 'inline' || e.classList.contains('inlink') || !!e.closest('.side')
          if (!inline && (b.height < 43.5 || b.width < 30)) out.push(`작은 버튼 ${Math.round(b.width)}×${Math.round(b.height)}: ${t}`)
        }
        // 흘러가는 소식 띠와, 화면 읽기 프로그램에만 들리게 숨긴 글은 뺀다
        for (const e of document.querySelectorAll<HTMLElement>('h1,h2,h3,p,b,dd,dt,li')) if (!e.matches('.sr,.ticker') && getComputedStyle(e).clipPath !== 'inset(50%)' && e.scrollWidth > e.clientWidth + 2 && e.clientWidth > 0 && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).overflowX !== 'auto') out.push(`글 넘침 ${e.tagName}: ${(e.innerText ?? '').slice(0, 30)}`)
        return [...new Set(out)]
      })
      for (const x of r) bad.push(`[${name}] ${x}`)
    }, { end: w !== 1440 && w !== 1024 && w !== 390 })
    info.annotations.push({ type: '화면 수', description: String(n) })
    expect(bad.slice(0, 40).join('\n')).toBe('')
  })
}

/** 무대에 실제로 무엇이 그려졌는지 색 수로 센다. 벽만 있으면 열 가지를 넘지 않는다. */
const colours = (page: Page) => page.locator('.view canvas').first().evaluate((c: HTMLCanvasElement) => { const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data, s = new Set<number>(); for (let i = 0; i < d.length; i += 4) s.add((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]); return s.size })
test('작은 휴대폰의 어느 높이에서도 사무실이 그려진다', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', '휴대폰에서만')
  const { errors } = watch(page)
  await page.setViewportSize({ width: 360, height: 640 })
  await toDesk(page)
  await pick(page, ['개발', '영업'])
  const sweep = async () => {
    for (const h of [568, 600, 620, 632, 636, 638, 639, 640, 641, 644, 652, 667, 680, 700, 720, 740]) {
      await page.setViewportSize({ width: 360, height: h })
      await page.waitForTimeout(120)
      expect(await colours(page), `높이 ${h}`).toBeGreaterThan(24)
    }
  }
  await btn(page, /팀 짜기/).click()
  await skipGuide(page)
  await sweep()
  await btn(page, '예산 짜기').click()
  await btn(page, '회사 시작하기').click()
  await skipGuide(page)
  await sweep()
  expect(errors).toEqual([])
})
test('휴대폰을 눕히면 무대를 접고 서류에 자리를 준다', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', '휴대폰에서만')
  await toDesk(page)
  await pick(page, ['개발'])
  await startCompany(page)
  await page.setViewportSize({ width: 812, height: 375 })
  await page.waitForTimeout(200)
  expect(await page.locator('#sheet').evaluate(e => e.getBoundingClientRect().height)).toBeGreaterThan(100)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0)
  await approve(page)
})
