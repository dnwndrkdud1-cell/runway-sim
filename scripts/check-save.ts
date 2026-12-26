/** 내보낸 저장 파일을 처음부터 다시 계산해 요약값과 장부가 맞는지 본다. 사용: npx tsx scripts/check-save.ts 파일.json */
import { readFileSync } from 'node:fs'
import { decodeSave } from '../src/state/save'
import { ledgerProblems } from '../tests/unit/helpers'
const text = readFileSync(process.argv[2], 'utf8'), r = decodeSave(text)
if (!r.ok) { console.log(JSON.stringify({ ok: false, why: r.why })); process.exit(1) }
const bad = ledgerProblems(r.state)
console.log(JSON.stringify({ ok: !r.changed && bad.length === 0, same: !r.changed, digest: r.save.digest, stored: JSON.parse(text).digest, turn: r.save.turn, cash: r.state.cash, ending: r.save.ending ?? null, ledgerProblems: bad }))
