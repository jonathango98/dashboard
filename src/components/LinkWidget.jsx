import { useState } from 'react'
import { Link2, Pencil } from 'lucide-react'
import storage from '../storage'
import Segmented from './Segmented'
import './LinkWidget.css'

function getFaviconUrl(url) {
  try {
    const { origin } = new URL(url)
    return `https://www.google.com/s2/favicons?sz=64&domain=${encodeURIComponent(origin)}`
  } catch {
    return null
  }
}

function normalizeUrl(raw) {
  const trimmed = raw.trim()
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

function extractLabel(url) {
  try {
    const hostname = new URL(url).hostname.replace(/^www\./, '')
    // Capitalize first letter of first segment
    const name = hostname.split('.')[0]
    return name.charAt(0).toUpperCase() + name.slice(1)
  } catch {
    return url
  }
}

export default function LinkWidget({ instanceId }) {
  const storageKey = `link-${instanceId}`
  const [config, setConfig] = useState(() => storage.get(storageKey) || { url: '', label: '', title: '', display: 'icon' })
  const [editing, setEditing] = useState(() => !storage.get(storageKey)?.url)
  const [draft, setDraft] = useState(config.url || '')
  const [titleDraft, setTitleDraft] = useState(config.title || '')
  const [displayDraft, setDisplayDraft] = useState(config.display || 'icon')

  function commitEdit() {
    const url = normalizeUrl(draft)
    if (!url) {
      if (config.url) setEditing(false)
      return
    }
    const label = extractLabel(url)
    const next = { url, label, title: titleDraft.trim(), display: displayDraft }
    setConfig(next)
    storage.set(storageKey, next)
    setEditing(false)
  }

  function startEdit() {
    setDraft(config.url)
    setTitleDraft(config.title || '')
    setDisplayDraft(config.display || 'icon')
    setEditing(true)
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter') commitEdit()
    if (e.key === 'Escape' && config.url) setEditing(false)
  }

  const faviconUrl = getFaviconUrl(config.url)
  const showName = config.display === 'name'

  if (editing) {
    return (
      <div
        className="link-widget link-widget--editing"
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) commitEdit()
        }}
      >
        <input
          className="link-widget-input react-grid-layout-cancel"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="https://…"
          autoFocus
        />
        <input
          className="link-widget-input react-grid-layout-cancel"
          value={titleDraft}
          onChange={(e) => setTitleDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Title (optional)"
        />
        <div className="link-widget-display-toggle react-grid-layout-cancel" onMouseDown={(e) => e.preventDefault()}>
          <Segmented
            block
            label="Display"
            value={displayDraft}
            onChange={setDisplayDraft}
            options={[{ value: 'icon', label: 'Icon' }, { value: 'name', label: 'Name' }]}
          />
        </div>
      </div>
    )
  }

  return (
    <div className="link-widget" title={config.title || config.label || config.url}>
      <a
        className="link-widget-btn react-grid-layout-cancel"
        href={config.url || '#'}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => !config.url && e.preventDefault()}
        aria-label={config.title || config.label || config.url}
      >
        {showName ? (
          <span className="link-widget-title">{config.title || config.label || config.url}</span>
        ) : faviconUrl ? (
          <img
            className="link-widget-favicon"
            src={faviconUrl}
            alt=""
            onError={(e) => { e.currentTarget.style.display = 'none' }}
          />
        ) : (
          <Link2 className="link-widget-empty-icon" size={24} strokeWidth={1.75} aria-hidden />
        )}
      </a>
      <button
        className="link-widget-edit-btn react-grid-layout-cancel"
        onClick={startEdit}
        title="Edit link"
        aria-label="Edit link"
      >
        <Pencil size={12} strokeWidth={1.75} aria-hidden />
      </button>
    </div>
  )
}
