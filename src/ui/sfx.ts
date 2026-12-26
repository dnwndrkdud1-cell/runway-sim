/** 짧은 효과음. 소리 파일 없이 기기 안에서 만든다. 기본은 꺼짐이고, 켜도 단추를 누른 뒤에만 난다. */
let ac: AudioContext | null = null, on = false
export const setSound = (v: boolean) => { on = v; if (v) wake() }
/** 지금 소리를 낼 수 있으면 소리 장치를 준다 (배경음악용) */
export const audio = () => (on && ac && ac.state === 'running' ? ac : null)
export const wake = () => {
  if (!on) return
  try { ac ??= new (window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); if (ac.state === 'suspended') void ac.resume() } catch { ac = null }
}
function tone(f: number, at: number, dur: number, type: OscillatorType = 'square', vol = 0.035, to?: number) {
  if (!on || !ac || ac.state !== 'running') return
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain()
  o.type = type
  o.frequency.setValueAtTime(f, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(vol, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ac.destination)
  o.start(t)
  o.stop(t + dur + 0.02)
}
function hiss(at: number, dur: number, vol = 0.05, cut = 1800) {
  if (!on || !ac || ac.state !== 'running') return
  const n = Math.floor(ac.sampleRate * dur), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0)
  for (let i = 0, h = 7; i < n; i++) { h = (h * 16807) % 2147483647; d[i] = ((h / 1073741823.5) - 1) * (1 - i / n) }
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.value = cut; g.gain.value = vol
  s.connect(f).connect(g).connect(ac.destination)
  s.start(ac.currentTime + at)
}
const run = (fs: number[], step: number, dur: number, type: OscillatorType = 'square', vol = 0.035) => fs.forEach((f, i) => tone(f, i * step, dur, type, vol))
/** 휴대폰이 짧게 떤다. 설정에서 끌 수 있고, 떨림이 없는 기기에서는 아무 일도 없다. */
let shaky = true
export const setBuzz = (v: boolean) => { shaky = v }
export const buzz = (p: number | number[]) => { if (shaky) try { navigator.vibrate?.(p) } catch { /* 없는 기기 */ } }
export const sfx = {
  tap: () => tone(660, 0, 0.05, 'square', 0.02), pick: () => run([523, 784], 0.05, 0.07), page: () => { hiss(0, 0.13, 0.06, 3200) }, type: () => tone(900 + ((performance.now() | 0) % 5) * 30, 0, 0.018, 'square', 0.009),
  coin: () => run([988, 1319], 0.055, 0.12), pay: () => tone(392, 0, 0.07, 'triangle', 0.05, 262), mail: () => run([784, 659, 784], 0.05, 0.06), stamp: () => { hiss(0, 0.1, 0.16, 700); tone(120, 0, 0.12, 'square', 0.07, 60) },
  good: () => run([523, 659, 784, 1047], 0.075, 0.13), bad: () => run([330, 262, 196], 0.1, 0.16, 'sawtooth', 0.028), alarm: () => run([740, 587, 740, 587], 0.14, 0.13, 'square', 0.028), hire: () => { sfx.stamp(); run([659, 784, 988, 1319], 0.07, 0.12) },
  takeoff: () => { hiss(0, 0.7, 0.05, 2600); tone(220, 0, 0.8, 'triangle', 0.05, 990) }, chance: () => { run([784, 988, 1175, 1568, 1175, 1568], 0.07, 0.12, 'square', 0.034); hiss(0, 0.2, 0.05, 5200) }, surf: () => { hiss(0, 0.9, 0.09, 900); tone(140, 0, 0.7, 'triangle', 0.05, 70) }, fanfare: () => run([523, 523, 523, 659, 784, 659, 784, 1047], 0.11, 0.17, 'square', 0.035), over: () => run([392, 370, 349, 330, 262], 0.2, 0.26, 'triangle', 0.06),
  thunder: () => { hiss(0, 0.9, 0.12, 420); hiss(0.05, 0.35, 0.08, 1500); tone(70, 0, 0.7, 'triangle', 0.09, 38) }, clap: () => { for (let i = 0; i < 6; i++) hiss(i * 0.035, 0.05, 0.07, 3600) }, hit: () => { run([1047, 1319, 1568], 0.045, 0.1); hiss(0, 0.06, 0.08, 5200) }, miss: () => tone(196, 0, 0.18, 'sawtooth', 0.035, 110),
  douse: () => { hiss(0, 0.22, 0.09, 3000); tone(520, 0, 0.12, 'triangle', 0.04, 180) }, flip: () => { hiss(0, 0.05, 0.05, 4200); tone(700, 0.02, 0.05, 'square', 0.02) }, drum: () => { tone(110, 0, 0.11, 'triangle', 0.09, 60); hiss(0, 0.05, 0.05, 500) }, haggle: (k: number) => run([440 + k * 70, 554 + k * 88], 0.06, 0.09, 'square', 0.03), rope: () => run([392, 523, 659, 784], 0.09, 0.2, 'triangle', 0.055), roar: () => { hiss(0, 0.5, 0.1, 900); run([262, 392, 523, 784], 0.06, 0.24, 'sawtooth', 0.03) },
  meow: () => { tone(620, 0, 0.1, 'triangle', 0.05, 880); tone(880, 0.1, 0.22, 'triangle', 0.05, 520) }, star: () => run([1047, 1568], 0.06, 0.14, 'square', 0.03), door: () => { hiss(0, 0.08, 0.05, 1200); run([523, 659], 0.09, 0.1, 'triangle', 0.05) },
}
