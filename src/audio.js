// Background music, locked to the animation clock.
// The 16 s hook is embedded (hook.js). It enters at HOOK_AT seconds (when the bow pops and the
// flowers burst into bloom) and runs to the end of the 30 s film, then keeps looping while the
// final frame holds. Change the entry point with ?hook=10 (seconds) or HOOK_AT below.
// Use another song instead: put an mp3 beside the HTML and open it with ?song=name.mp3
// Browsers only allow sound after a click / key press, so the first one starts it.
import hookSrc from './hook'

const params = new URLSearchParams(window.location.search)
export const HOOK_AT = params.has('hook') ? Number(params.get('hook')) : 14
const FADE_IN = 0.8, VOLUME = 0.9

let el = null, timer = null
const state = { on: false, muted: false, ready: false }
const subs = new Set()
const emit = () => { state.v = (state.v || 0) + 1; subs.forEach((f) => f()) }
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f) }
export const getState = () => state

function tick() {
  const clock = window.__bouquetClock
  if (!el || !state.on || !clock) return
  const t = clock.t
  const silent = clock.paused || clock.exporting || clock.live === false || t < HOOK_AT
  if (silent) { if (!el.paused) el.pause(); if (t < HOOK_AT && el.currentTime > 0.05) el.currentTime = 0; return }
  const dur = el.duration || 16
  const want = (t - HOOK_AT) % dur
  el.muted = state.muted
  el.volume = Math.min(1, (t - HOOK_AT) / FADE_IN) * VOLUME
  if (el.paused) { el.currentTime = want; el.play().catch(() => {}) }
  else {
    let d = el.currentTime - want
    if (d > dur / 2) d -= dur
    if (d < -dur / 2) d += dur
    if (Math.abs(d) > 0.35) el.currentTime = want
  }
}

export function startMusic() {
  if (state.on) return
  if (!el) {
    el = new Audio(params.get('song') || hookSrc)
    el.loop = true; el.preload = 'auto'; window.__bouquetAudio = el
    // unlock playback inside the user gesture (needed on iOS/Safari), then let the clock drive it
    el.volume = 0
    el.play().then(() => el.pause()).catch(() => {})
    state.ready = true
  }
  state.on = true
  clearInterval(timer); timer = setInterval(tick, 100)
  emit()
}
export function stopMusic() {
  if (!state.on) return
  state.on = false
  clearInterval(timer)
  if (el) el.pause()
  emit()
}
export const togglePlay = () => (state.on ? stopMusic() : startMusic())
export function toggleMute() {
  state.muted = !state.muted
  if (el) el.muted = state.muted
  emit()
}
