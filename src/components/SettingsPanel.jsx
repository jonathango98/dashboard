import { useState } from 'react'
import { X } from 'lucide-react'
import storage from '../storage'
import { applyTheme, applyAccent, withTransition, ACCENT_OPTIONS } from '../utils/theme'
import Segmented from './Segmented'

export default function SettingsPanel({ onClose }) {
  const [accent,    setAccent]    = useState(() => storage.get('accent')    || 'yellow')
  const [colorMode, setColorMode] = useState(() => storage.get('colorMode') || 'system')
  const [tempUnit,  setTempUnit]  = useState(() => storage.get('tempUnit')  || 'F')
  const [closing,   setClosing]   = useState(false)

  // Play the exit animation, then unmount.
  function close() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return onClose()
    setClosing(true)
    setTimeout(onClose, 160)
  }

  function handleNameChange(e) {
    storage.set('userName', e.target.value)
    // Notify GreetingWidget instances (same tab via custom event workaround)
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'userName',
      newValue: JSON.stringify(e.target.value),
    }))
  }

  function handleAccentChange(key) {
    setAccent(key)
    storage.set('accent', key)
    withTransition(() => applyAccent(key))
  }

  function handleModeChange(mode) {
    setColorMode(mode)
    storage.set('colorMode', mode)
    withTransition(() => applyTheme(mode))
  }

  function handleTempUnitChange(unit) {
    setTempUnit(unit)
    storage.set('tempUnit', unit)
    window.dispatchEvent(new StorageEvent('storage', {
      key: 'tempUnit',
      newValue: JSON.stringify(unit),
    }))
  }

  return (
    <div className={`settings-overlay${closing ? ' is-closing' : ''}`} onClick={close}>
      <div className="settings-panel" onClick={(e) => e.stopPropagation()}>
        <div className="settings-header">
          <h2>Settings</h2>
          <button className="btn-icon" onClick={close} aria-label="Close settings">
            <X size={16} strokeWidth={1.75} />
          </button>
        </div>

        {/* Name */}
        <div className="settings-section">
          <label className="settings-label" htmlFor="settings-name">Your name</label>
          <input
            id="settings-name"
            className="settings-input"
            type="text"
            defaultValue={storage.get('userName') || ''}
            onChange={handleNameChange}
            placeholder="Friend"
            maxLength={40}
          />
          <p className="settings-hint">Used in the Greeting widget.</p>
        </div>

        {/* Theme */}
        <div className="settings-section">
          <p className="settings-label">Accent</p>
          <div className="settings-accent-swatches">
            {ACCENT_OPTIONS.map((opt) => (
              <button
                key={opt.key}
                className={`accent-swatch ${accent === opt.key ? 'active' : ''}`}
                style={{ '--swatch-color': opt.color }}
                onClick={() => handleAccentChange(opt.key)}
                title={opt.label}
                aria-label={opt.label}
                aria-pressed={accent === opt.key}
              />
            ))}
          </div>
        </div>

        {/* Color mode */}
        <div className="settings-section">
          <p className="settings-label">Appearance</p>
          <Segmented
            block
            label="Appearance"
            value={colorMode}
            onChange={handleModeChange}
            options={[
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
              { value: 'system', label: 'System' },
            ]}
          />
        </div>

        {/* Temperature unit */}
        <div className="settings-section">
          <p className="settings-label">Temperature unit</p>
          <Segmented
            block
            label="Temperature unit"
            value={tempUnit}
            onChange={handleTempUnitChange}
            options={[
              { value: 'F', label: '°F' },
              { value: 'C', label: '°C' },
              { value: 'K', label: 'K' },
            ]}
          />
        </div>
      </div>
    </div>
  )
}
