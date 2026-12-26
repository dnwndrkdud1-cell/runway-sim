import { expect, test } from '@playwright/test'
import { COEF, ROLE_NAMES, betOdds, monthBrief, teamMetrics } from '../../src/engine'
import { derive } from '../../src/ui/derive'
import { won } from '../../src/ui/text'
import { answer, approve, btn, leaf, monthNow, noSideScroll, pick, snap, startCompany, toDesk, watch } from './helpers'
import { openRare } from './states'

test('다섯 달 결재, 장부 상세, 새로고침 뒤 이어하기', async ({ page }, info) => {
  const w = watch(page)
  await toDesk(page)
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  const times: number[] = []
  for (let i = 0; i < 5; i++) {
    await answer(page)
    if (i === 3) await snap(page, `${info.project.name}-05-month`)
    const t = Date.now()
    await approve(page)
    times.push(Date.now() - t)
  }
  expect(await monthNow(page)).toBe(5)
  await page.locator('nav.nav button', { hasText: '장부' }).click()
  const cash = await page.locator('.big').first().textContent()
  await snap(page, `${info.project.name}-06-ledger`)
  await leaf(page, '통장')
  await expect(page.getByRole('heading', { name: '5개월차 통장' })).toBeVisible()
  // 이월 + 입금 − 지급 = 월말
  const line = (await page.getByText(/^이월 /).textContent())!
  const [a, b, c, d] = line.match(/−?[\d,]+/g)!.map(x => Number(x.replace(/,/g, '').replace('−', '')))
  expect(a + b - c).toBe(d)
  await btn(page, '이전 달').click()
  await expect(page.getByRole('heading', { name: '4개월차 통장' })).toBeVisible()

  await page.locator('nav.nav button', { hasText: '시장' }).click()
  await btn(page, '왜 변했나요').first().click()
  await expect(page.getByRole('dialog')).toContainText('영업·고객 활동')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await snap(page, `${info.project.name}-07-market`)
  await page.locator('nav.nav button', { hasText: '사람' }).click()
  await btn(page, /님 자세히$/, false).first().click()
  await expect(page.getByRole('dialog').locator('.range').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await snap(page, `${info.project.name}-08-people`)

  await page.reload()
  await btn(page, /^이어하기/).click()
  await page.locator('nav.nav button', { hasText: '장부' }).click()
  expect(await page.locator('.big').first().textContent()).toBe(cash)
  expect(await monthNow(page)).toBe(5)
  await noSideScroll(page)
  expect(w.errors).toEqual([])
  expect(w.outside).toEqual([])
  info.annotations.push({ type: '결재 한 번(ms)', description: times.join(', ') })
})

test('사건에 답하기 전에는 결재되지 않는다', async ({ page }) => {
  await toDesk(page)
  await pick(page, ['개발', '영업'])
  await startCompany(page)
  for (let i = 0; i < 12; i++) {
    if (await btn(page, '이번 달 사건에 답하기').count()) {
      const m = await monthNow(page)
      await btn(page, '이번 달 사건에 답하기').click()
      await page.waitForTimeout(400)
      expect(await monthNow(page)).toBe(m)
      await answer(page)
      await expect(btn(page, /^결재, 다음 달로/)).toBeVisible()
      return
    }
    await approve(page)
  }
  throw new Error('열두 달 동안 사건이 없었음')
})

test('빠르게 여러 번 눌러도 한 달만 지나간다', async ({ page }) => {
  await toDesk(page)
  await pick(page, ['개발'])
  await startCompany(page)
  await answer(page)
  const b = btn(page, /^결재, 다음 달로/)
  await Promise.all([b.click(), b.click({ timeout: 1000 }).catch(() => {}), b.click({ timeout: 1000 }).catch(() => {})])
  await page.waitForTimeout(900)
  const s = await page.evaluate(() => { const c = localStorage.getItem('runway.current')!; return JSON.parse(localStorage.getItem('runway.save.' + c)!) })
  expect(s.run.plans.map((p: { month: number }) => p.month)).toEqual(s.run.plans.map((_: unknown, i: number) => i + 1))
  expect(s.turn).toBe(s.run.plans.length)
})

test('압축에서 다섯 번 빠르게 눌러도 새 결산을 보기 전에는 더 지나가지 않는다', async ({ page }) => {
  await toDesk(page, undefined, { pace: '압축' })
  await pick(page, ['개발', '영업'])
  await startCompany(page)
  const from = await monthNow(page), at = await page.locator('.go .seal').boundingBox()
  for (let i = 0; i < 5; i++) { await page.mouse.click(at!.x + at!.width / 2, at!.y + at!.height / 2); await page.waitForTimeout(250) }
  expect(await monthNow(page)).toBeLessThanOrEqual(from + 3)
  expect(await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('runway.save.' + localStorage.getItem('runway.current'))!); return s.run.plans.filter((p: { auto?: boolean }) => !p.auto).length })).toBe(1)
})

test('결산표의 금액은 인쇄가 끝난 뒤 모두 보인다', async ({ page }) => {
  await toDesk(page)
  await pick(page, ['개발', '납품·검수'])
  await startCompany(page)
  await approve(page)
  await page.waitForTimeout(700) // 둘째 달에는 비법 서류가 먼저 펼쳐진다
  await page.getByRole('tab', { name: '결산' }).click()
  const table = page.locator('.bank.report').first()
  await expect(table).toBeVisible()
  await page.waitForTimeout(3200)
  for (const c of await table.locator('.ln').all()) {
    const s = await c.evaluate(e => { const x = getComputedStyle(e); return [x.opacity, x.transform, x.clipPath] })
    expect(s).toEqual(['1', 'none', 'none'])
  }
  // 움직임을 없앤 모습과 한 점도 다르지 않아야 한다
  const a = await table.screenshot()
  await page.addStyleTag({ content: '.bank.print .ln{animation:none!important}' })
  expect(Buffer.compare(a, await table.screenshot())).toBe(0)
})

test('위기 화면이 알려 준 대로 된다', async ({ page }) => {
  const s = await openRare(page, '위기')
  await expect(page.locator('.cutin').first()).toContainText('지급 위기!')
  await answer(page) // 사건과 제안의 답도 이번 달 돈을 바꾸므로 먼저 답해 둔다
  await page.getByRole('tab', { name: /^위기/ }).click()
  const verdict = page.locator('.verdict')
  await expect(verdict).toBeVisible()
  const read = async () => (await verdict.innerText()).replace(/\s+/g, ' ')
  const before = await read()
  for (const n of ['긴급 운영자금 빌리기', '받을 돈을 미리 현금으로', '홍보와 도구 줄이기']) { const x = page.getByRole('switch', { name: new RegExp(n) }); if (await x.isEnabled()) await x.click() }
  const after = await read()
  expect(after).not.toBe(before)
  // 판정, 계산표, 결재 단추가 같은 숫자를 말한다
  const total = (await page.locator('#sheet .bank .ln.tot').innerText()).replace(/[^\d]/g, '')
  expect(after.replace(/억 ?/, '').replace(/[^\d]/g, '')).toContain(total.slice(0, 3))
  expect(await page.locator('.seal').getAttribute('data-note')).toMatch(/모자람|월말/)
  await btn(page, /^결재, 다음 달로/).click()
  await expect.poll(() => monthNow(page), { timeout: 5000 }).toBeGreaterThan(s.turn)
  if (/문을 닫습니다/.test(after)) await expect(btn(page, '부검 보고서 보기')).toBeVisible()
  else await expect(page.getByRole('tab', { name: /^위기/ })).toHaveCount(/남습니다/.test(after) ? 0 : 1)
})

test('떠날 수 있는 사람이 있는 위기: 서류는 퇴직 정산까지 나간 바닥을 말하고, 사람 서류에 이달에 떠날 확률이 적힌다', async ({ page }) => {
  const s = await openRare(page, '떠날 위기'), d = derive(s, { month: s.turn + 1, events: {}, offers: {}, crisis: [] }), w = d.next.worst!
  await page.getByRole('tab', { name: /^위기/ }).click()
  await expect(page.locator('.verdict')).toContainText(`퇴직 정산 ${won(w.quit!.cost)}을 주면`)
  await expect(page.locator('.verdict')).toContainText(won(-w.end))
  await page.locator('nav.nav button', { hasText: '사람' }).click()
  const note = page.locator('#sheet .note.amber').filter({ hasText: '이달 말에' }).first(), pct = async () => Number((await note.innerText()).match(/확률 (\d+)%/)?.[1] ?? 0)
  await expect(note).toContainText('떠날 확률')
  const before = await pct()
  // 쉬어 가기를 고르면 같은 자리의 확률이 내려간다
  await page.locator('nav.nav button', { hasText: '결정' }).click()
  await page.getByRole('tab', { name: '작전', exact: true }).click()
  await btn(page, '쉬어 가기').click()
  await page.locator('nav.nav button', { hasText: '사람' }).click()
  expect(await pct()).toBeLessThanOrEqual(before)
})

test('돈을 다 못 준 달의 결산은 번 돈과 쓴 돈이 같다고 말하지 않는다', async ({ page }) => {
  await openRare(page, '빈 통장')
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('.talk')).toContainText('들어온 돈을 모두 썼습니다')
  await expect(page.locator('.talk')).toContainText('지급하지 못한 돈이')
  await expect(page.locator('.talk')).not.toContainText('번 돈과 쓴 돈이 같습니다')
})

test('제안이 여럿이면 한 장에서 고르고, 고를 때마다 일감이 더해진다', async ({ page }) => {
  await openRare(page, '제안 여럿')
  await page.getByRole('tab', { name: /^제안/ }).click()
  const load = async () => Number((await page.locator('#sheet .note').first().innerText()).match(/([\d.]+)개월치/)![1])
  const rows = page.locator('.deals > li')
  expect(await rows.count()).toBeGreaterThanOrEqual(4)
  const a = await load()
  await rows.nth(0).getByRole('button', { name: '서명', exact: true }).click()
  const b = await load()
  await rows.nth(1).getByRole('button', { name: '서명', exact: true }).click()
  expect(b).toBeGreaterThanOrEqual(a)
  expect(await load()).toBeGreaterThanOrEqual(b)
  await btn(page, '모두 거절').click()
  expect(await load()).toBe(a)
  await btn(page, '여력만큼 맡기').click()
  await expect(page.getByRole('tab', { name: /^제안/ }).locator('.ok')).toBeVisible()
  await noSideScroll(page)
})

test('사건의 선택지와 제안의 답이 넓은 화면에서 한눈에 보인다', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', '넓은 화면에서만')
  for (const name of ['사건', '제안 하나'] as const) {
    await openRare(page, name)
    await page.getByRole('tab', { name: name === '사건' ? /^(사건|소식)/ : /^제안/ }).first().click()
    await page.waitForTimeout(600)
    const box = (await page.locator('.game.play .panel .paper').boundingBox())!
    for (const r of await page.locator('#sheet [role=radio]').all()) { const b = (await r.boundingBox())!; expect(b.y + b.height, `${name}: ${await r.innerText()}`).toBeLessThanOrEqual(box.y + box.height + 1) }
  }
})

test('낮은 PC 창에서도 기회와 악재의 확률과 두 결말이 스크롤 없이 보인다', async ({ page }, info) => {
  test.skip(info.project.name !== 'pc', '넓은 화면에서만')
  for (const [width, height] of [[1366, 768], [1280, 720]]) {
    await page.setViewportSize({ width, height })
    for (const name of ['기회', '악재', '이름난 사람'] as const) {
      await openRare(page, name)
      // 같은 달에 맞대결이 있으면 그 서류가 먼저 펴진다
      await page.getByRole('tab', { name: name === '악재' ? /^악재/ : /^기회/ }).click()
      await page.waitForTimeout(500)
      const box = (await page.locator('.game.play .panel .paper').boundingBox())!, last = page.locator('#sheet .opt > :last-child').filter({ visible: true })
      expect(await last.count()).toBeGreaterThanOrEqual(2)
      for (const r of await last.all()) { const b = (await r.boundingBox())!; expect(b.y + b.height, `${width}×${height} ${name}: ${await r.innerText()}`).toBeLessThanOrEqual(box.y + box.height) }
    }
  }
})

test('깨질 수 있는 계약은 미리 알리고, 대신 서명한 계약은 결산에 적는다', async ({ page }) => {
  const s = await openRare(page, '깨질 계약'), w = monthBrief(s).warnings.find(x => x.id === 'break')!
  await page.getByRole('tab', { name: '결산' }).click()
  const red = page.locator('#sheet .note.red').filter({ hasText: String(w.p.client) }).first()
  await expect(red).toContainText(`${w.p.p}% 확률로 계약이 깨집니다`)
  await expect(red).toContainText('돌려줘야 합니다')
  const t = await openRare(page, '대신 서명'), n = t.log.filter(l => l.kind === 'signed' && l.month === t.turn && !l.ref?.startsWith('X')).length
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('#sheet')).toContainText(`방침대로 대신 서명한 계약 ${n}건`)
})

test('떠난 사람은 결산 첫 줄과 대사에 나온다', async ({ page }) => {
  const s = await openRare(page, '사람이 떠난 달'), who = String(s.log.find(l => l.kind === 'quit' && l.month === s.turn)!.p.who)
  await expect(page.locator('.talk')).toContainText(`${who}님`)
  await expect(page.locator('#sheet .log li').first()).toContainText('떠났습니다')
})

test('해가 바뀌면 파도가 예고되고, 답해야 넘어가며, 연말에 넘었는지 알려 준다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '연말')
  await answer(page)
  await btn(page, /^결재, 다음 달로/).click()
  await expect(page.getByRole('heading', { name: /올해의 파도/ })).toBeVisible()
  await expect(page.locator('.stars')).toHaveAttribute('aria-label', /별 6개 가운데 \d개/)
  const next = await page.locator('.wavecard h2').innerText()
  await btn(page, '3년차 시작').click()
  // 1월에는 파도 서류가 맨 먼저 펼쳐져 있고, 사무실에 물이 차오른다
  const tab = page.getByRole('tab', { name: /^파도/ })
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('#sheet .masthead')).toContainText(next)
  await expect(page.locator('#sheet .note.goal')).toContainText('올해의 목표')
  if (info.project.name === 'pc') await expect(page.locator('.goals li').first()).toContainText(`‘${next}’ 넘기`)
  await page.waitForTimeout(1800)
  await snap(page, `${info.project.name}-14-wave`, false)
  // 답하지 않으면 결재되지 않는다
  await expect(btn(page, '이번 달 사건에 답하기')).toBeVisible()
  await page.locator('#sheet article [role=radio]').nth(1).click()
  await expect(tab.locator('.ok')).toBeVisible()
  await approve(page)
  expect(await monthNow(page)).toBeGreaterThan(s.turn + 1)
  expect(w.errors).toEqual([])
})

test('압축 진행에서도 파도의 답은 내가 고른다', async ({ page }) => {
  await openRare(page, '파도')
  await btn(page, '차림표').click()
  await page.getByRole('dialog').getByRole('button', { name: /압축/ }).click()
  await page.keyboard.press('Escape')
  await expect(btn(page, '이번 달 사건에 답하기')).toBeVisible()
  const from = await monthNow(page)
  await page.getByRole('tab', { name: /^파도/ }).click()
  await page.locator('#sheet article [role=radio]').first().click()
  await btn(page, /^결재, 석 달 뒤로/).click()
  await expect.poll(() => monthNow(page), { timeout: 5000 }).toBeGreaterThan(from)
})

test('기회는 화면을 가르고 들어오고, 적힌 확률은 엔진이 굴리는 값이며, 결과를 기다리게 된다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '기회')
  const cut = page.locator('.cutin')
  // 기회와 악재는 폭풍을 타고 온다
  await expect(cut).toContainText('폭풍!')
  await expect(cut).toContainText('기회 1')
  await page.waitForTimeout(700)
  await snap(page, `${info.project.name}-15-cutin`, false)
  // 띠는 화면을 막지 않고, 어디든 누르면 바로 사라진다
  const tab = page.getByRole('tab', { name: /^기회/ })
  await tab.click()
  await expect(cut).toHaveCount(0, { timeout: 700 })
  await expect(tab).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.view .hang')).toHaveText('마감 임박')
  const e = monthBrief(s).events.find(x => x.def.flash === 'chance')!, m = teamMetrics(s), shown = (await page.locator('#sheet .stake .odds').allInnerTexts()).map(x => Number(x.match(/(\d+)%/)![1]))
  expect(shown).toEqual(e.def.choices.filter(c => c.bet).map(c => Math.round(betOdds(c.bet!, s, m) * 100)))
  await snap(page, `${info.project.name}-16-chance`, false)
  await expect(btn(page, '이번 달 사건에 답하기')).toBeVisible()
  await page.locator('#sheet article [role=radio]').first().click()
  await expect(tab.locator('.ok')).toBeVisible()
  await approve(page)
  const save = await page.evaluate(() => JSON.parse(localStorage.getItem('runway.save.' + localStorage.getItem('runway.current'))!))
  expect(save.run.plans.at(-1).events[e.id]).toBe(e.def.choices[0].id)
  await page.waitForTimeout(500)
  await page.getByRole('tab', { name: '결산' }).click()
  if (monthBrief(s).month + e.def.choices[0].bet!.due <= 60) await expect(page.locator('.yearstrip .wait').filter({ visible: true }).first()).toContainText(e.def.name)
  expect(w.errors).toEqual([])
})

test('악재는 경고 띠와 함께 터지고, 답을 고르기 전에는 넘어가지 않는다', async ({ page }, info) => {
  await openRare(page, '악재')
  await expect(page.locator('.cutin').first()).toContainText(/폭풍!|맞대결!/)
  await page.waitForTimeout(2600)
  await expect(page.locator('.cutin')).toHaveCount(0)
  await page.locator('#tab-ev-B05').click()
  await expect(page.locator('.view.m-blow .hang')).toHaveText('긴급')
  await expect(page.locator('#sheet .flag.blow')).toContainText('갑자기 터진 악재')
  await snap(page, `${info.project.name}-17-blow`, false)
  const from = await monthNow(page)
  await btn(page, '이번 달 사건에 답하기').click()
  await page.waitForTimeout(300)
  expect(await monthNow(page)).toBe(from)
  await expect(page.locator('#sheet').getByRole('radio').or(page.locator('#duel .btn')).first()).toBeFocused()
  await approve(page)
})

test('인사 시즌에는 한 사람씩 정하고, 팀장은 한 명만 세우며, 떠날 확률이 바로 바뀐다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '인사 시즌'), hr = monthBrief(s).hr!
  await expect(page.locator('.cutin')).toContainText('인사 시즌')
  await page.waitForTimeout(2300)
  await snap(page, `${info.project.name}-18-season`, false)
  const card = page.locator('.hrlist > li')
  expect(await card.count()).toBe(hr.items.length)
  // 스카우트 제의를 받은 사람이 맨 위에 온다
  const hot = hr.items.find(i => i.scout)!, first = card.first(), risk = async () => Number((await first.locator('.risk').innerText()).match(/(\d+)%/)![1])
  await expect(first).toContainText('다른 회사가')
  await first.getByRole('button', { name: '그대로', exact: true }).click()
  const keep = await risk()
  await first.getByRole('button', { name: '성과급', exact: true }).click()
  expect(await risk()).toBeLessThan(keep)
  const top = hr.items.filter(i => i.scout).map(i => Math.round(i.picks.keep.leave * 100))
  expect(top).toContain(keep)
  void hot
  // 팀장은 한 명: 하나를 세우면 다른 사람의 승진은 눌리지 않는다
  const up = card.locator('button', { hasText: /^승진$/ }), can: number[] = []
  for (let i = 0; i < (await up.count()); i++) if (await up.nth(i).isEnabled()) can.push(i)
  if (can.length > 1) { await up.nth(can[0]).click(); await expect(up.nth(can[1])).toBeDisabled() }
  await expect(btn(page, '이번 달 사건에 답하기')).toBeVisible()
  await btn(page, '추천대로 채우기').click()
  await expect(page.getByRole('tab', { name: /^인사/ }).locator('.ok')).toBeVisible()
  // 시즌에 들어온 이력서로 바로 넘어갈 수 있다
  await btn(page, '보기').click()
  await expect(page.locator('nav.nav [aria-current=page]')).toContainText('사람')
  await expect(page.getByRole('tab', { name: '채용' })).toHaveAttribute('aria-selected', 'true')
  await page.locator('nav.nav button', { hasText: '결정' }).click()
  await approve(page)
  await expect(page.locator('#sheet .log')).toContainText(/스카우트 제의를 거절하고 남았습니다|회사로 옮겼습니다/)
  await noSideScroll(page)
  expect(w.errors).toEqual([])
})

test('모임에서 만난 사람: 단서 셋을 보고 세어 보게 하고, 다음 달에 진짜인지 드러난다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '명함'), e = monthBrief(s).events.find(x => x.def.card)!
  await expect(page.locator('.cutin')).toContainText('명함 한 장')
  await page.waitForTimeout(2300)
  await expect(page.locator('.view.m-net .hang')).toHaveText('진짜일까')
  // 단서는 셋이고, 수상한 것이 몇 가지인지는 알려 주지 않는다. 표는 엔진이 쓰는 확률 그대로다.
  expect(await page.locator('.clues li').allInnerTexts()).toEqual(e.clues!)
  expect((await page.locator('.odds4 b').allInnerTexts()).map(x => parseInt(x))).toEqual(COEF.net.odds.map(v => Math.round(v * 100)))
  await expect(page.locator('#sheet .stake .odds')).toHaveCount(0)
  await expect(page.locator('#sheet .flag')).toContainText('진짜인지 다음 달에 드러남')
  await snap(page, `${info.project.name}-19-card`, false)
  await expect(btn(page, '이번 달 사건에 답하기')).toBeVisible()
  await page.locator('#sheet article.special [role=radio]').first().click()
  await approve(page)
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('.yearstrip .wait').filter({ visible: true }).first()).toContainText('진짜인지 이번 달에 드러남')
  await approve(page)
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('#sheet .log')).toContainText(/진짜였습니다|사기였습니다/)
  expect(w.errors).toEqual([])
})

test('사기를 당한 달: 띠와 장면으로 알리고, 이어서 무엇을 할지 묻는다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '사기당한 달'), l = s.log.find(x => x.kind === 'scammed' && x.month === s.turn)!
  await page.waitForTimeout(500)
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('#sheet .log')).toContainText(`‘${l.p.name}’, 사기였습니다`)
  await page.getByRole('tab', { name: /^사건/ }).first().click()
  await expect(page.locator('#sheet')).toContainText('신고하고 끝까지 따진다')
  await expect(page.locator('#sheet .stake .odds').first()).toContainText(/성공 \d+%/)
  await snap(page, `${info.project.name}-20-scam`, false)
  await approve(page)
  expect(w.errors).toEqual([])
})

test('7월에는 인사이동: 희망서를 보고 자리를 정하면 충족률이 미리 바뀌고, 옮긴 자리가 배분과 이력에 남는다', async ({ page }, info) => {
  const w = watch(page), s = await openRare(page, '인사이동'), v = monthBrief(s).move!, i = v.items.find(x => x.wish)!
  await expect(page.locator('.cutin').first()).toBeVisible()
  await expect(page.locator('.cutin').filter({ hasText: '인사이동!' })).toBeVisible({ timeout: 6000 })
  await page.waitForTimeout(2000)
  await page.getByRole('tab', { name: /^이동/ }).click()
  await snap(page, `${info.project.name}-21-move`, false)
  const card = page.locator('.hrlist > li')
  expect(await card.count()).toBe(v.items.length)
  await expect(btn(page, '이번 달 사건에 답하기')).toBeVisible()
  // 사람마다 추천과 그 까닭이 적혀 있다
  for (const c of await card.all()) await expect(c.locator('.because')).toContainText(/^추천은 .+입니다\. (옮기면 (오르는|내리는) 것은 .+ \d+% → \d+%.*입니다|옮겨도 팀 전체로는 나아지지 않습니다)\./)
  const mine = card.filter({ hasText: i.alias })
  await mine.locator('.seg button').first().click()
  await expect(mine).toContainText('더 힘을 냅니다')
  await expect(page.locator('#move .note')).toContainText('이대로 옮기면')
  for (const c of await card.all()) if (!(await c.locator('.seg button[aria-pressed=true]').count())) await c.getByRole('button', { name: '그대로', exact: true }).click()
  await expect(page.getByRole('tab', { name: /^이동/ }).locator('.ok')).toBeVisible()
  await approve(page)
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('#sheet .log')).toContainText(`${i.alias}님이 ${ROLE_NAMES[i.wish!]} 자리로 옮겼습니다`)
  await page.locator('nav.nav button', { hasText: '사람' }).click()
  await btn(page, `${i.alias}님 자세히`).click()
  await expect(page.locator('.added')).toContainText('자리로 옮김')
  await noSideScroll(page)
  expect(w.errors).toEqual([])
})

test('압축 진행에서는 인사이동만 추천대로 채워 두고, 바꾸고 싶으면 바꿀 수 있다', async ({ page }) => {
  await openRare(page, '인사이동')
  await btn(page, '차림표').click()
  await page.getByRole('dialog').getByRole('button', { name: /압축/ }).click()
  await page.keyboard.press('Escape')
  const tab = page.getByRole('tab', { name: /^이동/ })
  await expect(tab.locator('.ok')).toBeVisible()
  await tab.click()
  await expect(page.locator('#move')).toContainText('추천대로 골라 두었습니다')
  await page.locator('.hrlist > li').first().getByRole('button', { name: '그대로', exact: true }).click()
  await expect(tab.locator('.ok')).toBeVisible()
})

test('걸어 둔 기회의 결과는 띠와 대사와 결산 첫 줄에서 알려 준다', async ({ page }) => {
  const s = await openRare(page, '기회 결과'), l = s.log.find(x => x.kind === 'betWon' && x.month === s.turn)!
  await page.waitForTimeout(500)
  await page.getByRole('tab', { name: '결산' }).click()
  await expect(page.locator('.talk')).toContainText(`‘${l.p.name}’, 통했습니다!`)
  await expect(page.locator('#sheet .log')).toContainText(String(l.p.name))
})

test('움직임을 끄면 띠 없이 서류만 펼쳐진다', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await openRare(page, '기회')
  await page.waitForTimeout(900)
  await expect(page.locator('.cutin')).toHaveCount(0)
  await expect(page.locator('#sheet .special')).toBeVisible()
  await expect(page.locator('.payday')).toHaveCount(0)
})
