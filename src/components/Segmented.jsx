import { useLayoutEffect, useRef } from 'react'

// Segmented control with a sliding indicator (styles: .seg in index.css).
// options: [{ value, label }]. `block` stretches it to the container width.
// Options size to their labels; the indicator is measured from the active one.
export default function Segmented({ options, value, onChange, block = false, label, className = '' }) {
  const ref = useRef(null)

  useLayoutEffect(() => {
    const root = ref.current
    if (!root) return
    const place = () => {
      const btn = root.querySelector('[aria-pressed="true"]')
      if (!btn) return
      root.style.setProperty('--x', `${btn.offsetLeft}px`)
      root.style.setProperty('--w', `${btn.offsetWidth}px`)
    }
    place()
    // Re-measure when the tile resizes or the web font swaps in
    const ro = new ResizeObserver(place)
    ro.observe(root)
    return () => ro.disconnect()
  }, [value, options.length])

  return (
    <div
      ref={ref}
      className={`seg${block ? ' seg--block' : ''}${className ? ` ${className}` : ''}`}
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="seg-btn"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
