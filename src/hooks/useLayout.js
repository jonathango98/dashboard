import { useState, useCallback } from 'react'
import storage from '../storage'
import { WIDGET_SIZES } from '../widgetRegistry'

const STORAGE_KEY = 'dashboard-layout'

// Default layout (12×6 grid):
//
//  Row 0 (h=1): Greeting(3)
//
const DEFAULT_LAYOUT = [
  { instanceId: 'greeting-1', type: 'greeting', x: 0, y: 0, ...WIDGET_SIZES.greeting },
]

function loadLayout() {
  const saved = storage.get(STORAGE_KEY)
  if (!saved) return DEFAULT_LAYOUT
  // Drop widget types that no longer exist, then re-apply current
  // WIDGET_SIZES so stale saved layouts stay correct. A widget whose new size
  // overlaps a neighbor or runs off the grid moves to the first free slot;
  // with no room it keeps its saved size rather than disappearing.
  const placed = []
  for (const item of saved.filter((i) => WIDGET_SIZES[i.type])) {
    const next = { ...item, ...WIDGET_SIZES[item.type] }
    const fits = next.x + next.w <= GRID_COLS && next.y + next.h <= GRID_ROWS &&
      !placed.some((p) => overlaps(p, next))
    if (fits) { placed.push(next); continue }
    const slot = findFirstFreeSlot(placed, next.w, next.h)
    placed.push(slot ? { ...next, ...slot } : item)
  }
  return placed
}

let instanceCounters = {}

function nextInstanceId(type) {
  instanceCounters[type] = (instanceCounters[type] || 0) + 1
  return `${type}-${instanceCounters[type]}`
}

const GRID_ROWS = 6
const GRID_COLS = 12

function overlaps(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
}

function findFirstFreeSlot(layout, w, h) {
  for (let y = 0; y <= GRID_ROWS - h; y++) {
    for (let x = 0; x <= GRID_COLS - w; x++) {
      if (!layout.some((item) => overlaps(item, { x, y, w, h }))) return { x, y }
    }
  }
  return null // no free slot
}

export function useLayout() {
  const [layout, setLayout] = useState(loadLayout)
  const [savedLayout, setSavedLayout] = useState(loadLayout)

  const saveLayout = useCallback((items) => {
    storage.set(STORAGE_KEY, items)
    setSavedLayout(items)
  }, [])

  const addWidget = useCallback((type) => {
    setLayout((prev) => {
      const { w, h } = WIDGET_SIZES[type]
      const slot = findFirstFreeSlot(prev, w, h)
      if (!slot) return prev // grid full, don't add
      const instanceId = nextInstanceId(type)
      return [...prev, { instanceId, type, x: slot.x, y: slot.y, w, h }]
    })
  }, [])

  const removeWidget = useCallback((instanceId) => {
    setLayout((prev) => prev.filter((item) => item.instanceId !== instanceId))
  }, [])

  // Called by react-grid-layout on drag/drop
  const onLayoutChange = useCallback((rglLayout) => {
    setLayout((prev) =>
      prev.map((item) => {
        const updated = rglLayout.find((r) => r.i === item.instanceId)
        if (!updated) return item
        // Keep w/h fixed per spec; only update x/y
        return { ...item, x: updated.x, y: updated.y }
      })
    )
  }, [])

  const commitLayout = useCallback(() => {
    setLayout((current) => {
      saveLayout(current)
      return current
    })
  }, [saveLayout])

  const discardLayout = useCallback(() => {
    setLayout(savedLayout)
  }, [savedLayout])

  return {
    layout,
    addWidget,
    removeWidget,
    onLayoutChange,
    commitLayout,
    discardLayout,
  }
}
