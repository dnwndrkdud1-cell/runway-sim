/** 기회와 악재, 모임, 인사이동, 인사 시즌의 답이 얼마나 다른 결과를 내는지 잰다. 같은 달에 답만 바꾸고 그 뒤 열두 달을 같은 봇으로 둔다.
 *  사용: npx tsx scripts/events.ts [시드 수=200]   docs/qa/events.json에 남긴다 */
import { writeFileSync } from 'node:fs'
import { SCENARIO_VERSION, COEF, CONTACTS, ENGINE_VERSION, FLASH, HR_PICKS, eventOf, leaveOf, metPeople, monthBrief, seedFromNumber, startGame, suggestMoves, tick, type GameConfig, type GameState, type HrPick, type MovePick } from '../src/engine'
import { policyMonth, policySetup, sectorForSeed, type PolicyId } from '../src/engine/policies'

const N = Number(process.argv[2] ?? 200), H = 12, BOTS: PolicyId[] = ['balanced', 'expert'], t0 = Date.now()
interface Cell { n: number; diff: number; dead: number; bets: number; shown: number; hits: number; hitDiff: number; missDiff: number }
const cells: Record<string, Cell> = {}, hr = Object.fromEntries(HR_PICKS.map(k => [k, { n: 0, shown: 0, left: 0 }])) as Record<HrPick, { n: number; shown: number; left: number }>
const per = { games: 0, months: 0, chances: 0, taken: 0, won: 0, blows: 0, calls: 0, scouted: 0, stayed: 0, quit: 0, invites: 0, met: 0, real: 0, scams: 0, scamLost: 0, scamDodged: 0, moveAsked: 0, moved: 0, moveWished: 0, walkins: 0 }
/** 수상한 단서 수마다 답 셋의 결과, 사람마다 믿었을 때의 결과 */
const byDoubt: Record<string, { n: number; real: number; diff: number; fee: number }> = {}, byPerson: Record<string, { n: number; real: number; win: number; lose: number; fee: number }> = {}
const moveWays: Record<string, { n: number; diff: number; morale: number; quit: number }> = {}
for (const id of BOTS) for (let i = 0; i < N; i++) {
  const config: GameConfig = { scenarioVersion: SCENARIO_VERSION, seed: seedFromNumber(i + 50000), difficulty: 'normal', capital: 10000 }
  let s = startGame(config, policySetup(id, config, sectorForSeed(i))).state
  const kind = s.sector === 'consumer' ? '구독' : '계약', on = (b: GameState) => { for (let k = 0; k < H && b.phase !== 'ended'; k++) b = tick(b, policyMonth(id, b)); return b }
  while (s.phase !== 'ended') {
    const b = monthBrief(s), t = b.month, flashes = b.events.filter(x => x.def.flash && !x.def.card && !x.noop), who = b.events.find(x => x.def.card), plan = policyMonth(id, s)
    const net = (z: GameState) => z.months.slice(t - 1).reduce((q, m) => q + m.opNet, 0)
    for (const e of flashes) { // 폭풍 달에는 악재와 기회가 함께 온다
      if (e.def.flash === 'chance') per.chances++; else if (e.def.flash === 'net') per.invites++; else per.blows++
      const out = e.def.choices.map(c => ({ c, z: on(tick(s, { ...plan, events: { ...plan.events, [e.id]: c.id } })) }))
      const base = net((out.find(o => o.c.id === 'pass') ?? out[out.length - 1]).z)
      for (const { c, z } of out) {
        const x = (cells[`${e.id}|${c.id}|${kind}`] ??= { n: 0, diff: 0, dead: 0, bets: 0, shown: 0, hits: 0, hitDiff: 0, missDiff: 0 }), d = net(z) - base, w = c.bet && z.bets.find(q => q.month === t && q.id === e.id)
        x.n++; x.diff += d; if (z.outcome?.ending === 'insolvent') x.dead++
        if (w && w.hit !== undefined) { x.bets++; x.shown += w.p; if (w.hit) { x.hits++; x.hitDiff += d } else x.missDiff += d }
      }
    }
    if (who) {
      const z = Object.fromEntries((['trust', 'check', 'pass'] as const).map(c => [c, on(tick(s, { ...plan, events: { ...plan.events, [who.id]: c } }))])), base = net(z.pass), hit = z.trust.bets.find(q => q.id === who.id)?.hit
      if (hit !== undefined) {
        const fee = z.trust.ledger.filter(r => r.id.startsWith(`ev:${who.id}:${t}:`)).reduce((a, r) => a + r.out, 0)
        for (const c of ['trust', 'check'] as const) { const x = (byDoubt[`${who.doubt}|${c}|${kind}`] ??= { n: 0, real: 0, diff: 0, fee: 0 }); x.n++; if (hit) x.real++; x.diff += net(z[c]) - base; x.fee += fee }
        const p = (byPerson[`${who.id}|${kind}`] ??= { n: 0, real: 0, win: 0, lose: 0, fee: 0 }), d = net(z.trust) - base
        p.n++; p.fee += fee; if (hit) { p.real++; p.win += d } else p.lose += d
      }
    }
    if (b.move) {
      const v = b.move, ways: Record<string, Record<string, MovePick>> = { 추천대로: suggestMoves(s, v), '모두 희망대로': Object.fromEntries(v.items.map(i => [i.id, i.wish ? 'wish' : 'stay'])), '모두 그대로': Object.fromEntries(v.items.map(i => [i.id, 'stay'])) }
      const z = Object.fromEntries(Object.entries(ways).map(([k, move]) => [k, on(tick(s, { ...plan, move }))])), base = net(z['모두 그대로'])
      for (const k in ways) { const x = (moveWays[k] ??= { n: 0, diff: 0, morale: 0, quit: 0 }), l = z[k].staff; x.n++; x.diff += net(z[k]) - base; x.morale += l.length ? l.reduce((a, p) => a + p.morale, 0) / l.length : 0; x.quit += z[k].log.filter(q => q.month >= t && (q.kind === 'quit' || q.kind === 'scouted')).length }
    }
    if (b.hr) for (const it of b.hr.items) if (it.scout) { per.calls++; for (const k of HR_PICKS) if (it.picks[k].ok) { const rest = k === 'promote' ? Object.fromEntries(Object.entries(plan.hr ?? {}).filter(([, v]) => v !== 'promote')) : plan.hr, a = tick(s, { ...plan, hr: { ...rest, [it.id]: k } }); hr[k].n++; hr[k].shown += leaveOf(it, k, plan.raise ?? 3); if (a.log.some(l => l.kind === 'scouted' && l.month === t && l.p.id === it.id)) hr[k].left++ } }
    s = tick(s, plan)
  }
  per.games++; per.months += s.turn
  const chance = s.bets.filter(b => b.taken && b.hit !== undefined && eventOf(b.id).flash === 'chance'), m = metPeople(s)
  per.taken += chance.length; per.won += chance.filter(b => b.hit).length
  per.met += m.met; per.real += m.real; per.scams += m.scams; per.scamLost += m.lost; per.scamDodged += m.dodged
  const c = (k: string) => s.log.filter(l => l.kind === k).length
  per.scouted += c('scouted'); per.stayed += c('scoutStay'); per.quit += c('quit'); per.walkins += c('walkin')
  per.moved += c('moved'); per.moveWished += s.log.filter(l => l.kind === 'moved' && Number(l.p.want)).length; per.moveAsked += s.log.filter(l => l.kind === 'moveDenied').reduce((a, l) => a + Number(l.p.n), 0)
}
const r = Math.round, rows = FLASH.flatMap(f => f.choices.flatMap(c => ['계약', '구독'].map(kind => {
  const x = cells[`${f.id}|${c.id}|${kind}`]
  return x && { id: f.id, kind: f.flash, name: f.name, choice: c.label, model: kind, n: x.n, diff: r(x.diff / x.n), dead: r((100 * x.dead) / x.n), ...(c.bet && x.bets ? { shown: r((100 * x.shown) / x.bets), real: r((100 * x.hits) / x.bets), win: x.hits ? r(x.hitDiff / x.hits) : null, lose: x.bets > x.hits ? r(x.missDiff / (x.bets - x.hits)) : null } : {}) }
}).filter(Boolean)))
const net = {
  byDoubt: [0, 1, 2, 3].flatMap(d => (['trust', 'check'] as const).flatMap(c => ['계약', '구독'].map(kind => { const x = byDoubt[`${d}|${c}|${kind}`]; return x && { doubt: d, choice: c, model: kind, n: x.n, shown: r(100 * COEF.net.odds[d]), real: r((100 * x.real) / x.n), diff: r(x.diff / x.n), fee: r(x.fee / x.n) } }).filter(Boolean))),
  byPerson: CONTACTS.flatMap(p => ['계약', '구독'].map(kind => { const x = byPerson[`${p.id}|${kind}`]; return x && { id: p.id, name: p.name, model: kind, n: x.n, fee: r(x.fee / x.n), win: x.real ? r(x.win / x.real) : null, lose: x.n > x.real ? r(x.lose / (x.n - x.real)) : null } }).filter(Boolean)),
}
const move = Object.fromEntries(Object.entries(moveWays).map(([k, x]) => [k, { n: x.n, diff: r(x.diff / x.n), morale: r(x.morale / x.n), quit: Math.round((100 * x.quit) / x.n) / 100 }]))
const out = { note: '정책 봇의 결과다. diff는 그 달부터 열두 달 동안 회사가 남긴 돈의 차이(만원)이고, 기회는 보낸 경우를, 악재는 마지막 답을 0으로 둔다.', engine: ENGINE_VERSION, seeds: N, bots: BOTS, seconds: r((Date.now() - t0) / 1000), perGame: Object.fromEntries(Object.entries(per).filter(([k]) => k !== 'games').map(([k, v]) => [k, Math.round((100 * v) / per.games) / 100])), rows, net, move, hr: Object.fromEntries(Object.entries(hr).map(([k, v]) => [k, { n: v.n, shown: r((100 * v.shown) / v.n), real: r((100 * v.left) / v.n) }])) }
writeFileSync(process.argv[3] ?? 'docs/qa/events.json', JSON.stringify(out, null, 1) + '\n')
console.log(out.perGame, out.hr, out.move, `${out.seconds}초`)
