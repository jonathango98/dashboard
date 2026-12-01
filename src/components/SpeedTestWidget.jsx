import { useState, useEffect, useRef, useCallback } from 'react'
import { runSpeedTest } from '../utils/speedtest'
import { ArrowDown, ArrowUp, Settings2 } from 'lucide-react'
import storage from '../storage'
import './SpeedTestWidget.css'

const PHASE_LABEL = { ping: 'ping', down: 'down', up: 'up' }

function formatMbps(mbps) {
  if (mbps == null || !isFinite(mbps)) return '—'
  if (mbps >= 1000) return Math.round(mbps / 100) / 10 + 'k'
  if (mbps >= 100) return String(Math.round(mbps))
  if (mbps >= 10) return mbps.toFixed(1)
  return mbps.toFixed(2)
}

function formatAge(ts) {
  if (!ts) return ''
  const mins = Math.floor((Date.now() - ts) / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ago`
  return `${Math.floor(hours / 24)}d ago`
}

export default function SpeedTestWidget({ instanceId }) {
  const storageKey = `dashboard-speedtest-${instanceId}`
  const unitKey = `dashboard-speedtest-unit-${instanceId}`

  const [result, setResult] = useState(() => storage.get(storageKey))
  const [live, setLive] = useState(null) // { phase, down, up, progress } while running
  const [error, setError] = useState(null)
  const [unit, setUnit] = useState(() => storage.get(unitKey) || 'Mbps')
  const [, forceAgeTick] = useState(0)
  const abortRef = useRef(null)

  // Re-render every 30s so the "2m ago" stamp doesn't go stale
  useEffect(() => {
    const id = setInterval(() => forceAgeTick((n) => n + 1), 30000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])

  const start = useCallback(async () => {
    const controller = new AbortController()
    abortRef.current = controller
    setError(null)
    setLive({ phase: 'ping' })

    try {
      const res = await runSpeedTest({
        signal: controller.signal,
        onPhase: (snapshot) => setLive(snapshot),
      })
      setResult(res)
      storage.set(storageKey, res)
    } catch (err) {
      if (err.name !== 'AbortError') setError('failed')
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setLive(null)
    }
  }, [storageKey])

  function handleClick() {
    if (live) abortRef.current?.abort()
    else start()
  }

  const [gearOpen, setGearOpen] = useState(false)
  const gearRef = useRef(null)

  useEffect(() => {
    function handleClick(e) {
      if (gearRef.current && !gearRef.current.contains(e.target)) setGearOpen(false)
    }
    if (gearOpen) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [gearOpen])

  function changeUnit(next) {
    setUnit(next)
    storage.set(unitKey, next)
    setGearOpen(false)
  }

  const running = !!live
  const scale = unit === 'MB/s' ? 1 / 8 : 1
  const down = (running ? live.down : result?.down) * scale
  const up = (running ? live.up : result?.up) * scale

  let footer
  if (running) footer = PHASE_LABEL[live.phase] || 'testing'
  else if (error) footer = 'Tap to retry'
  else if (result) footer = formatAge(result.ts)
  else footer = 'Tap to test'

  const label = running
    ? 'Testing — tap to cancel'
    : result
      ? `↓ ${formatMbps(down)} / ↑ ${formatMbps(up)} ${unit} · ${Math.round(result.ping)} ms ping`
      : 'Tap to run a speed test'

  return (
    <div className={`speedtest-widget${running ? ' is-running' : ''}`}>
      {/* Stretched hit area: the whole tile runs the test, except the gear menu */}
      <button className="speedtest-hit" onClick={handleClick} title={label} aria-label={label} />
      <div className="speedtest-pair">
        <div className={`speedtest-row${running && live.phase === 'down' ? ' is-active' : ''}`}>
          <ArrowDown className="speedtest-arrow" size={12} strokeWidth={1.75} aria-hidden />
          <span className="speedtest-value">{formatMbps(down)}</span>
        </div>
        <div className={`speedtest-row${running && live.phase === 'up' ? ' is-active' : ''}`}>
          <ArrowUp className="speedtest-arrow" size={12} strokeWidth={1.75} aria-hidden />
          <span className="speedtest-value">{formatMbps(up)}</span>
        </div>
      </div>

      {/* shortcut: reuses the Bible widget's gear-menu styles; extract a shared GearMenu if a third widget needs one */}
      <div className="bible-gear-wrap speedtest-gear" ref={gearRef}>
        <button
          className="bible-gear-btn"
          onClick={() => setGearOpen(o => !o)}
          title="Speed unit"
          aria-label="Speed unit"
          aria-expanded={gearOpen}
        >
          <Settings2 size={14} strokeWidth={1.75} aria-hidden />
        </button>
        {gearOpen && (
          <div className="bible-gear-dropdown">
            {['Mbps', 'MB/s'].map((u) => (
              <button
                key={u}
                className={`bible-gear-option${unit === u ? ' active' : ''}`}
                onClick={() => changeUnit(u)}
              >
                {u}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="speedtest-meta">
        <span className={`speedtest-footer${error ? ' is-error' : ''}`}>{footer}</span>
      </div>

      {running && (
        <div className="speedtest-progress">
          <div
            className={`speedtest-progress-fill phase-${live.phase}`}
            style={{ width: `${Math.round((live.progress || 0) * 100)}%` }}
          />
        </div>
      )}
    </div>
  )
}
