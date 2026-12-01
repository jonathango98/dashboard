import { useRef, useEffect, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import storage from '../storage'

// each sheet: 8 cols x 2 rows (row 0 walk, row 1 jump)
const CHARS    = ['barbarian', 'mage', 'ninja', 'paladin', 'samurai']
const FRAMES   = 8
const FRAME_MS = 180

function randLoops() { return 3 + Math.floor(Math.random() * 4) }

const ASPECT = 180 / 140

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

  // Keep canvas pixel dimensions in sync with container, preserving aspect ratio
  useEffect(() => {
    const canvas = canvasRef.current
    const wrap   = wrapRef.current
    if (!canvas || !wrap) return
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      if (width / height > ASPECT) {
        canvas.width  = Math.round(height * ASPECT)
        canvas.height = Math.round(height)
      } else {
        canvas.width  = Math.round(width)
        canvas.height = Math.round(width / ASPECT)
      }
    })
    ro.observe(wrap)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')

    const img = new Image()
    img.src = `/pet/${CHARS[char - 1] ?? CHARS[0]}.png`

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
      const fw = img.width / FRAMES
      const fh = img.height / 2
      const h  = H * 0.85
      const w  = h * fw / fh
      ctx.clearRect(0, 0, W, H)
      ctx.drawImage(img, frame * fw, isJumping ? fh : 0, fw, fh, (W - w) / 2, (H - h) / 2, w, h)
      rafRef.current = requestAnimationFrame(tick)
    }

    img.onload = () => { rafRef.current = requestAnimationFrame(tick) }

    return () => cancelAnimationFrame(rafRef.current)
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
        width={180}
        height={140}
        style={{ display: 'block' }}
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
