// Star Rail warp: character pool from Yatta (cached), odds, pity and eidolons
import storage from '../storage'

export const COST = 10
export const REFUND = 2   // a duplicate of an E6 character pays this back
export const MAX_E = 6
export const PITY = 90    // the 90th warp without a 5★ is a guaranteed 5★
const RATE5 = 0.03        // characters only, so 4★ is the remainder
const STEP = 0.002        // each warp without a 5★ adds this to the 5★ odds

const API = 'https://sr.yatta.moe/api/v2/en/avatar'
const POOL_KEY = 'warp-pool'
const POOL_TTL = 7 * 864e5

export const iconUrl = icon => `https://sr.yatta.moe/hsr/assets/UI/avatar/medium/${icon}.png`

// 5★ chance for the next warp, given warps since the last 5★
export function nextRate(pity) {
  const n = pity + 1
  return n >= PITY ? 1 : RATE5 + STEP * (n - 1)
}

const pick = (list, rand) => list[Math.floor(rand() * list.length)]

// New character starts at E0; a copy past E6 is refunded instead
function gain(eidolons, id) {
  const e = eidolons[id]
  if (e === MAX_E) return { eidolons, maxed: true }
  return { eidolons: { ...eidolons, [id]: e == null ? 0 : e + 1 }, maxed: false }
}

// One warp. Returns the next state and the coins to refund.
export function pull(state, pool, rand = Math.random) {
  const rank = rand() < nextRate(state.pity) ? 5 : 4
  const c = pick(pool.filter(x => x.r === rank), rand)
  let { eidolons, maxed } = gain(state.eidolons, c.id)
  let refund = maxed ? REFUND : 0
  let last = c.id
  let traded = false

  // 4★ set trade: once every 4★ is at E1+, each drops one level and a random 5★ joins
  const fours = pool.filter(x => x.r === 4)
  if (fours.length && fours.every(x => (eidolons[x.id] ?? -1) >= 1)) {
    eidolons = { ...eidolons }
    for (const x of fours) eidolons[x.id]--
    const five = pick(pool.filter(x => x.r === 5), rand)
    ;({ eidolons, maxed } = gain(eidolons, five.id))
    if (maxed) refund += REFUND
    last = five.id
    traded = true
  }

  return {
    state: { pity: rank === 5 ? 0 : state.pity + 1, eidolons, last, lastRefund: maxed, traded },
    refund,
  }
}

export function cachedPool() {
  return storage.get(POOL_KEY)?.list ?? null
}

// Released 4★/5★ characters, one entry per name (Trailblazer and March 7th have variants)
export async function fetchPool() {
  const cached = storage.get(POOL_KEY)
  if (cached && Date.now() - cached.ts < POOL_TTL) return cached.list
  try {
    const res = await fetch(API)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const now = Date.now() / 1000
    const byName = new Map()
    for (const x of Object.values((await res.json()).data.items)) {
      if ((x.rank === 4 || x.rank === 5) && (x.release ?? 0) <= now && !byName.has(x.name)) {
        byName.set(x.name, { id: x.id, n: x.name, r: x.rank, icon: x.icon })
      }
    }
    const list = [...byName.values()]
    if (!list.length) throw new Error('empty pool')
    storage.set(POOL_KEY, { ts: Date.now(), list })
    return list
  } catch (err) {
    if (cached) return cached.list // stale beats nothing when Yatta is down
    throw err
  }
}
