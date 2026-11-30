// Throughput measurement against the dashboard backend's /api/speedtest routes.
//
// Each phase is sized adaptively: a short probe finds the rough rate, then one
// full pass is scaled to run for ~TARGET_MS. That keeps a fibre link accurate
// without making a slow link sit through a 25 MB transfer.
import { BASE_URL } from '../api'

const PING_SAMPLES = 2
const TARGET_MS = 2500

const DOWN_PROBE_BYTES = 3 * 1024 * 1024
const DOWN_MIN_BYTES = 3 * 1024 * 1024
const DOWN_MAX_BYTES = 20 * 1024 * 1024

const UP_PROBE_BYTES = 1024 * 1024
const UP_MIN_BYTES = 1024 * 1024
const UP_MAX_BYTES = 8 * 1024 * 1024

const RANDOM_CHUNK = 65536 // crypto.getRandomValues' per-call ceiling

function toMbps(bytes, ms) {
  if (!ms || ms <= 0) return 0
  return (bytes * 8) / (ms / 1000) / 1e6
}

// Bytes that should take ~TARGET_MS at the probe's observed rate
function scaleBytes(mbps, min, max) {
  const bytes = ((mbps * 1e6) / 8) * (TARGET_MS / 1000)
  return Math.round(Math.min(max, Math.max(min, bytes)))
}

function makePayload(bytes) {
  const buf = new Uint8Array(bytes)
  for (let off = 0; off < bytes; off += RANDOM_CHUNK) {
    crypto.getRandomValues(buf.subarray(off, Math.min(off + RANDOM_CHUNK, bytes)))
  }
  return new Blob([buf], { type: 'application/octet-stream' })
}

export async function measurePing(signal) {
  let best = Infinity
  for (let i = 0; i < PING_SAMPLES; i++) {
    const t0 = performance.now()
    const res = await fetch(`${BASE_URL}/api/speedtest/ping?_=${t0}`, { signal, cache: 'no-store' })
    if (!res.ok) throw new Error(`ping failed: ${res.status}`)
    await res.json()
    best = Math.min(best, performance.now() - t0)
  }
  return best
}

async function downloadPass(bytes, signal, onProgress) {
  const res = await fetch(`${BASE_URL}/api/speedtest/down?bytes=${bytes}&_=${Date.now()}`, {
    signal,
    cache: 'no-store',
  })
  if (!res.ok) throw new Error(`download failed: ${res.status}`)

  const reader = res.body.getReader()
  let received = 0
  let start = null

  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    // Start the clock on the first chunk and don't count it: everything before
    // it is connection setup and server think-time, not transfer.
    if (start === null) {
      start = performance.now()
      continue
    }
    received += value.length
    const elapsed = performance.now() - start
    if (onProgress && elapsed > 150) onProgress(toMbps(received, elapsed), received / bytes)
  }

  const elapsed = start === null ? 0 : performance.now() - start
  return { mbps: toMbps(received, elapsed), elapsed }
}

export async function measureDownload(signal, onProgress) {
  const probe = await downloadPass(DOWN_PROBE_BYTES, signal, onProgress)
  // A probe that already ran long enough is the measurement
  if (probe.elapsed >= TARGET_MS) return probe.mbps

  const bytes = scaleBytes(probe.mbps, DOWN_MIN_BYTES, DOWN_MAX_BYTES)
  const full = await downloadPass(bytes, signal, onProgress)
  return full.mbps
}

// XHR rather than fetch: it reports upload progress, which fetch can't do
// without request streaming (unsupported on HTTP/1.1 in most browsers).
function uploadPass(blob, latencyMs, signal, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    const start = performance.now()

    function cleanup() {
      signal?.removeEventListener('abort', onAbort)
    }
    function onAbort() {
      xhr.abort()
    }

    xhr.upload.onprogress = (e) => {
      const elapsed = performance.now() - start - latencyMs
      if (onProgress && elapsed > 150) {
        onProgress(toMbps(e.loaded, elapsed), e.total ? e.loaded / e.total : 0)
      }
    }
    xhr.onload = () => {
      cleanup()
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(new Error(`upload failed: ${xhr.status}`))
        return
      }
      // Subtract the round-trip latency — the response can't come back sooner
      const elapsed = Math.max(1, performance.now() - start - latencyMs)
      resolve({ mbps: toMbps(blob.size, elapsed), elapsed })
    }
    xhr.onerror = () => { cleanup(); reject(new Error('upload failed')) }
    xhr.onabort = () => { cleanup(); reject(new DOMException('aborted', 'AbortError')) }

    signal?.addEventListener('abort', onAbort)
    xhr.open('POST', `${BASE_URL}/api/speedtest/up?_=${Date.now()}`)
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.send(blob)
  })
}

export async function measureUpload(latencyMs, signal, onProgress) {
  const probe = await uploadPass(makePayload(UP_PROBE_BYTES), latencyMs, signal, onProgress)
  if (probe.elapsed >= TARGET_MS) return probe.mbps

  const bytes = scaleBytes(probe.mbps, UP_MIN_BYTES, UP_MAX_BYTES)
  const full = await uploadPass(makePayload(bytes), latencyMs, signal, onProgress)
  return full.mbps
}

export async function runSpeedTest({ signal, onPhase }) {
  onPhase?.({ phase: 'ping' })
  const ping = await measurePing(signal)

  onPhase?.({ phase: 'down', ping })
  const down = await measureDownload(signal, (mbps, frac) =>
    onPhase?.({ phase: 'down', ping, down: mbps, progress: frac })
  )

  onPhase?.({ phase: 'up', ping, down })
  const up = await measureUpload(ping, signal, (mbps, frac) =>
    onPhase?.({ phase: 'up', ping, down, up: mbps, progress: frac })
  )

  return { down, up, ping, ts: Date.now() }
}
