import { expect, test, type Page } from '@playwright/test'

export const CODE = 'R4-DAWN-1001-N1'
/** 화면 오류와 외부 요청을 모두 적어 둔다 */
export function watch(page: Page) {
  const errors: string[] = [], outside: string[] = []
  page.on('pageerror', e => errors.push(String(e)))
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
  // 다른 작업공간과 포트를 나눠도 해당 시험의 로컬 서버만 허용한다.
  const origin = new URL(test.info().project.use.baseURL ?? 'http://127.0.0.1:4173').origin
  page.on('request', r => {
    const url = r.url()
    if (/^(data:|blob:|file:)/.test(url)) return
    if (!origin.startsWith('http://127.0.0.1:') || new URL(url).origin !== origin) outside.push(url)
  })
  return { errors, outside }
}
/** 서류철의 색인표를 연다 */
export const leaf = (page: Page, name: string) => page.getByRole('tab', { name, exact: true }).click()
export const btn = (page: Page, name: string | RegExp, exact = typeof name === 'string') => page.getByRole('button', { name, exact })

/** 처음 안내가 떠 있으면 건너뛴다 */
export const skipGuide = async (page: Page) => { const b = btn(page, '안내 건너뛰기'); if (await b.count()) await b.click() }

/** 도전 코드로 시작해 이력서 책상까지 간다 */
export async function toDesk(page: Page, code = CODE, o: { pace?: string } = {}) {
  await page.goto('/')
  await btn(page, '도전 과제').click()
  await btn(page, /친구의 도전 코드/).click()
  await page.getByLabel('코드', { exact: true }).fill(code)
  await btn(page, '이 조건으로 시작').click()
  if (o.pace) await btn(page, o.pace).click()
  await btn(page, '대표 정하기').click()
  await btn(page, '사업 고르기').click()
  await btn(page, '이력서 10장 펼치기').click()
  await expect(page.getByRole('heading', { name: '지원자 10명' })).toBeVisible()
  await skipGuide(page)
}
export const names = (page: Page) => page.locator('.who button b').allTextContents()

/** 비교표에서 역할마다 맨 위 사람을 고른다 */
export async function pick(page: Page, roles: string[]) {
  await btn(page, '비교').click()
  for (const r of roles) {
    await btn(page, r).click()
    const rows = page.locator('.compare .scroll ul > li button.btn')
    for (let i = 0; i < 10; i++) if ((await rows.nth(i).getAttribute('aria-pressed')) === 'false') { await rows.nth(i).click(); break }
  }
}
export async function startCompany(page: Page) {
  await btn(page, /팀 짜기/).click()
  await btn(page, '예산 짜기').click()
  await btn(page, '회사 시작하기').click()
  await expect(page.locator('nav.nav')).toBeVisible()
  await skipGuide(page)
}
/** 이번 달 서류철을 넘기며 사건·제안에 답한다. how=0이면 첫 선택지 */
export async function answer(page: Page, how = 0) {
  const tabs = page.getByRole('tablist', { name: '이번 달 서류' }).getByRole('tab')
  for (let i = 0, n = await tabs.count(); i < n; i++) {
    const t = tabs.nth(i)
    const id = (await t.getAttribute('id')) ?? ''
    if (id === 'tab-board' && await t.locator('.bdg:not(.ok)').count()) {
      await t.click()
      const confirm = btn(page, '이 구성으로 선임과 미션 확인')
      if (await confirm.count()) await confirm.click()
      for (const group of await page.locator('#board [role=radiogroup]').all()) {
        if (!(await group.locator('[aria-checked=true]').count())) await group.getByRole('radio').first().click()
      }
      continue
    }
    if (!/^tab-(ev-|of-|offers|hr|move|duel|stand|relic)/.test(id) || (await t.locator('.ok').count())) continue
    await t.click()
    if (id === 'tab-offers') { await btn(page, '여력만큼 맡기').click(); continue }
    if (id === 'tab-duel' || id === 'tab-stand') { await btn(page, /^맡기기/).click(); continue }
    if (id === 'tab-relic') { await page.locator('#relic [role=radio]').nth(how % 3).click(); continue }
    if (id === 'tab-hr' || id === 'tab-move') { await btn(page, '추천대로 채우기').click(); continue }
    const o = page.locator('#sheet article [role=radiogroup] [role=radio]:not([disabled])').filter({ hasNotText: '제안을 받아들인다' }) // 회사 매각은 시험에서 고르지 않는다
    await o.nth(Math.min(how, (await o.count()) - 1)).click()
  }
}
const monthNow = (page: Page) => page.evaluate(() => { const c = localStorage.getItem('runway.current') ?? JSON.parse(localStorage.getItem('runway.index') ?? '[{}]')[0].id; const s = c && localStorage.getItem('runway.save.' + c); return s ? JSON.parse(s).turn as number : -1 })
export { monthNow }
/** 한 번 결재한다. 회고 화면이 뜨면 넘긴다. 끝났으면 false */
export async function approve(page: Page, kind: '결재, 다음 달로' | '석 달 진행' | '결재, 석 달 뒤로' = '결재, 다음 달로', how = 0): Promise<boolean> {
  await answer(page, how)
  const before = await monthNow(page)
  await btn(page, new RegExp('^' + kind)).click()
  await expect.poll(() => monthNow(page), { timeout: 5000 }).toBeGreaterThan(before)
  await page.waitForTimeout(60)
  const next = btn(page, /년차 시작/)
  if (await next.count()) await next.click()
  return !(await btn(page, '부검 보고서 보기').count())
}
export async function toEnd(page: Page, kind: Parameters<typeof approve>[1] = '석 달 진행', how = 0) {
  for (let i = 0; i < 70; i++) if (!(await approve(page, kind, how))) return i + 1
  throw new Error('70번 결재해도 끝나지 않음')
}
/** 가로로 넘치면 휴대폰 브라우저가 화면 전체를 축소해 버린다 */
export const noSideScroll = async (page: Page) => expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, Math.round((window.innerWidth - screen.width) * (matchMedia('(pointer:coarse)').matches ? 1 : 0)))), '가로 넘침').toBeLessThanOrEqual(0)
export async function snap(page: Page, name: string, full = true) { await page.waitForTimeout(650); await page.screenshot({ path: `docs/screens/${name}.png`, fullPage: full }) }
