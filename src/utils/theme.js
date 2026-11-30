// Accent drives primary actions, current selection, and focus only.
const THEMES = {
  yellow: '#E8B400',
  blue:   '#2F6FEB',
  green:  '#1F9D55',
  pink:   '#D6457F',
  coral:  '#E8622C',
  purple: '#7C5CE0',
  teal:   '#0F9488',
  red:    '#D93B3B',
  sky:    '#0B8BD0',
  lime:   '#6FA312',
  slate:  '#5B6573',
}

// Pick dark or light text for the accent fill (WCAG relative luminance).
function textOn(hex) {
  const n = parseInt(hex.slice(1), 16)
  const lin = (c) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 }
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  return L > 0.3 ? '#1A1A18' : '#FFFFFF'
}

export function applyTheme(mode) {
  const root = document.documentElement
  if (mode === 'system') {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
    root.setAttribute('data-theme', prefersDark ? 'dark' : 'light')
  } else {
    root.setAttribute('data-theme', mode)
  }
}

export function applyAccent(themeKey) {
  const accent = THEMES[themeKey] || THEMES.yellow
  const root = document.documentElement.style
  root.setProperty('--accent', accent)
  root.setProperty('--accent-fg', textOn(accent))
}

// Cross-fade theme/accent changes where View Transitions exist.
export function withTransition(fn) {
  if (document.startViewTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    document.startViewTransition(fn)
  } else {
    fn()
  }
}

export const ACCENT_OPTIONS = Object.entries(THEMES).map(([key, color]) => ({
  key,
  label: key.charAt(0).toUpperCase() + key.slice(1),
  color,
}))
