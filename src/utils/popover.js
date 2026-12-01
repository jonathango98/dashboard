// Fixed-position style for an edit popover anchored to a widget. Opens below,
// flips above when the widget sits low on the screen, and never leaves the viewport.
export function popoverStyle(rect, width, align = 'left') {
  const gap = 6
  const edge = 8
  const below = window.innerHeight - rect.bottom - gap
  const above = rect.top - gap
  const flip = below < 280 && above > below
  const left = align === 'right' ? rect.right - width : rect.left
  return {
    position: 'fixed',
    left: Math.max(edge, Math.min(left, window.innerWidth - width - edge)),
    width,
    maxHeight: (flip ? above : below) - edge,
    overflowY: 'auto',
    zIndex: 500,
    ...(flip ? { bottom: window.innerHeight - rect.top + gap } : { top: rect.bottom + gap }),
  }
}
