import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'
import cases from '../../data/comparables.v1.json' with { type: 'json' }
import { compareRun } from '../../src/comparables'
import { GOVERNANCE_SCENARIO, digest, replay } from '../../src/engine'
import { decodeSave } from '../../src/state/save'
import { approve, btn, leaf, noSideScroll, pick, skipGuide, watch } from './helpers'

for (const [months, loss] of [[12, false], [60, false], [12, true]] as const) {
  test(`신규 ${months}개월 · ${loss ? '기만 피해 일반 유형' : '성장 비교와 공식 출처'} · 창업, 개인 순위, 저장 복원, 부검`, async ({ page, context }, info) => {
    test.setTimeout(210_000)
    page.setDefaultTimeout(12000)
    const w = watch(page), file = pathToFileURL('dist/index.html').href
    const example = months === 12 ? cases.deployment : cases.publicProduct
    const code = 'R5-NOVC-2045-S3' + (months === 12 ? 'Y' : '')
    const prefix = loss ? 'loss' : String(months)
    const snap = async (name: string) => {
      await noSideScroll(page)
      await page.screenshot({ path: info.outputPath(prefix + '-' + name + '.png'), scale: 'css' })
    }
    await context.setOffline(true)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.goto(file)
    await snap('start')
    await btn(page, '도전 과제').click()
    await btn(page, /친구의 도전 코드/).click()
    await page.getByLabel('코드', { exact: true }).fill(code)
    await btn(page, '이 조건으로 시작').click()
    await btn(page, '대표 정하기').click()
    await btn(page, '사업 고르기').click()
    if (months === 60) await page.getByRole('radio', { name: /공공 GovTech/ }).click()
    await btn(page, '이력서 10장 펼치기').click()
    await skipGuide(page)
    await pick(page, ['개발', '납품·검수', '보안·시험', '영업'])
    await btn(page, /팀 짜기/).click()
    await btn(page, '품질').click()
    await btn(page, '0.5%').click()
    await snap('team')
    await btn(page, '예산 짜기').click()
    await btn(page, '회사 시작하기').click()
    await skipGuide(page)
    await expect(page.locator('#tab-board')).toHaveCount(1)
    for (let i = 0; i < months; i++) {
      if (i === 1) {
        await page.locator('#tab-board').click()
        await page.getByRole('radio', { name: loss ? /확인 전에 함께하기/ : /두 경로로 교차 확인/ }).click()
        await snap('ally')
      }
      if (months === 60 && await page.locator('#tab-release').count()) {
        await page.locator('#tab-release').click()
        await page.getByRole('radiogroup', { name: '출시 결정' }).getByRole('radio').first().click()
      }
      const contact = page.getByRole('tab', { name: /^명함/ })
      if (await contact.count()) {
        await contact.first().click()
        await page.locator('#sheet article [role=radio]:not([disabled])').last().click()
      }
      if (!(await approve(page))) break
    }
    const read = () => page.evaluate(() => {
      const id = JSON.parse(localStorage.getItem('runway.index')!)[0].id
      return { id, raw: localStorage.getItem('runway.save.' + id)!, ranking: localStorage.getItem('runway.ranking.v1')! }
    })
    const before = await read(), decoded = decodeSave(before.raw)
    if (!decoded.ok) throw Error(decoded.why)
    const { state, save } = decoded, result = compareRun(state)
    info.annotations.push({ type: '결산', description: JSON.stringify({ months, title: result.title, score: state.outcome?.score, projects: result.path.projects, collected: result.path.collected, launch: result.path.launch, scams: state.flags.scams ?? 0, losses: state.governance?.losses }) })
    expect(state.config.scenarioVersion).toBe(GOVERNANCE_SCENARIO)
    expect(state.governance).toBeDefined()
    expect(state.turn).toBe(months)
    expect(decoded.changed).toBe(false)
    expect(digest(replay(save.run))).toBe(save.digest)
    expect(state.governance!.losses).toBe(loss ? 260 : 0)
    if (loss) expect(result.match).toBeNull()
    else expect(result.title, JSON.stringify(info.annotations)).toBe(example.alias)
    const card = page.getByRole('region', { name: '성장 경로 비교' })
    await expect(card).toHaveCount(1)
    await expect(card.locator('h2')).toHaveText(result.title)
    await expect(page.getByRole('heading', { name: '현장과 사람' })).toBeVisible()
    await expect(card.locator('.growth-group')).toHaveCount(loss ? 0 : 2)
    for (const group of await card.locator('.growth-group').all()) await expect(group.locator('li')).toHaveCount(2)
    for (const { source, alias } of Object.values(cases)) {
      expect(await page.locator('main').innerText()).not.toContain(source.issuer)
      expect(before.ranking + before.raw).not.toContain(source.issuer)
      expect(before.ranking + before.raw).not.toContain(alias)
    }
    await expect(page.locator('.award')).toHaveCount(0, { timeout: 15000 })
    await snap('result')
    await card.evaluate(el => el.scrollIntoView({ block: 'start' }))
    await snap('comparison')
    await card.screenshot({ path: info.outputPath(prefix + '-card.png'), scale: 'css' })
    await card.getByText('이번 판에서 읽은 기록').click()
    const source = card.locator('.growth-source')
    if (loss) {
      await expect(card).toContainText('일반 유형')
      await expect(card.getByText('공식 출처와 성장 기록')).toHaveCount(0)
      await expect(source).toHaveCount(0)
      for (const x of Object.values(cases)) {
        for (const t of [x.source.issuer, x.alias, x.source.url]) await expect(card).not.toContainText(t)
      }
    } else {
      await expect(card).toContainText('선정 이유')
      await card.getByText('공식 출처와 성장 기록').click()
      await expect(source).toContainText('공식 출처 · ' + example.source.issuer)
      await expect(source).toContainText(example.source.url)
      await expect(source).toContainText(example.source.crossCheck.url)
      await source.evaluate(el => el.scrollIntoView({ block: 'center' }))
      await snap('source')
    }
    await expect(card.locator('a')).toHaveCount(0)
    await card.screenshot({ path: info.outputPath(prefix + '-evidence.png'), scale: 'css' })
    expect(await card.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
    await btn(page, '내 랭킹 보기').click()
    const row = page.getByRole('dialog').getByRole('listitem')
    await expect(row).toHaveCount(1)
    await expect(row).toContainText('이 판')
    await expect(row).toContainText(months + '개월')
    await expect(row).toContainText(state.outcome!.score.toLocaleString('ko-KR') + '점')
    expect(JSON.parse(before.ranking)).toMatchObject([{ id: before.id, mode: months === 12 ? 'short' : 'long', scenario: GOVERNANCE_SCENARIO }])
    await snap('ranking')
    await page.reload()
    await btn(page, '지난 기록').click()
    await btn(page, '결과 보기').click()
    await expect(card.locator('h2')).toHaveText(result.title)
    await expect(source).toBeHidden()
    await btn(page, '내 랭킹 보기').click()
    await expect(row).toHaveCount(1)
    await btn(page, '닫기').click()
    await btn(page, '부검 보고서 보기').click()
    await leaf(page, '점수')
    await expect(card.locator('h2')).toHaveText(result.title)
    if (loss) await expect(source).toHaveCount(0)
    await card.evaluate(el => el.scrollIntoView({ block: 'start' }))
    await snap('autopsy')
    expect(await read()).toEqual(before)
    expect(w).toEqual({ errors: [], outside: [] })
    writeFileSync(info.outputPath(prefix + '-observed.json'), JSON.stringify({
      viewport: page.viewportSize(), code, scenario: state.config.scenarioVersion, months, title: result.title,
      score: state.outcome!.score, ending: state.outcome!.ending, path: result.path,
      losses: state.governance?.losses, scams: state.flags.scams ?? 0, rankingRows: JSON.parse(before.ranking).length,
      digest: save.digest, errors: w.errors, outside: w.outside,
    }, null, 2) + '\n')
  })
}
