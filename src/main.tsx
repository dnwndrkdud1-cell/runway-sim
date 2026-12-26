import { createRoot } from 'react-dom/client'
import './ui/fonts.css'
import './ui/app.css'
import './ui/storm.css'
import { App } from './ui/App'
import { watchDress } from './ui/kit'

watchDress()

interface Hot { data?: unknown; ready?: (f: (d?: unknown) => void) => void }
const hot = (window as { claude?: { hot?: Hot } }).claude?.hot
let mounted = false
const start = (data?: unknown) => { if (mounted) return; mounted = true; createRoot(document.getElementById('root')!).render(<App hot={data} />) }
if (hot?.ready) { hot.ready(start); setTimeout(() => start(hot.data), 1500) } else start(hot?.data)
