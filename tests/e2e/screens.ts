import type { Page } from '@playwright/test'
import { answer, approve, btn, leaf, pick, skipGuide, startCompany, toDesk, toEnd } from './helpers'
import { openRare } from './states'

/** 모든 화면과 색인표를 차례로 열며 화면마다 검사 함수를 부른다 */
export async function tour(page: Page, visit: (name: string) => Promise<void>, o: { end?: boolean } = {}) {
  await page.goto('/')
  await page.waitForTimeout(300)
  await visit('시작')
  const leaves = async (where: string, names: string[]) => { for (const n of names) { await leaf(page, n); await visit(`${where}: ${n}`) } }
  for (const [n, l] of [['1분 규칙', ['순서', '폭풍', '네 가지 돈', '저장']], ['도감', ['비법', '폭풍', '직무', '조합', '병목', '결말']], ['계산법과 출처', ['공정', '자료', '제작']], ['지난 기록', ['파일', '설정']]] as const) { await btn(page, n).click(); await visit(n); await leaves(n, [...l]); await btn(page, '뒤로').click() }
  await btn(page, /^오늘의 한 판/).click(); await visit('오늘의 한 판'); await page.keyboard.press('Escape')
  await btn(page, '대표가 되기').click(); await visit('판 정하기')
  await btn(page, '대표 정하기').click(); await visit('대표')
  await btn(page, /직접 나누기$/).click(); await visit('대표 역량 직접'); await btn(page, '준비된 유형에서 고르기').click()
  await btn(page, '사업 고르기').click(); await visit('사업')
  await toDesk(page, 'R4-TINY-3000-N0'); await visit('이력서'); await leaves('면접장', ['역량', '면접', '궁합'])
  await btn(page, '비교').click(); await visit('근거 비교')
  await btn(page, '한 장씩').click()
  await pick(page, ['개발', '납품·검수'])
  await btn(page, /^팀 짜기/).click(); await visit('팀')
  await leaf(page, '역할'); await page.locator('.mx tbody button').nth(1).click(); await visit('팀: 역할'); await leaves('팀', ['조합', '처우'])
  await btn(page, '예산 짜기').click(); await visit('예산'); await leaves('예산', ['회사 방침'])
  await btn(page, '회사 시작하기').click()
  await page.waitForTimeout(500); await visit('처음 안내'); await skipGuide(page); await visit('첫 달'); await leaves('결정', ['작전', '운영'])
  await btn(page, '차림표').click(); await visit('차림표'); await page.keyboard.press('Escape')
  for (let i = 0; i < 3; i++) await approve(page)
  await answer(page); await visit('월 결정')
  for (const [t, l] of [['사람', ['역할', '채용', '조합']], ['시장', ['제품', '일감', '지난 일']], ['장부', ['받을 돈', '통장', '회사 값']]] as const) { await page.locator('nav.nav button', { hasText: t }).click(); await visit(t); await leaves(t, [...l]) }
  await page.locator('nav.nav button', { hasText: '결정' }).click()
  if (o.end === false) return
  await toEnd(page, '결재, 다음 달로')
  await page.getByText(/결과를 가른 결정|회사를 지킨 결정|하나로 꼽을/).waitFor({ timeout: 90_000 }); await page.waitForTimeout(1200); await visit('결말')
  await btn(page, '부검 보고서 보기').click(); await visit('부검'); await leaves('부검', ['갈림길', '운', '점수'])
  await btn(page, '시간 되감기').click(); await page.waitForTimeout(300); await visit('되감기'); await leaves('되감기', ['다른 결정', '이어 하기'])
  await btn(page, '결과 공유').click(); await page.locator('main img').waitFor(); await visit('공유')
  // 좀처럼 오지 않는 달
  for (const [name, tab] of [['위기', /^위기/], ['사건', /^(사건|소식)/], ['제안 하나', /^제안/], ['제안 여럿', /^제안/], ['투자 제안', /^투자/], ['출시 결정', /^출시/]] as const) { await openRare(page, name); await page.getByRole('tab', { name: tab }).first().click(); await page.waitForTimeout(400); await visit(name) }
  for (const name of ['사람이 떠난 달', '깨질 계약', '대신 서명'] as const) { await openRare(page, name); await page.waitForTimeout(400); await page.getByRole('tab', { name: '결산' }).click(); await visit(name) }
  for (const name of ['폭풍 전야', '폭풍', '맞대결', '동아줄', '마지막 승부', '돌아온 달', '첫 비법', '비법 넷', '기세', '열두 달'] as const) { await openRare(page, name); await page.waitForTimeout(2600); await visit(name) }
  await openRare(page, '파도'); await page.waitForTimeout(400); await visit('파도')
  for (const name of ['기회', '악재', '모임', '명함', '사기당한 달', '사기를 피한 달', '인사이동', '옮긴 달', '인사 시즌', '이름난 사람', '기회 결과'] as const) { await openRare(page, name); await page.waitForTimeout(2600); await visit(name) }
  await openRare(page, '연말'); await answer(page); await btn(page, /^결재, 다음 달로/).click(); await btn(page, /년차 시작/).waitFor(); await page.waitForTimeout(1200); await visit('연말 회고')
}
export { startCompany }
