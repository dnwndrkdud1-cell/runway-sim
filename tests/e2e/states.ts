import type { Page } from '@playwright/test'
import { SCENARIO_VERSION, monthBrief, previewMonth, seedFromNumber, startGame, tick, type DifficultyId, type GameConfig, type GameState, type MonthPlan, type Run } from '../../src/engine'
import { autoPlan } from '../../src/engine/auto'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../../src/engine/policies'
import { encodeSave, makeSave } from '../../src/state/save'
import { btn, skipGuide } from './helpers'

export type Rare = '위기' | '제안 여럿' | '제안 하나' | '사건' | '투자 제안' | '출시 결정' | '사람이 떠난 달' | '파도' | '연말' | '기회' | '악재' | '인사 시즌' | '이름난 사람' | '기회 결과' | '깨질 계약' | '대신 서명' | '모임' | '명함' | '사기당한 달' | '사기를 피한 달' | '인사이동' | '옮긴 달' | '폭풍 전야' | '폭풍' | '맞대결' | '불 끄기 맞대결' | '동아줄' | '마지막 승부' | '돌아온 달' | '첫 비법' | '비법 넷' | '기세' | '열두 달' | '떠날 위기' | '빈 통장' | '1.6의 판' | '1.2의 판'
const WANT: Record<Rare, { bot: PolicyId; capital: number; ok: (s: GameState) => boolean; /** 답하지 않고 방침에 맡긴 판 */ hands?: boolean; difficulty?: DifficultyId; months?: 12; /** 예전 규칙 */ rules?: string }> = {
  위기: { bot: 'random', capital: 10000, ok: s => s.phase === 'crisis' && (s.turn + 1) % 12 !== 0 && s.crisisSince === s.turn && !monthBrief(s).stand && !monthBrief(s).events.some(e => e.def.rope) && s.turn >= 4 && s.schedule.some(x => x.kind === 'balance' && x.month > s.turn + 1) },
  '제안 여럿': { bot: 'growth', capital: 30000, ok: s => s.turn > 12 && monthBrief(s).offers.length >= 4 && !monthBrief(s).crisis },
  '제안 하나': { bot: 'balanced', capital: 10000, ok: s => s.turn >= 2 && monthBrief(s).offers.length === 1 && !monthBrief(s).crisis },
  사건: { bot: 'balanced', capital: 10000, ok: s => s.turn >= 2 && monthBrief(s).events.some(e => !e.noop && !e.def.wave && !e.def.flash && e.def.choices.length === 3) && !monthBrief(s).crisis },
  '투자 제안': { bot: 'vc', capital: 10000, ok: s => !!s.funding.term },
  '출시 결정': { bot: 'random', capital: 30000, ok: s => !!monthBrief(s).release && !monthBrief(s).crisis },
  '사람이 떠난 달': { bot: 'random', capital: 30000, ok: s => s.log.some(l => l.kind === 'quit' && l.month === s.turn) && !s.log.some(l => l.kind === 'stand' && l.month === s.turn) && s.phase === 'running' },
  파도: { bot: 'expert', capital: 10000, ok: s => s.turn >= 24 && s.staff.length > 1 && s.phase === 'running' && monthBrief(s).events.some(e => e.def.wave) },
  기회: { bot: 'expert', capital: 10000, ok: s => s.turn >= 5 && s.phase === 'running' && s.staff.length > 1 && monthBrief(s).events.some(e => e.id === 'C01') },
  악재: { bot: 'expert', capital: 10000, ok: s => s.turn >= 5 && s.phase === 'running' && s.staff.length > 1 && monthBrief(s).events.some(e => e.id === 'B05') },
  '인사 시즌': { bot: 'expert', capital: 10000, ok: s => s.turn >= 22 && s.phase === 'running' && s.staff.length >= 3 && !!monthBrief(s).hr?.items.some(i => i.scout) && !monthBrief(s).draft && !monthBrief(s).events.some(e => e.def.flash || e.def.twist || e.def.rope) },
  '이름난 사람': { bot: 'expert', capital: 30000, ok: s => s.turn >= 5 && s.phase === 'running' && monthBrief(s).events.some(e => e.id === 'C04' && !e.noop) },
  '기회 결과': { bot: 'expert', capital: 10000, ok: s => s.turn >= 5 && s.phase === 'running' && s.log.some(l => l.kind === 'betWon' && l.month === s.turn) },
  '깨질 계약': { bot: 'balanced', capital: 10000, ok: s => s.phase === 'running' && monthBrief(s).warnings.some(w => w.id === 'break' && Number(w.p.refund) > 0) },
  '대신 서명': { bot: 'balanced', capital: 30000, hands: true, ok: s => s.phase === 'running' && s.log.some(l => l.kind === 'signed' && l.month === s.turn && !l.ref?.startsWith('X') && !l.p.title) },
  모임: { bot: 'expert', capital: 10000, ok: s => s.turn >= 3 && s.phase === 'running' && s.staff.length > 1 && monthBrief(s).events.some(e => e.def.flash === 'net' && !e.def.card) },
  명함: { bot: 'expert', capital: 10000, ok: s => s.turn >= 4 && s.phase === 'running' && s.staff.length > 1 && monthBrief(s).events.some(e => !!e.def.card && e.doubt === 2) },
  '사기당한 달': { bot: 'random', capital: 30000, ok: s => s.turn < 57 && s.phase === 'running' && s.staff.length > 1 && s.log.some(l => l.kind === 'scammed' && l.month === s.turn) },
  '사기를 피한 달': { bot: 'expert', capital: 10000, ok: s => s.phase === 'running' && s.staff.length > 1 && s.log.some(l => l.kind === 'scamSeen' && l.month === s.turn) },
  인사이동: { bot: 'expert', capital: 10000, ok: s => s.turn >= 6 && s.phase === 'running' && (monthBrief(s).move?.items.length ?? 0) >= 2 && !!monthBrief(s).move!.items.some(i => i.wish) && !!monthBrief(s).move!.gap },
  '옮긴 달': { bot: 'expert', capital: 10000, ok: s => s.phase === 'running' && s.log.some(l => l.kind === 'moved' && l.month === s.turn) },
  '폭풍 전야': { bot: 'expert', capital: 10000, ok: s => s.turn > 12 && s.phase === 'running' && s.staff.length > 1 && !!monthBrief(s).eve },
  폭풍: { bot: 'expert', capital: 10000, difficulty: 'hard', ok: s => { const b = monthBrief(s); return s.turn > 12 && s.phase === 'running' && s.staff.length > 1 && !b.duel && b.events.filter(e => e.def.flash === 'blow').length === 2 && b.events.some(e => e.def.flash === 'chance') } },
  맞대결: { bot: 'expert', capital: 10000, ok: s => s.turn > 12 && s.phase === 'running' && s.staff.length > 1 && monthBrief(s).duel?.def.game === 'find' },
  '불 끄기 맞대결': { bot: 'expert', capital: 10000, ok: s => s.turn > 12 && s.phase === 'running' && s.staff.length > 1 && monthBrief(s).duel?.def.game === 'fire' },
  동아줄: { bot: 'balanced', capital: 10000, ok: s => s.turn > 3 && s.staff.length > 0 && monthBrief(s).events.some(e => e.def.rope) },
  '마지막 승부': { bot: 'balanced', capital: 10000, ok: s => s.staff.length > 0 && !!monthBrief(s).stand },
  '돌아온 달': { bot: 'balanced', capital: 10000, ok: s => s.phase === 'running' && s.log.some(l => l.kind === 'standWon' && l.month === s.turn) },
  '첫 비법': { bot: 'expert', capital: 10000, ok: s => s.turn === 1 && !!monthBrief(s).draft },
  '비법 넷': { bot: 'expert', capital: 10000, ok: s => s.turn > 12 && s.phase === 'running' && monthBrief(s).draft?.length === 4 && s.relics.length >= 3 },
  기세: { bot: 'expert', capital: 10000, ok: s => s.phase === 'running' && s.staff.length > 1 && monthBrief(s).ult && monthBrief(s).events.some(e => e.def.flash === 'blow') },
  '열두 달': { bot: 'expert', capital: 10000, months: 12, ok: s => s.turn === 6 && s.phase === 'running' && s.staff.length > 1 },
  연말: { bot: 'expert', capital: 10000, ok: s => s.turn === 23 && s.staff.length > 1 && s.phase === 'running' && s.cash > 5000 },
  '떠날 위기': { bot: 'random', capital: 10000, ok: s => { const b = monthBrief(s); if (s.phase !== 'crisis' || b.stand || (s.turn + 1) % 12 === 0 || b.events.some(e => !e.noop)) return false; const p = previewMonth(s, {}); return !!p.worst?.quit?.cost && p.worst.fate !== p.fate } },
  '빈 통장': { bot: 'random', capital: 10000, ok: s => s.phase === 'crisis' && s.turn > 1 && s.months[s.turn - 1].opNet === 0 && !monthBrief(s).stand && !s.log.some(l => l.month === s.turn && ['loanOk', 'rope', 'quit', 'scouted', 'betWon', 'betLost', 'netWon', 'scammed', 'scamSeen'].includes(l.kind)) },
  '1.6의 판': { bot: 'expert', capital: 10000, rules: 'season1-v1.3', ok: s => s.turn === 15 && s.phase === 'running' },
  '1.2의 판': { bot: 'expert', capital: 10000, rules: 'season1-v1.2', ok: s => s.turn === 15 && s.phase === 'running' },
}
const cache = new Map<Rare, { run: Run; state: GameState }>()
/** 좀처럼 오지 않는 달을 봇 판에서 찾아낸다. 엔진과 저장 형식은 실제 게임 것 그대로다. */
export function rare(name: Rare): { run: Run; state: GameState } {
  const hit = cache.get(name)
  if (hit) return hit
  const w = WANT[name]
  for (let i = 0; i < 900; i++) {
    const config: GameConfig = { scenarioVersion: w.rules ?? SCENARIO_VERSION, seed: seedFromNumber(i + 3000), difficulty: w.difficulty ?? 'normal', capital: w.capital, ...(w.months ? { months: w.months } : {}) }, sector = sectorForSeed(i)
    const setup = { ...policySetup(w.bot, config, sector), companyName: '새벽비행 스튜디오' }, plans: MonthPlan[] = []
    let state = startGame(config, setup).state
    while (state.phase !== 'ended') {
      if (state.turn && w.ok(state)) { const r = { run: { config, setup, plans }, state }; cache.set(name, r); return r }
      const p: MonthPlan = w.hands ? { ...autoPlan(state), offers: {}, ...(state.turn ? {} : { autoSign: 'capacity' }) } : policyMonth(w.bot, state)
      plans.push(p)
      state = tick(state, p)
    }
  }
  throw new Error(`${name}인 달을 찾지 못함`)
}
/** 저장해 둔 판처럼 넣고 이어하기로 연다 */
export async function openRare(page: Page, name: Rare): Promise<GameState> {
  const { run, state } = rare(name), id = 'gqa' + Object.keys(WANT).indexOf(name)
  await page.goto('/')
  await page.evaluate(([id, text, info]) => {
    localStorage.setItem('runway.save.' + id, text)
    const l = JSON.parse(localStorage.getItem('runway.index') ?? '[]').filter((x: { id: string }) => x.id !== id)
    localStorage.setItem('runway.index', JSON.stringify([JSON.parse(info), ...l]))
    localStorage.setItem('runway.current', id)
  }, [id, encodeSave(makeSave(run, state, id, '2026-12-25T00:00:00.000Z')), JSON.stringify({ id, name: '새벽비행 스튜디오', turn: state.turn, seed: run.config.seed, sector: run.setup.sector, capital: run.config.capital, difficulty: run.config.difficulty, savedAt: '2026-12-25T00:00:00.000Z' })] as const)
  await page.reload()
  await btn(page, /^이어하기/).click()
  await page.locator('nav.nav').waitFor()
  await skipGuide(page)
  return state
}
