import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { STORM, duelOf, foeScore, haggleGone, haggleNext, haggleUp, monthBrief, payableOf, relicOf, standMoney, stormCards, type GameState } from '../../src/engine'
import { LEAST } from '../../src/ui/contest'
import { answer, approve, btn, leaf, monthNow, noSideScroll, pick, skipGuide, snap, startCompany, watch } from './helpers'
import { openRare } from './states'

const saveOf = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('runway.save.' + localStorage.getItem('runway.current'))!))
const calmDown = async (page: Page) => { await page.waitForTimeout(300); for (let i = 0; i < 8 && (await page.locator('.cutin,.payday').count()); i++) { await page.keyboard.press('Shift'); await page.waitForTimeout(250) } }
/** 여섯 장 가운데 혼자 다른 서류의 번호(1부터) */
const odd = (page: Page) => page.evaluate(() => { const l = [...document.querySelectorAll('.gslip')].map(e => e.getAttribute('aria-label')!.replace(/^. 서류\. /, '')); return l.findIndex(x => l.filter(y => y === x).length === 1) + 1 })

test('폭풍 전야: 무엇이 몇 번 오는지 미리 알려 주고, 자세를 고르기 전에는 넘어가지 않는다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '폭풍 전야'), b = monthBrief(s), x = b.eve!, cards = stormCards(s.config)
  await expect(page.locator('.cutin').filter({ hasText: '폭풍이 온다' })).toBeVisible({ timeout: 6000 })
  await calmDown(page)
  await expect(page.locator('#sheet .flag.storm')).toContainText('폭풍이 온다')
  const rows = page.locator('.fore li')
  expect(await rows.count()).toBe(x.end - x.start + 1)
  for (let i = 0; i < x.end - x.start + 1; i++) { const c = cards.get(x.start + i)!; await expect(rows.nth(i)).toContainText(`악재 ${c.blows.length}`); if (c.duel) await expect(rows.nth(i)).toContainText('맞대결') }
  await snap(page, `${info.project.name}-23-eve`, false)
  const m = await monthNow(page)
  await btn(page, '이번 달 사건에 답하기').click()
  await page.waitForTimeout(300)
  expect(await monthNow(page)).toBe(m)
  await page.getByRole('radio', { name: /판돈을 올린다/ }).click()
  await approve(page)
  expect((await saveOf(page)).run.plans.at(-1).events[x.twist]).toBe('bet')
  await expect(page.locator('.hud .when')).toContainText(`폭풍 1/${x.end - x.start + 1}`)
  await expect(page.locator('.yearstrip li.storm').first()).toBeAttached()
  await noSideScroll(page)
  expect(w.errors).toEqual([])
})

test('맞대결을 직접 겨룬다: 적힌 범위의 상대와 견주고, 새로고침해도 점수가 그대로이며, 결재하면 그 결과가 남는다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '맞대결'), d = monthBrief(s).duel!, foe = foeScore(s.config.seed, s.turn + 1, d)
  await calmDown(page)
  await expect(page.locator('#duel')).toContainText(`${d.foe[0]}~${d.foe[1]}점`)
  await snap(page, `${info.project.name}-24-duel`, false)
  expect(d.def.game).toBe('find')
  await btn(page, '직접 겨루기').click()
  const arena = page.locator('.arena')
  await expect(arena).toHaveAttribute('role', 'dialog')
  await btn(page, '시작').click()
  for (let i = 0; i < 3; i++) {
    await expect(page.locator('.gslip')).toHaveCount(6)
    await page.waitForTimeout(250)
    const n = await odd(page)
    if (i === 1) { await page.keyboard.press(String((n % 6) + 1)); await expect(page.locator('.gslip.wrong')).toHaveCount(1); await snap(page, `${info.project.name}-25-find`, false) }
    await page.keyboard.press(String(n))
    await expect(page.locator('.gslip.right')).toHaveCount(1)
    await page.waitForTimeout(1050)
  }
  await expect(page.locator('.verdictstamp')).toBeVisible({ timeout: 8000 })
  const rows = await page.locator('.gend .sumline b').allInnerTexts(), hand = Number(rows[0])
  expect(hand).toBeGreaterThanOrEqual(80)
  expect(rows[1]).toBe(`+${d.bonus}`)
  expect(Number(rows[2])).toBe(hand + d.bonus)
  expect(Number(rows[3])).toBe(foe)
  await expect(page.locator('.verdictstamp')).toHaveText(hand + d.bonus >= foe ? '이겼다' : '졌다')
  await snap(page, `${info.project.name}-26-verdict`, false)
  await btn(page, '결재로 돌아가기').click()
  await expect(arena).toHaveCount(0)
  // 창을 닫았다 열어도 같은 점수다. 다시 겨룰 수 없다.
  await page.reload()
  await btn(page, /^이어하기/).click()
  await calmDown(page)
  await page.getByRole('tab', { name: /^맞대결/ }).click()
  await expect(page.locator('#duel .versus')).toContainText(`${hand + d.bonus}점`)
  await expect(btn(page, '직접 겨루기')).toHaveCount(0)
  await approve(page)
  expect((await saveOf(page)).run.plans.at(-1).play).toEqual({ [d.id]: hand })
  await page.waitForTimeout(400)
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('#sheet .log')).toContainText(new RegExp(`${hand + d.bonus} 대 ${foe}`))
  expect(w.errors).toEqual([])
})

test('박수 맞추기와 불 끄기: 키보드로 끝까지 할 수 있고 점수는 바닥에서 100 사이다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '마지막 승부'), b = monthBrief(s).stand!
  await calmDown(page)
  await expect(page.locator('#stand')).toContainText('마지막 승부')
  await expect(page.locator('#stand')).toContainText(new RegExp(`손으로 (${b.ways.map(x => b.line - x.bonus).join('|')})점이면 살아납니다`))
  await snap(page, `${info.project.name}-27-stand`, false)
  await page.getByRole('radio', { name: /밤샘 발표/ }).click()
  await btn(page, '직접 겨루기').click()
  await btn(page, '시작').click()
  await expect(page.locator('.gbeat')).toBeVisible({ timeout: 5000 })
  for (let i = 0; i < 4; i++) { await page.waitForTimeout(420); await page.keyboard.press(' '); await expect(page.locator('.gsay span')).toBeVisible(); if (!i) await snap(page, `${info.project.name}-28-beat`, false); await page.waitForTimeout(860) }
  await expect(page.locator('.verdictstamp')).toBeVisible({ timeout: 8000 })
  const hand = Number(await page.locator('.gend .sumline b').first().innerText()), r = standMoney(b, 'beat', hand)
  expect(hand).toBeGreaterThanOrEqual(LEAST)
  expect(hand).toBeLessThanOrEqual(100)
  await expect(page.locator('.verdictstamp')).toHaveText(r.won ? '살았다' : '모자라다')
  await btn(page, '돌아가기').click()
  await expect(page.locator('#stand')).toContainText(`${r.total}점`)
  await approve(page)
  // 지면 그달에 끝날 수 있다. 끝난 판도 기록에는 남는다.
  const save = await page.evaluate(() => { const id = localStorage.getItem('runway.current') ?? JSON.parse(localStorage.getItem('runway.index')!)[0].id; return JSON.parse(localStorage.getItem(`runway.save.${id}`)!) })
  expect(save.run.plans.at(-1).stand).toEqual({ how: 'beat', score: hand })
  expect(w.errors).toEqual([])
  // 불 끄기는 숫자 글쇠로
  await openRare(page, '불 끄기 맞대결')
  await calmDown(page)
  await btn(page, '직접 겨루기').click()
  await btn(page, '시작').click()
  await expect(page.locator('.racks')).toBeVisible({ timeout: 5000 })
  for (let i = 0; i < 60 && (await page.locator('.racks').count()); i++) {
    const n = await page.evaluate(() => [...document.querySelectorAll('.rack')].findIndex(e => e.classList.contains('on')) + 1)
    if (n) await page.keyboard.press(String(n))
    if (i === 14) await snap(page, `${info.project.name}-29-fire`, false)
    await page.waitForTimeout(150)
  }
  await expect(page.locator('.verdictstamp')).toBeVisible({ timeout: 15_000 })
  expect(Number(await page.locator('.gend .sumline b').first().innerText())).toBeGreaterThan(40)
  expect(w.errors).toEqual([])
})

test('승부를 시작하고 새로고침하면 바닥 점수로 치고, 다시 겨룰 수 없다', async ({ page }) => {
  const s = await openRare(page, '맞대결'), d = duelOf(s, s.turn + 1)!
  await calmDown(page)
  await expect(btn(page, /^맡기기/)).toContainText(`합쳐 ${STORM.duel.auto + d.bonus}점`)
  await btn(page, '직접 겨루기').click()
  await expect(page.locator('.gintro')).toContainText(`도중에 나가면 ${LEAST}점`)
  await btn(page, '시작').click()
  await page.waitForTimeout(300)
  await page.reload()
  await btn(page, /^이어하기/).click()
  await calmDown(page)
  await page.getByRole('tab', { name: /^맞대결/ }).click()
  await expect(page.locator('#duel')).toContainText(`겨루다가 나갔습니다. 손으로 ${LEAST}점`)
  await expect(page.locator('#duel .versus')).toContainText(`${LEAST + d.bonus}점`)
  await expect(btn(page, '직접 겨루기')).toHaveCount(0)
  await expect(btn(page, /^맡기기/)).toHaveCount(0)
  await approve(page)
  expect((await saveOf(page)).run.plans.at(-1).play).toEqual({ [d.id]: LEAST })
})

test('가로로 든 휴대폰에서도 시작과 맡기기가 한 화면에 있고, 불 끄기 아홉 칸이 엄지로 누를 만하고, 서류의 숫자가 꺾이지 않는다', async ({ page }) => {
  for (const [w, h] of [[568, 320], [640, 360], [844, 390]]) {
    await page.setViewportSize({ width: w, height: h })
    await openRare(page, '불 끄기 맞대결')
    await calmDown(page)
    await btn(page, '직접 겨루기').click()
    await page.waitForTimeout(450) // 밀려 올라오는 움직임이 끝난 뒤에 잰다
    for (const b of await page.locator('.gintro .btn').all()) { const r = (await b.boundingBox())!; expect(r.y).toBeGreaterThanOrEqual(0); expect(r.y + r.height).toBeLessThanOrEqual(h) }
    await btn(page, '시작').click()
    await expect(page.locator('.racks')).toBeVisible({ timeout: 5000 })
    const l = await page.locator('.rack').evaluateAll(e => e.map(x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom] }))
    expect(l).toHaveLength(9)
    for (const [a, t, r, b] of l) { expect(r - a).toBeGreaterThanOrEqual(44); expect(b - t).toBeGreaterThanOrEqual(44); expect(a).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(w); expect(b).toBeLessThanOrEqual(h) }
    for (let i = 0; i < 8; i++) expect(l[i][2]).toBeLessThanOrEqual(l[i + 1][0] + 1)
    await openRare(page, '맞대결')
    await calmDown(page)
    await btn(page, '직접 겨루기').click()
    await btn(page, '시작').click()
    await expect(page.locator('.slips')).toBeVisible({ timeout: 5000 })
    const high = await page.locator('.gslip .num>span').evaluateAll(e => Math.max(...e.map(x => x.getBoundingClientRect().height)))
    expect(high).toBeLessThan(34)
    const wide = await page.locator('.gslip').evaluateAll(e => Math.max(...e.map(x => x.scrollWidth - x.clientWidth)))
    expect(wide).toBeLessThanOrEqual(1)
  }
})

test('맡기면 55점으로 치고, 천천히를 켜도 그대로 할 수 있다', async ({ page }) => {
  const s = await openRare(page, '맞대결'), d = duelOf(s, s.turn + 1)!
  await calmDown(page)
  await btn(page, '직접 겨루기').click()
  await page.getByRole('switch', { name: /천천히/ }).click()
  await page.locator('.arena').getByRole('button', { name: /^맡기기/ }).click()
  await expect(page.locator('.arena')).toHaveCount(0)
  await expect(btn(page, /^맡기기/)).toHaveAttribute('aria-pressed', 'true')
  await approve(page)
  const save = await saveOf(page)
  expect(save.run.plans.at(-1).play).toEqual({})
  await page.waitForTimeout(400)
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('#sheet .log')).toContainText(`${STORM.duel.auto + d.bonus} 대`)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('runway.prefs')!).slow)).toBe(true)
})

test('동아줄: 줄마다 이번 달 통장이 어떻게 되는지 바로 보이고, 적힌 돈이 그대로 들어온다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '동아줄'), e = monthBrief(s).events.find(x => x.def.rope)!
  await calmDown(page)
  await expect(page.locator('.view.m-rope .hang')).toHaveText('동아줄')
  await snap(page, `${info.project.name}-30-rope`, false)
  const note = page.locator('#ev-L0 .note'), before = await note.innerText()
  await page.locator('#ev-L0 [role=radio]').first().click()
  await expect(note).not.toHaveText(before)
  await expect(note).toContainText('이 줄을 잡으면')
  const cash = e.def.choices[0].effects.find(x => x.k === 'gain')! as { v: number }
  await answer(page)
  await approve(page)
  await page.waitForTimeout(400)
  await page.locator('nav.nav button', { hasText: '장부' }).click()
  await leaf(page, '통장')
  await expect(page.locator('#sheet')).toContainText(cash.v.toLocaleString('ko-KR'))
  expect(w.errors).toEqual([])
})

test('비법: 고른 것이 무대 위에 놓이고, 무엇에 듣는지 언제든 볼 수 있다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '첫 비법'), l = monthBrief(s).draft!
  await calmDown(page)
  await page.waitForTimeout(1600)
  await expect(page.locator('.flipper.open')).toHaveCount(3)
  await snap(page, `${info.project.name}-31-relic`, false)
  await page.locator('.flipper').first().focus()
  await page.keyboard.press('ArrowRight')
  await expect(page.locator('.flipper').nth(1)).toHaveAttribute('aria-checked', 'true')
  await answer(page)
  await approve(page)
  expect((await saveOf(page)).run.plans.at(-1).relic).toBe(l[1])
  await page.waitForTimeout(400)
  await page.getByRole('button', { name: '가진 비법 1개 보기' }).click()
  await expect(page.getByRole('dialog')).toContainText(relicOf(l[1])!.name)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect(w.errors).toEqual([])
})

test('더 부르기: 단추의 확률은 엔진 값이고, 한 번 부른 값은 새로고침해도 돌아오지 않는다', async ({ page }) => {
  const w = watch(page), s = await openRare(page, '제안 하나'), c = monthBrief(s).offers[0]
  await calmDown(page)
  const open = async () => { await page.getByRole('tab', { name: /^제안/ }).click() }
  await open()
  let k = 0
  for (; k < 5; k++) {
    const b = page.locator('.haggle .btn')
    await expect(b).toContainText(`+${Math.round(haggleUp(k + 1) * 100)}%, 떠날 확률 ${Math.max(1, Math.round(haggleNext(s, k + 1) * 100))}%`)
    await b.click()
    if (haggleGone(s, c, k + 1)) break
    await expect(page.locator('.price')).toContainText((Math.round((c.amount * (1 + haggleUp(k + 1))) / 10) * 10).toLocaleString('ko-KR'))
  }
  const lost = k < 5
  await expect(page.locator('.haggle')).toContainText(lost ? '자리를 떴습니다' : `+${Math.round(haggleUp(5) * 100)}%`)
  await page.reload()
  await btn(page, /^이어하기/).click()
  await calmDown(page)
  await open()
  await expect(page.locator('.haggle')).toContainText(lost ? '자리를 떴습니다' : `+${Math.round(haggleUp(5) * 100)}%`)
  await answer(page)
  await approve(page)
  expect((await saveOf(page)).run.plans.at(-1).haggle).toEqual({ [c.id]: Math.min(5, k + 1) })
  expect(w.errors).toEqual([])
})

test('기세가 가득 차면 악재를 없던 일로 만들 수 있다', async ({ page }) => {
  const w = watch(page), s = await openRare(page, '기세'), blow = monthBrief(s).events.find(e => e.def.flash === 'blow' && !e.noop)!
  await calmDown(page)
  await btn(page, /^기세 폭발/).click()
  await page.getByRole('radio', { name: /^판 뒤집기/ }).click()
  await expect(page.locator('.heat.set')).toContainText('판 뒤집기')
  await expect(page.locator(`#tab-ev-${blow.id} .ok`)).toBeVisible()
  await answer(page)
  await approve(page)
  await page.waitForTimeout(400)
  await page.getByRole('tab', { name: '결산' }).click()
  const more = btn(page, /^나머지 \d+건$/)
  if (await more.count()) await more.click()
  await expect(page.locator('#sheet .log')).toContainText('판을 뒤집었습니다')
  await expect(page.locator('.heat')).not.toHaveClass(/full/)
  expect(w.errors).toEqual([])
})

test('오늘의 한 판: 열두 달 안에 끝나고, 결과와 이어 한 날이 남고, 글로 복사된다', async ({ page, context }, info) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {})
  await page.clock.setFixedTime(new Date(2026, 11, 28, 10, 0))
  const w = watch(page)
  await page.goto('/#daily')
  const sheet = page.getByRole('dialog', { name: '오늘의 한 판' })
  await expect(sheet).toContainText('12월 28일(월)')
  await expect(sheet).toContainText('표준')
  await snap(page, `${info.project.name}-32-daily`, false)
  await btn(page, '오늘의 판 시작').click()
  await btn(page, '이력서 10장 펼치기').click()
  await skipGuide(page)
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  expect(await page.locator('.path').first().locator('i').count()).toBe(12)
  let on = true
  for (let i = 0; i < 14 && on; i++) on = await approve(page)
  await expect(btn(page, '부검 보고서 보기')).toBeVisible()
  const save = await saveOf(page).catch(() => null)
  void save
  await expect(page.locator('.result')).toContainText('오늘의 한 판, 12월 28일(월)')
  await expect(page.locator('.result')).toContainText('1일째')
  await page.waitForTimeout(700)
  await snap(page, `${info.project.name}-33-daily-end`, false)
  await btn(page, /결과 복사해서 자랑하기/).click()
  const clip = await page.evaluate(() => Promise.race([navigator.clipboard.readText().catch(() => ''), new Promise<string>(r => setTimeout(() => r(''), 800))]))
  if (clip) {
    expect(clip).toContain('오늘의 한 판, 12월 28일(월) 표준')
    expect(clip).toContain('#daily')
    // Windows 클립보드의 CRLF와 다른 운영체제의 LF 모두 줄 경계로 읽는다.
    const grid = clip.split(/\r?\n/)[1].replace(/\uFE0F/g, '')
    expect([...grid]).toHaveLength(12)
    info.annotations.push({ type: '일일 공유', description: (clip.includes('\r\n') ? 'CRLF' : 'LF') + ' · 12칸' })
  }
  await btn(page, '처음 화면으로').click()
  await btn(page, /^오늘의 한 판/).click()
  await expect(sheet).toContainText('첫 판')
  await expect(btn(page, '한 번 더 도전')).toBeVisible()
  await expect(page.locator('.week .now')).toHaveClass(/ok|try/)
  await noSideScroll(page)
  expect(w.errors).toEqual([])
  expect(w.outside).toEqual([])
})

test('악몽과 한 해짜리 판을 고를 수 있고, 도전 코드에도 담긴다', async ({ page }) => {
  await page.goto('/')
  await btn(page, '대표가 되기').click()
  await btn(page, '악몽').click()
  await btn(page, '한 해').click()
  await expect(page.locator('#sheet')).toContainText('폭풍이 두 번')
  await btn(page, '대표 정하기').click()
  await btn(page, '사업 고르기').click()
  await btn(page, '이력서 10장 펼치기').click()
  await skipGuide(page)
  await pick(page, ['개발'])
  await startCompany(page)
  const save = await saveOf(page)
  expect(save.run.config).toMatchObject({ difficulty: 'nightmare', months: 12 })
  await page.goto('/')
  await btn(page, '도전 과제').click()
  await btn(page, /친구의 도전 코드/).click()
  await page.getByLabel('코드', { exact: true }).fill(`r4-${save.run.config.seed}-x1y`)
  await btn(page, '이 조건으로 시작').click()
  await expect(btn(page, '악몽')).toHaveAttribute('aria-pressed', 'true')
  await expect(btn(page, '한 해')).toHaveAttribute('aria-pressed', 'true')
})

test('급여일의 봉투: 빠듯한 달에만 나오고, 누르면 바로 넘어가며, 움직임을 끄면 나오지 않는다', async ({ page }, info) => {
  const go = async () => {
    const s: GameState = await openRare(page, '위기')
    await calmDown(page)
    await answer(page)
    await btn(page, /^결재, 다음 달로/).click()
    await expect.poll(() => monthNow(page), { timeout: 5000 }).toBeGreaterThan(s.turn)
    return s
  }
  const s = await go()
  expect(payableOf(s)).toBeGreaterThan(0)
  await expect(page.locator('.payday')).toBeVisible()
  await page.waitForTimeout(1500)
  await snap(page, `${info.project.name}-34-payday`, false)
  await page.keyboard.press('Shift')
  await expect(page.locator('.payday')).toHaveCount(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await go()
  await page.waitForTimeout(500)
  await expect(page.locator('.payday')).toHaveCount(0)
})

test('1.6에서 하던 판을 열면 폭풍과 맞수 없이 그때 그대로 이어진다', async ({ page }) => {
  const w = watch(page), old = JSON.parse(readFileSync('tests/fixtures/old-rules-13.json', 'utf8'))
  const g = Array.isArray(old) ? old[0] : old.runs?.[0] ?? old, run = g.run ?? g, plans = run.plans.slice(0, 6)
  const { makeSave, encodeSave } = await import('../../src/state/save'), { replayFull } = await import('../../src/engine')
  const r = { ...run, plans }, state = replayFull(r).state
  await page.goto('/')
  await page.evaluate(([t, info]) => { localStorage.setItem('runway.save.gold', t); localStorage.setItem('runway.index', JSON.stringify([JSON.parse(info)])); localStorage.setItem('runway.current', 'gold') }, [encodeSave(makeSave(r, state, 'gold', '2026-12-25T00:00:00.000Z')), JSON.stringify({ id: 'gold', name: '옛 회사', turn: state.turn, seed: run.config.seed, sector: run.setup.sector, capital: run.config.capital, difficulty: run.config.difficulty, savedAt: '2026-12-25T00:00:00.000Z' })] as const)
  await page.reload()
  await btn(page, /^이어하기/).click()
  await expect(page.getByText(/1\.6 규칙으로 이어지는 판입니다/).first()).toBeVisible()
  await skipGuide(page)
  // 결산에도 왜 폭풍이 없는지 적혀 있다
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('#sheet')).toContainText('1.6 규칙으로 이어지는 판입니다')
  await expect(page.locator('.heat')).toHaveCount(0)
  await expect(page.locator('.rival')).toHaveCount(0)
  await approve(page)
  expect((await saveOf(page)).run.config.scenarioVersion).toBe('season1-v1.3')
  expect(w.errors).toEqual([])
})

test('예전 규칙으로 둔 판과 연습판은 무엇이 나오지 않는지 알려 주고, 목록에도 이름표가 붙는다', async ({ page }) => {
  const w = watch(page)
  for (const [name, note, tag] of [['1.6의 판', '1.6 규칙으로 이어지는 판입니다. 폭풍, 맞수, 비법, 더 부르기는 새로 시작한 판에 나옵니다', '1.6 규칙'], ['1.2의 판', '예전 규칙으로 이어지는 판입니다. 모임, 인사이동, 폭풍, 맞수, 비법, 더 부르기는 새로 시작한 판에 나옵니다', '예전 규칙']] as const) {
    await openRare(page, name)
    await calmDown(page)
    await page.getByRole('tab', { name: '결산' }).click()
    await expect(page.locator('#sheet')).toContainText(note)
    await expect(page.locator('.heat')).toHaveCount(0)
    await page.goto('/')
    await btn(page, '지난 기록').click()
    await expect(page.locator('#sheet')).toContainText(tag)
  }
  await page.evaluate(() => localStorage.clear())
  await page.goto('/')
  await btn(page, /연습판/).click()
  for (const n of ['대표 정하기', '사업 고르기', '이력서 10장 펼치기']) if (await btn(page, n).count()) await btn(page, n).click()
  await expect(page.getByRole('heading', { name: '지원자 10명' })).toBeVisible()
  await skipGuide(page)
  await pick(page, ['개발'])
  await startCompany(page)
  await page.getByRole('tab', { name: /^(결산|첫날)$/ }).click()
  await expect(page.locator('#sheet')).toContainText('연습판에는 폭풍, 맞수, 비법, 더 부르기가 없습니다')
  expect(w.errors).toEqual([])
})
