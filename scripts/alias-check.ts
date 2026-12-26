import { ALIASES } from '../src/content/roster/alias'
console.log(ALIASES.length, new Set(ALIASES).size)
for (let i = 0; i < ALIASES.length; i += 30) console.log(ALIASES.slice(i, i + 30).join(' '))
