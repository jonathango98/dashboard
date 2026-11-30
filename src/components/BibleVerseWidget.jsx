import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { Settings2, BookOpen, CircleAlert } from 'lucide-react'
import storage from '../storage'
import './BibleVerseWidget.css'

const TRANSLATIONS = ['NIV', 'NLT', 'ESV']
const PREF_KEY = 'bible-translation'

function cacheKey(translation) {
  return `bible-verse-cache-${translation.toLowerCase()}`
}

function isSameDay(ts) {
  if (!ts) return false
  const cached = new Date(ts)
  const now = new Date()
  return (
    cached.getFullYear() === now.getFullYear() &&
    cached.getMonth() === now.getMonth() &&
    cached.getDate() === now.getDate()
  )
}

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3001'

async function fetchVerse(translation) {
  const res = await fetch(
    `${API_BASE}/api/bible?translation=${translation.toLowerCase()}`
  )
  if (!res.ok) throw new Error('Failed')
  const data = await res.json()
  if (!data.text || !data.reference) throw new Error('Could not parse verse')
  return { text: data.text, reference: data.reference, version: translation }
}

export default function BibleVerseWidget() {
  const [translation, setTranslation] = useState(
    () => storage.get(PREF_KEY) || 'NIV'
  )
  const [verse, setVerse] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [gearOpen, setGearOpen] = useState(false)
  const gearRef = useRef(null)
  const areaRef = useRef(null)
  const textRef = useRef(null)

  // Step the verse down from 16px to 12px until it fits the tile, so long
  // verses never run under the reference line.
  useLayoutEffect(() => {
    const area = areaRef.current
    const text = textRef.current
    if (!area || !text) return
    const fit = () => {
      let size = 16
      text.style.fontSize = `${size}px`
      while (size > 12 && text.scrollHeight > area.clientHeight) {
        size -= 1
        text.style.fontSize = `${size}px`
      }
    }
    fit()
    document.fonts?.ready.then(fit)
    const ro = new ResizeObserver(fit)
    ro.observe(area)
    return () => ro.disconnect()
  }, [verse])

  useEffect(() => {
    function handleClick(e) {
      if (gearRef.current && !gearRef.current.contains(e.target)) {
        setGearOpen(false)
      }
    }
    if (gearOpen) document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [gearOpen])

  useEffect(() => {
    setLoading(true)
    setError(false)

    const cached = storage.get(cacheKey(translation))
    if (cached && isSameDay(cached.ts)) {
      setVerse(cached.verse)
      setLoading(false)
      return
    }

    fetchVerse(translation)
      .then((verse) => {
        setVerse(verse)
        storage.set(cacheKey(translation), { verse, ts: Date.now() })
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false))
  }, [translation])

  function handleTranslationChange(t) {
    storage.set(PREF_KEY, t)
    setTranslation(t)
    setGearOpen(false)
  }

  const gearMenu = (
    <div className="bible-gear-wrap" ref={gearRef}>
      <button
        className="bible-gear-btn"
        onClick={() => setGearOpen(o => !o)}
        title="Change translation"
        aria-label="Change translation"
      >
        <Settings2 size={14} strokeWidth={1.75} aria-hidden />
      </button>
      {gearOpen && (
        <div className="bible-gear-dropdown">
          {TRANSLATIONS.map((t) => (
            <button
              key={t}
              className={`bible-gear-option${translation === t ? ' active' : ''}`}
              onClick={() => handleTranslationChange(t)}
            >
              {t}
            </button>
          ))}
        </div>
      )}
    </div>
  )

  if (loading) {
    return (
      <div className="bible-widget bible-loading">
        <BookOpen size={16} strokeWidth={1.75} aria-hidden />
        <span className="bible-loading-text">Loading verse…</span>
      </div>
    )
  }

  if (error || !verse) {
    return (
      <div className="bible-widget bible-empty">
        {gearMenu}
        <CircleAlert size={16} strokeWidth={1.75} aria-hidden />
        <span className="bible-empty-text">Couldn't load today's verse</span>
      </div>
    )
  }

  return (
    <div className="bible-widget">
      {gearMenu}
      <div className="bible-text-area" ref={areaRef}>
        <p className="bible-text" ref={textRef}>“{verse.text}”</p>
      </div>
      <div className="bible-ref-row">
        <span className="bible-reference">— {verse.reference}</span>
      </div>
    </div>
  )
}
