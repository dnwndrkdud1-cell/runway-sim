import { audio } from './sfx'

/** 짧은 칩튠 배경음악. 악보만 들고 있고 소리는 기기에서 만든다. 모두 이 게임을 위해 새로 쓴 가락이다. */
type Len = number
type Bar = { ch: string; m: [string, Len][] }
interface Tune { bpm: number; lead: OscillatorType; bass: 'walk' | 'hop' | 'pulse' | 'long'; arp: number; hat?: boolean; bars: Bar[] }
export type TuneId = 'title' | 'desk' | 'office' | 'crisis' | 'dusk' | 'storm' | 'duel'

const SEMI: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 }
const hz = (n: string) => { const k = n.slice(0, -1), o = Number(n.slice(-1)); return 440 * 2 ** ((SEMI[k] + (o + 1) * 12 - 69) / 12) }
/** 코드 구성음 (낮은 음부터) */
const CHORD: Record<string, string[]> = {
  C: ['C3', 'G3', 'C4', 'E4'], Am: ['A2', 'E3', 'A3', 'C4'], F: ['F2', 'C3', 'F3', 'A3'], G: ['G2', 'D3', 'G3', 'B3'], Em: ['E2', 'B2', 'G3', 'B3'], Dm: ['D3', 'A3', 'D4', 'F4'], A7: ['A2', 'E3', 'G3', 'C#4'], E: ['E2', 'B2', 'G#3', 'B3'],
}
const b = (ch: string, line: string): Bar => ({ ch, m: line.split(' ').map(x => { const [n, l] = x.split(':'); return [n, Number(l)] }) })
const TUNES: Record<TuneId, Tune> = {
  title: { bpm: 88, lead: 'square', bass: 'walk', arp: 0.0075, bars: [
    b('C', 'G4:2 C5:2 E5:3 D5:1'), b('Am', 'C5:4 A4:4'), b('F', 'A4:2 C5:2 F5:3 E5:1'), b('G', 'D5:6 -:2'), b('Em', 'G5:2 E5:2 B4:2 E5:2'), b('Am', 'C5:3 D5:1 E5:4'), b('Dm', 'F5:2 E5:1 D5:1 A4:2 C5:2'), b('G', 'B4:4 D5:2 -:2'),
  ] },
  desk: { bpm: 100, lead: 'triangle', bass: 'hop', arp: 0.006, bars: [
    b('Dm', 'D5:1 -:1 F5:1 -:1 A5:1 G5:1 F5:2'), b('G', 'E5:1 -:1 D5:1 -:1 B4:4'), b('C', 'C5:1 -:1 E5:1 -:1 G5:1 F5:1 E5:2'), b('A7', 'C#5:2 E5:2 A4:2 -:2'), b('Dm', 'F5:1 -:1 E5:1 -:1 D5:1 E5:1 F5:2'), b('G', 'G5:1 -:1 F5:1 -:1 D5:4'), b('C', 'E5:2 G4:2 C5:2 D5:1 E5:1'), b('C', 'C5:4 -:4'),
  ] },
  office: { bpm: 112, lead: 'square', bass: 'hop', arp: 0.0055, hat: true, bars: [
    b('F', 'A4:1 C5:1 F5:1 -:1 E5:1 C5:1 -:2'), b('G', 'B4:1 D5:1 G5:1 -:1 F5:1 D5:1 -:2'), b('Em', 'G5:1 -:1 E5:1 G5:1 B5:2 G5:2'), b('Am', 'A5:2 G5:1 E5:1 C5:2 -:2'), b('F', 'A4:1 C5:1 F5:1 -:1 G5:1 A5:1 -:2'), b('G', 'B5:2 A5:1 G5:1 D5:2 -:2'), b('C', 'E5:2 D5:1 C5:1 G4:2 C5:2'), b('C', 'C5:3 -:5'),
    b('Am', '-:8'), b('F', 'C5:1 -:1 A4:1 C5:1 F5:2 -:2'), b('C', '-:4 E5:1 G5:1 E5:2'), b('G', 'D5:4 -:4'),
  ] },
  crisis: { bpm: 80, lead: 'triangle', bass: 'pulse', arp: 0.004, bars: [b('Am', 'A4:3 -:1 C5:2 B4:2'), b('F', 'A4:4 -:4'), b('Dm', 'D5:3 -:1 F5:2 E5:2'), b('E', 'G#4:4 -:4')] },
  storm: { bpm: 128, lead: 'square', bass: 'pulse', arp: 0.005, hat: true, bars: [b('Am', 'A4:1 -:1 A4:1 C5:1 E5:2 D5:1 C5:1'), b('F', 'A4:1 -:1 A4:1 C5:1 F5:2 E5:1 C5:1'), b('Dm', 'D5:2 F5:1 E5:1 D5:2 A4:2'), b('E', 'E5:1 D5:1 B4:1 G#4:1 B4:2 -:2'), b('Am', 'E5:2 A5:1 G5:1 E5:2 C5:2'), b('G', 'D5:2 G5:1 F5:1 D5:2 B4:2'), b('F', 'C5:1 D5:1 F5:1 A5:1 G5:2 F5:2'), b('E', 'E5:3 D5:1 B4:2 -:2')] },
  duel: { bpm: 140, lead: 'square', bass: 'hop', arp: 0.005, hat: true, bars: [b('Am', 'A4:1 A4:1 E5:1 -:1 D5:1 C5:1 B4:2'), b('Am', 'A4:1 A4:1 E5:1 -:1 G5:1 E5:1 D5:2'), b('F', 'F5:1 E5:1 D5:1 C5:1 A4:2 C5:2'), b('E', 'B4:1 D5:1 G#4:1 B4:1 E5:4')] },
  dusk: { bpm: 70, lead: 'triangle', bass: 'long', arp: 0.005, bars: [b('Am', 'E5:4 C5:4'), b('F', 'A4:6 C5:2'), b('C', 'E5:3 D5:1 C5:4'), b('G', 'B4:6 -:2'), b('Am', 'C5:2 E5:2 A5:4'), b('F', 'G5:2 F5:2 C5:4'), b('G', 'D5:4 B4:4'), b('Am', 'A4:6 -:2')] },
}

let want: TuneId | null = null, cur: TuneId | null = null, bar = 0, next = 0, timer: ReturnType<typeof setInterval> | null = null, out: GainNode | null = null, host: BaseAudioContext | null = null
function note(ac: BaseAudioContext, to: AudioNode, f: number, at: number, dur: number, type: OscillatorType, vol: number) {
  const o = ac.createOscillator(), g = ac.createGain()
  o.type = type
  o.frequency.value = f
  g.gain.setValueAtTime(0.0001, at)
  g.gain.linearRampToValueAtTime(vol, at + 0.012)
  g.gain.setValueAtTime(vol, at + Math.max(0.02, dur * 0.55))
  g.gain.linearRampToValueAtTime(0.0001, at + dur)
  o.connect(g).connect(to)
  o.start(at)
  o.stop(at + dur + 0.02)
}
/** 한 마디를 예약한다. 끝나는 때를 돌려준다. */
export function playBar(ac: BaseAudioContext, to: AudioNode, id: TuneId, i: number, at: number): number {
  const t = TUNES[id], q = 30 / t.bpm, B = t.bars[i % t.bars.length], c = CHORD[B.ch].map(hz)
  let x = at
  for (const [n, l] of B.m) { if (n !== '-') note(ac, to, hz(n), x, l * q * 0.92, t.lead, t.lead === 'square' ? 0.017 : 0.04); x += l * q }
  const bass: [number, number, number][] = t.bass === 'long' ? [[0, 0, 7.6]] : t.bass === 'pulse' ? [0, 2, 4, 6].map(k => [k, 0, 0.9]) : t.bass === 'hop' ? [[0, 0, 0.9], [2, 1, 0.7], [4, 0, 0.9], [6, 1, 0.7]] : [[0, 0, 3.4], [4, 1, 1.8], [6, 0, 1.6]]
  for (const [k, j, l] of bass) note(ac, to, c[j], at + k * q, l * q, 'triangle', 0.05)
  for (let k = 0; k < 8; k++) note(ac, to, c[[1, 2, 3, 2, 1, 3, 2, 3][k]] * (t.bass === 'long' ? 1 : 2), at + k * q, q * 0.5, 'square', t.arp)
  if (t.hat) for (let k = 1; k < 8; k += 2) note(ac, to, 6200, at + k * q, 0.025, 'square', 0.0035)
  return at + 8 * q
}
function pump() {
  const ac = audio()
  if (!ac || document.hidden || !want) { if (out && host) { out.gain.setTargetAtTime(0, host.currentTime, 0.08) } cur = null; return }
  if (cur !== want || host !== ac || !out) {
    out?.gain.setTargetAtTime(0, ac.currentTime, 0.12)
    out = ac.createGain()
    out.gain.value = 0.0001
    out.gain.setTargetAtTime(1.4, ac.currentTime, 0.4)
    out.connect(ac.destination)
    host = ac
    cur = want
    bar = 0
    next = ac.currentTime + 0.25
  }
  while (next < ac.currentTime + 0.5) next = playBar(ac, out, cur, bar++, Math.max(next, ac.currentTime + 0.02))
}
/** 지금 고른 곡 */
export const tuneNow = () => want
/** 화면에 맞는 곡을 고른다. null이면 멈춘다. */
export function music(id: TuneId | null) {
  want = id
  if (id && !timer) timer = setInterval(pump, 160)
  if (!id && timer) { pump(); clearInterval(timer); timer = null }
}
export const TUNE_IDS = Object.keys(TUNES) as TuneId[]
export const barsOf = (id: TuneId) => TUNES[id].bars.length
