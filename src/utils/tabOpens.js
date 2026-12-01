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
