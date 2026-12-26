// 화면에 쓰는 글자만 담은 글꼴을 다시 만든다. 파이썬 이름이 컴퓨터마다 달라 있는 것을 찾아 쓴다.
import { spawnSync } from 'node:child_process'

for (const [cmd, ...head] of [['python3'], ['python'], ['py', '-3']]) {
  if (spawnSync(cmd, [...head, '-c', 'import fontTools, brotli'], { stdio: 'ignore' }).status !== 0) continue
  process.exit(spawnSync(cmd, [...head, 'scripts/subset-fonts.py'], { stdio: 'inherit' }).status ?? 1)
}
console.error('파이썬과 fonttools, brotli가 필요합니다: pip install fonttools brotli')
process.exit(1)
