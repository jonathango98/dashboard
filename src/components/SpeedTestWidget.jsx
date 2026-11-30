import { useState, useEffect, useRef, useCallback } from 'react'
import { runSpeedTest } from '../utils/speedtest'
import { ArrowDown, ArrowUp } from 'lucide-react'
import storage from '../storage'
import Segmented from './Segmented'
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

  function changeUnit(next) {
    setUnit(next)
    storage.set(unitKey, next)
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
      {/* Stretched hit area: the whole tile runs the test, except the unit toggle */}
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

      <div className="speedtest-meta">
        <Segmented
          label="Speed unit"
          value={unit}
          onChange={changeUnit}
          options={[{ value: 'Mbps', label: 'Mbps' }, { value: 'MB/s', label: 'MB/s' }]}
        />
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
