import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import { decodeSave } from '../../src/state/save'
import { GOVERNANCE_SCENARIO } from '../../src/engine/version'
import { approve, btn, monthNow, noSideScroll, pick, skipGuide, toEnd, watch } from './helpers'

for (const [seed, risk] of [['R2ZZ-BXAT', true], ['SCVS-A6WU', false]] as const) {
  test(`일반 판 · 이사 선임 → ${risk ? '기만 위험 경고와 손실 예방 → 다음 시즌 → 결말' : '검증된 귀인과 협업'}`, async ({ page, context }, info) => {
    test.setTimeout(180000)
    page.setDefaultTimeout(10000)
    const w = watch(page)
    await context.setOffline(true)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(pathToFileURL('dist/index.html').href)
    await btn(page, '대표가 되기').click()
    await btn(page, '10억').click()
    await page.locator('summary', { hasText: '시드 직접 정하기' }).click()
    await page.locator('#seed').fill(seed)
    await btn(page, '대표 정하기').click()
    await btn(page, '사업 고르기').click()
    await btn(page, '이력서 10장 펼치기').click()
    await skipGuide(page)
    await pick(page, ['개발', '납품·검수'])
    await btn(page, /팀 짜기/).click()
    const directors = page.getByRole('group', { name: '사내이사' }).getByRole('button')
    await directors.nth(1).click()
    await btn(page, '품질').click()
    await btn(page, '0.5%').click()
    await expect(directors.nth(1)).toHaveAttribute('aria-pressed', 'true')
    const snap = async (name: string) => {
      await noSideScroll(page)
      await page.screenshot({ path: info.outputPath(name + '.png') })
    }
    await snap('team')
    await btn(page, '예산 짜기').click()
    await btn(page, '회사 시작하기').click()
    await skipGuide(page)
    const saved = async () => {
      const raw = await page.evaluate(() => {
        const id = localStorage.getItem('runway.current') ?? JSON.parse(localStorage.getItem('runway.index')!)[0].id
        return localStorage.getItem('runway.save.' + id)!
      })
      const x = decodeSave(raw)
      if (!x.ok) throw Error(x.why)
      expect(x.changed).toBe(false)
      return x.state
    }
    const s = await saved()
    expect(s.config.scenarioVersion).toBe(GOVERNANCE_SCENARIO)
    expect(s.governance?.seat).toEqual({ id: s.staff[1].id, bp: 50, mission: 'quality' })
    await approve(page)
    await page.locator('#tab-board').click()
    await expect(page.locator('#board')).toContainText('귀인 후보')
    await snap('candidate')
    await page.getByRole('radio', { name: /두 경로로 교차 확인/ }).click()
    await approve(page)
    await page.reload()
    await btn(page, /^이어하기/).click()
    await page.locator('#tab-board').click()
    await expect(page.locator('#board')).toContainText(risk ? '기만 위험 경고' : '검증된 귀인')
    await snap('decision')
    await page.getByRole('radio', { name: risk ? /협업 중단/ : /점검을 부탁한다/ }).click()
    await approve(page)
    const after = await saved()
    expect(after.governance?.losses).toBe(0)
    if (risk) {
      while (await monthNow(page) < 12) await approve(page)
      await page.locator('#tab-board').click()
      await expect(page.locator('#board')).toContainText('2년차')
      await directors.first().click()
      await btn(page, '재사용').click()
      await snap('renew')
      await approve(page)
      expect((await saved()).governance?.seat?.mission).toBe('reuse')
      await toEnd(page, '결재, 다음 달로')
      await expect(page.getByRole('heading', { name: '현장과 사람' })).toBeVisible()
      const end = await saved()
      expect(end.phase).toBe('ended')
      expect(end.outcome?.month).toBe(60)
      if (end.outcome?.ending === 'bootstrap') await expect(page.locator('.result')).toContainText('추가 투자 없이')
      await page.getByRole('heading', { name: '현장과 사람' }).scrollIntoViewIfNeeded()
      await snap('end')
    } else expect(after.mods.some(x => x.source === 'ally')).toBe(true)
    expect(w.errors).toEqual([])
    expect(w.outside).toEqual([])
  })
}

for (const code of ['R4-DAWN-1001-N1', 'R5-DAWN-1001-N1Y', 'daily']) {
  test(`도전과 오늘의 한 판 규칙 분리 · ${code}`, async ({ page, context }) => {
    const w = watch(page)
    await context.setOffline(true)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(pathToFileURL('dist/index.html').href + '#' + code)
    if (code === 'daily') await btn(page, '오늘의 판 시작').click()
    else {
      await btn(page, '이 조건으로 시작').click()
      await btn(page, '대표 정하기').click()
      await btn(page, '사업 고르기').click()
    }
    await btn(page, '이력서 10장 펼치기').click()
    await skipGuide(page)
    await pick(page, ['개발'])
    await btn(page, /팀 짜기/).click()
    const count = code.startsWith('R5') ? 1 : 0
    await expect(page.getByRole('group', { name: '사내이사' })).toHaveCount(count)
    await btn(page, '예산 짜기').click()
    await btn(page, '회사 시작하기').click()
    await skipGuide(page)
    await expect(page.locator('#tab-board')).toHaveCount(count)
    await approve(page)
    expect(await monthNow(page)).toBe(1)
    expect(w.errors).toEqual([])
    expect(w.outside).toEqual([])
  })
}
