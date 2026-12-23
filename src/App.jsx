import { useEffect, useState, useSyncExternalStore } from 'react'
import { Canvas } from '@react-three/fiber'
import Scene from './Scene'
import { startMusic, togglePlay, toggleMute, subscribe, getState } from './audio'

/*
  Portrait 1080×1920 stage, always rendered at exactly that resolution (scaled to fit the window).
  Only on-screen UI: the small music panel (top-right). Keys:  E export MP4 (30 fps)   R restart   Space pause   F fullscreen   M mute   H hide/show music panel
  URL:  ?t=21 freeze at 21 s    ?q=0.5 particle density (1 = full)
*/
// Music on/off for the whole project: false = silent bouquet, true = hook song + music panel
const MUSIC = false

function useStage() {
  const calc = () => {
    let h = window.innerHeight, w = (h * 9) / 16
    if (w > window.innerWidth) { w = window.innerWidth; h = (w * 16) / 9 }
    return { w: Math.floor(w), h: Math.floor(h), dpr: 1920 / Math.floor(h) }
  }
  const [s, set] = useState(calc)
  useEffect(() => {
    const on = () => set(calc())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return s
}

const Icon = ({ d }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{d}</svg>
)
const PLAY = <path d="M8 5v14l11-7z" />
const PAUSE = <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
const SOUND = <path d="M3 9v6h4l5 4V5L7 9H3zm13.5 3a4.5 4.5 0 0 0-2.5-4v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z" />
const MUTED = <path d="M3 9v6h4l5 4V5L7 9H3zm13.6 3 2.7-2.7-1.4-1.4-2.7 2.7-2.7-2.7-1.4 1.4 2.7 2.7-2.7 2.7 1.4 1.4 2.7-2.7 2.7 2.7 1.4-1.4z" />

function MusicPanel({ hidden }) {
  useSyncExternalStore(subscribe, () => getState().v)
  const { on, muted } = getState()
  return (
    <div className={'music' + (hidden ? ' hidden' : '')} onPointerDown={(e) => e.stopPropagation()}>
      <span className="label">music options</span>
      <div className="row">
        <button className={on ? '' : 'pulse'} onClick={togglePlay} title={on ? 'Pause music' : 'Play music'} aria-label={on ? 'Pause music' : 'Play music'}>
          <Icon d={on ? PAUSE : PLAY} />
        </button>
        <button onClick={toggleMute} title={muted ? 'Unmute' : 'Mute'} aria-label={muted ? 'Unmute' : 'Mute'}>
          <Icon d={muted ? MUTED : SOUND} />
        </button>
      </div>
    </div>
  )
}

export default function App() {
  const stage = useStage()
  const q = new URLSearchParams(window.location.search)
  const density = q.has('q') ? Number(q.get('q')) : 1
  const [playId, setPlayId] = useState(0)
  const [paused, setPaused] = useState(false)
  const [exportReq, setExportReq] = useState(null)
  const [progress, setProgress] = useState(null)
  const [hidePanel, setHidePanel] = useState(false)

  useEffect(() => {
    const on = (e) => {
      if (MUSIC) {
        if (e.key === 'm' || e.key === 'M') { startMusic(); toggleMute(); return }
        if (e.key === 'h' || e.key === 'H') { setHidePanel((h) => !h); return }
        startMusic() // first key press / click starts the music (browser autoplay rules)
      }
      if (e.code === 'Space') { e.preventDefault(); setPaused((p) => !p) }
      else if (e.key === 'r' || e.key === 'R') { setPaused(false); setPlayId((n) => n + 1) }
      else if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
      else if ((e.key === 'e' || e.key === 'E') && progress === null) { setProgress(0); setExportReq({ fps: q.has('xfps') ? Number(q.get('xfps')) : e.shiftKey ? 60 : 30, id: Date.now() }) }
    }
    const click = (e) => { if (MUSIC && !e.target.closest?.('.music')) startMusic() }
    window.addEventListener('keydown', on)
    window.addEventListener('pointerdown', click)
    return () => { window.removeEventListener('keydown', on); window.removeEventListener('pointerdown', click) }
  }, [progress])

  return (
    <div className="stage">
      <div style={{ width: stage.w, height: stage.h }}>
        <Canvas
          dpr={stage.dpr}
          gl={{ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' }}
          camera={{ fov: 38, near: 0.1, far: 200, position: [0, 1, 30] }}
        >
          <Scene
            key={playId}
            density={density}
            playId={playId}
            paused={paused}
            exportRequest={exportReq}
            onExportProgress={setProgress}
            onStats={(s) => { window.__bouquetStats = s; console.info('[bouquet]', s.roses + s.foliage + s.dust, 'particles', s) }}
          />
        </Canvas>
      </div>
      {MUSIC && <MusicPanel hidden={hidePanel} />}
      {progress !== null && <div className="progress" style={{ transform: `scaleX(${progress})` }} />}
    </div>
  )
}
