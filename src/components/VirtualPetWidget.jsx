import { useRef, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import storage from '../storage'

// public/pet/<class>/{walk,jump}-{1..8}.png: same-size frames, pre-aligned to one ground anchor
const CHARS    = ['barbarian', 'mage', 'ninja', 'paladin', 'samurai']
const FRAMES   = 8
const FRAME_MS = 180

function randLoops() { return 3 + Math.floor(Math.random() * 4) }

export default function VirtualPetWidget({ instanceId }) {
  const [char, setChar] = useState(() => storage.get(`pet-char-${instanceId}`) ?? 1)
  const [hover, setHover] = useState(false)
  const canvasRef = useRef(null)
  const wrapRef   = useRef(null)
  const rafRef    = useRef(null)

  function pickChar(n) {
    storage.set(`pet-char-${instanceId}`, n)
    setChar(n)
  }

  // Canvas fills the tile at device-pixel resolution so sprites stay sharp on retina
  useEffect(() => {
    const canvas = canvasRef.current
    const wrap   = wrapRef.current
    if (!canvas || !wrap) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      const dpr = window.devicePixelRatio || 1
      canvas.width  = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
    })
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    const name = CHARS[char - 1] ?? CHARS[0]
    const load = (row, i) => new Promise((resolve, reject) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = reject
      img.src = `/pet/${name}/${row}-${i + 1}.png`
    })
    const range = [...Array(FRAMES).keys()]
    let walk = [], jump = []
    let cancelled = false

    cancelAnimationFrame(rafRef.current)

    let frame     = 0
    let frameTick = 0
    let lastTime  = null
    let isJumping = false
    let loopsLeft = randLoops()

    function tick(ts) {
      if (lastTime === null) lastTime = ts
      const dt = Math.min(ts - lastTime, 50)
      lastTime = ts

      frameTick += dt
      if (frameTick >= FRAME_MS) {
        frameTick -= FRAME_MS
        frame++
        if (isJumping) {
          if (frame >= FRAMES) { isJumping = false; frame = 0; loopsLeft = randLoops() }
        } else {
          if (frame >= FRAMES) {
            frame = 0
            if (--loopsLeft <= 0) { isJumping = true; frame = 0 }
          }
        }
      }

      const W = canvas.width
      const H = canvas.height
      const img = (isJumping ? jump : walk)[frame]
      // frames include jump headroom, so fit the whole frame and stand it near the bottom
      const s = Math.min(W / img.width, H * 0.94 / img.height)
      const w = img.width * s
      const h = img.height * s
      ctx.clearRect(0, 0, W, H)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, (W - w) / 2, H * 0.97 - h, w, h)
      rafRef.current = requestAnimationFrame(tick)
    }

    Promise.all([...range.map(i => load('walk', i)), ...range.map(i => load('jump', i))])
      .then(imgs => {
        if (cancelled) return
        walk = imgs.slice(0, FRAMES)
        jump = imgs.slice(FRAMES)
        rafRef.current = requestAnimationFrame(tick)
      })
      .catch(() => {})  // missing frame: leave the tile empty rather than crash

    return () => { cancelled = true; cancelAnimationFrame(rafRef.current) }
  }, [char])

  return (
    <div
      ref={wrapRef}
      style={{ width: '100%', height: '100%', borderRadius: 'inherit', overflow: 'hidden', position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    >
      <canvas
        ref={canvasRef}
        style={{ display: 'block', width: '100%', height: '100%' }}
      />
      {hover && (
        <label style={{ position: 'absolute', bottom: 8, right: 8, display: 'inline-flex', alignItems: 'center', color: 'var(--text-secondary)' }}>
          <span className="sr-only">Class</span>
          <select
            value={char}
            onChange={(e) => pickChar(Number(e.target.value))}
            style={{
              appearance: 'none', height: 24, padding: '0 22px 0 8px', border: 0, borderRadius: 'var(--radius-control)',
              background: 'var(--bg-sunken)', color: 'var(--text-primary)', fontSize: 12, fontWeight: 500, cursor: 'pointer',
            }}
          >
            {CHARS.map((c, i) => (
              <option key={c} value={i + 1}>{c[0].toUpperCase() + c.slice(1)}</option>
            ))}
          </select>
          <ChevronDown size={12} strokeWidth={2} aria-hidden style={{ position: 'absolute', right: 7, pointerEvents: 'none' }} />
        </label>
      )}
    </div>
  )
}
