import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { openKv, Vault } from '../state/storage'
import { BADGES } from './badges'
import { Pix } from './pixel/Scenes'
import { AppCtx, NO_CODEX, NO_PREFS, newDraft, type App as AppState, type Codex, type Draft, type Prefs, type Screen } from './store'
import { founderKind, setFounder } from './pixel/people'
import { music, type TuneId } from './music'
import { setBuzz, setSound, sfx, wake } from './sfx'
import { stormAt } from '../engine'
import { Start } from './screens/Start'
import { Founder, Sector, Setup } from './screens/Prepare'
import { Rules } from './screens/Rules'
import { ResumeDesk } from './screens/ResumeDesk'
import { Team } from './screens/Team'
import { Budget } from './screens/Budget'
import { Play } from './screens/Play'
import { Review } from './screens/Review'
import { End } from './screens/End'
import { Autopsy } from './screens/Autopsy'
import { Lab } from './screens/Lab'
import { Share } from './screens/Share'
import { Codex as CodexScreen, Records, Sources } from './screens/Library'

const ok = (x: unknown, keys: string[]) => !!x && typeof x === 'object' && keys.every(k => k in (x as object))

function boot(vault: Vault, durable: boolean, hot: unknown): AppState {
  const codex = { ...NO_CODEX, ...vault.read<Partial<Codex>>('codex', {}) }, prefs = { ...NO_PREFS, ...vault.read<Partial<Prefs>>('prefs', {}) }
  const saved = vault.read<Partial<Draft> | null>('draft', null)
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  const base: AppState = {
    screen: 'start', back: [], tab: 'decide', draft: ok(saved, ['seed', 'picks', 'points', 'opened']) ? newDraft({ scenarioVersion: undefined, ...saved }) : newDraft(), game: null, plan: null, codex, prefs: { ...prefs, motion: prefs.motion && !still }, durable, notice: null, printed: 0,
  }
  if (ok(hot, ['screen', 'draft', 'codex', 'prefs', 'back'])) return { ...base, ...(hot as AppState), notice: null }
  return base
}

export function App({ hot }: { hot?: unknown }) {
  const store = useMemo(() => { const { kv, durable } = openKv(); return { vault: new Vault(kv), durable } }, [])
  const [app, setApp] = useState<AppState>(() => boot(store.vault, store.durable, hot))
  const live = useRef(app)
  live.current = app
  const set = useCallback((f: (a: AppState) => AppState) => setApp(f), [])
  const go = useCallback((s: Screen, x: Partial<AppState> = {}) => {
    setApp(a => ({ ...a, back: a.screen === s ? a.back : [...a.back.slice(-12), a.screen], screen: s, ...x }))
  }, [])
  const goBack = useCallback(() => setApp(a => { const b = a.back.slice(), s = b.pop() ?? 'start'; return { ...a, back: b, screen: s } }), [])

  useEffect(() => { window.scrollTo(0, 0) }, [app.screen, app.tab])
  useEffect(() => { store.vault.write('codex', app.codex) }, [app.codex, store])
  useEffect(() => { store.vault.write('prefs', app.prefs) }, [app.prefs, store])
  useEffect(() => { if (!app.notice) return; const t = setTimeout(() => setApp(a => ({ ...a, notice: null })), Math.max(4200, app.notice.text.length * 130)); return () => clearTimeout(t) }, [app.notice])
  useEffect(() => { if (!app.award?.length) return; const at = (app.awardAt ?? 2.3) * 1000, q = setTimeout(() => sfx.fanfare(), at + 50), t = setTimeout(() => setApp(a => ({ ...a, award: undefined })), at + 3800); return () => { clearTimeout(q); clearTimeout(t) } }, [app.award])
  useEffect(() => { document.documentElement.classList.toggle('still', !app.prefs.motion) }, [app.prefs.motion])
  useEffect(() => { setSound(app.prefs.sound) }, [app.prefs.sound])
  useEffect(() => { setBuzz(app.prefs.buzz) }, [app.prefs.buzz])
  useEffect(() => {
    const tap = (e: MouseEvent) => { wake(); const b = (e.target as Element | null)?.closest?.('button'); if (b && !(b as HTMLButtonElement).disabled) (b.getAttribute('role') === 'radio' || b.hasAttribute('aria-pressed') ? sfx.pick : sfx.tap)() }
    document.addEventListener('click', tap, true)
    return () => document.removeEventListener('click', tap, true)
  }, [])
  useEffect(() => { try { (window as { claude?: { hot?: { snapshot?: (f: () => unknown) => void } } }).claude?.hot?.snapshot?.(() => live.current) } catch { /* 게시 환경이 아니면 없음 */ } }, [])

  const tune: TuneId = ['resume', 'team', 'budget'].includes(app.screen) ? 'desk' : app.screen === 'play' && app.game ? (app.game.state.phase === 'crisis' ? 'crisis' : stormAt(app.game.state.config, app.game.state.turn + 1) ? 'storm' : 'office') : ['end', 'autopsy', 'lab'].includes(app.screen) && app.game?.state.outcome?.ending === 'insolvent' ? 'dusk' : 'title'
  useEffect(() => { music(app.prefs.sound && app.prefs.music ? tune : null); return () => music(null) }, [tune, app.prefs.sound, app.prefs.music])

  const code = useMemo(() => { try { const h = decodeURIComponent(location.hash.slice(1)); return /^(s=)?R\d/i.test(h) ? h : undefined } catch { return undefined } }, [])
  const daily = useMemo(() => location.hash === '#daily', [])
  const G = app.game
  const needs = ['play', 'review', 'end', 'autopsy', 'lab', 'share'].includes(app.screen) && !G
  const screen = needs ? 'start' : app.screen
  setFounder(founderKind(G && !['start', 'setup', 'founder', 'sector', 'resume', 'team', 'budget'].includes(screen) ? G.run.setup.founderPoints : app.draft.points))
  return (
    <AppCtx.Provider value={{ app, set, go, goBack, vault: store.vault }}>
      {screen === 'start' && <Start code={code} daily={daily} />}
      {screen === 'rules' && <Rules />}
      {screen === 'setup' && <Setup />}
      {screen === 'founder' && <Founder />}
      {screen === 'sector' && <Sector />}
      {screen === 'resume' && <ResumeDesk />}
      {screen === 'team' && <Team />}
      {screen === 'budget' && <Budget />}
      {screen === 'play' && G && <Play />}
      {screen === 'review' && G && <Review />}
      {screen === 'end' && G && <End />}
      {screen === 'autopsy' && G && <Autopsy />}
      {screen === 'lab' && G && <Lab />}
      {screen === 'share' && G && <Share />}
      {screen === 'codex' && <CodexScreen />}
      {screen === 'sources' && <Sources />}
      {screen === 'records' && <Records />}
      <div className="wipe" key={screen} aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <i key={i} style={{ '--i': i } as React.CSSProperties} />)}</div>
      {app.award?.length ? <div className="award" role="status" style={{ '--at': `${app.awardAt ?? 2.3}s` } as React.CSSProperties}>{app.award.slice(0, 2).map(id => { const b = BADGES.find(x => x.id === id)!; return <div key={id}><span className="medal"><Pix a={b.art} s={3} /></span><span><small>훈장을 받았습니다</small><b>{b.name}</b><span>{b.desc}</span></span></div> })}</div> : null}
      <div aria-live="polite" role="status">{app.notice && <div className={app.notice.tone === 'bad' ? 'toast bad' : 'toast'}>{app.notice.text}</div>}</div>
    </AppCtx.Provider>
  )
}
