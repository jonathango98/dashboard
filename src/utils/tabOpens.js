import storage from '../storage'

const COUNT_KEY = 'tab-odometer-count'

let recorded = false

// The extension loads the dashboard in an iframe on every new tab, while
// direct Netlify visits (and local dev) are top-level — only count the former.
export function recordTabOpen() {
  if (recorded) return
  recorded = true
  if (window.self === window.top) return
  storage.set(COUNT_KEY, getTabOpenCount() + 1)
  claimDailyBonus()
}

// Daily bonus: first tab of the day pays 5, +1 per consecutive day, capped at 14.
const DAILY_KEY = 'coins-daily'

function claimDailyBonus() {
  const today = new Date().toDateString()
  const last = storage.get(DAILY_KEY)
  if (last?.day === today) return
  const y = new Date()
  y.setDate(y.getDate() - 1)
  const streak = last?.day === y.toDateString() ? last.streak + 1 : 1
  storage.set(DAILY_KEY, { day: today, streak })
  addCoins(Math.min(4 + streak, 14))
}

export function getTabOpenCount() {
  return storage.get(COUNT_KEY) || 0
}

// Coins: every tab open earns 1; games add/subtract from a separate ledger.
// 'coins-change' lets other widgets (the odometer) follow the balance live.
const NET_KEY = 'coins-net'

export function getCoins() {
  return getTabOpenCount() + (storage.get(NET_KEY) || 0)
}

export function addCoins(delta) {
  storage.set(NET_KEY, (storage.get(NET_KEY) || 0) + delta)
  window.dispatchEvent(new Event('coins-change'))
  return getCoins()
}
