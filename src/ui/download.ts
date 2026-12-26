/** 파일 저장. 게시된 화면에서는 허용된 저장 기능을, 직접 실행한 화면에서는 브라우저 내려받기를 쓴다. */
type Data = Blob | string
interface Downloads { save(x: { filename: string; data: Data }): Promise<unknown> }
interface Host { use?: (n: string) => Promise<Downloads | null> }
const host = () => (window as { claude?: Host }).claude

let cached: Promise<Downloads | null> | null = null
export const downloads = (): Promise<Downloads | null> => {
  if (!cached) cached = (async () => { try { return (await host()?.use?.('downloads')) ?? null } catch { return null } })()
  return cached
}
export const hosted = () => !!host()?.use

export async function saveFile(filename: string, data: Data): Promise<'saved' | 'blocked'> {
  if (hosted()) {
    const d = await downloads()
    if (!d) return 'blocked'
    try { await d.save({ filename, data }); return 'saved' } catch { return 'blocked' }
  }
  try {
    const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type: filename.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'application/json' }) : data)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    return 'saved'
  } catch { return 'blocked' }
}
export async function copyText(t: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(t); return true } catch { /* 아래 방법으로 */ }
  try {
    const x = document.createElement('textarea')
    x.value = t
    x.style.cssText = 'position:fixed;opacity:0'
    document.body.appendChild(x)
    x.select()
    const ok = document.execCommand('copy')
    x.remove()
    return ok
  } catch { return false }
}
