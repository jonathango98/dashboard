import { useEffect, useState } from 'react'
import { PiggyBank } from 'lucide-react'
import Segmented from './Segmented'
import { api } from '../api'
import storage from '../storage'
import { getCoins, addCoins } from '../utils/tabOpens'
import { CURRENCIES } from '../utils/currencies'
import './TradeWidget.css'

const Coin = () => <PiggyBank size={12} strokeWidth={1.75} aria-label="coins" style={{ verticalAlign: '-2px' }} />

const DEFAULT_TICKERS = ['AAPL', 'NVDA', 'TSLA', 'SPY']
const MAX_TICKERS = 8             // backend /api/stocks cap
const TICKERS_KEY = 'trade-tickers'
const FX_CURRENCIES = CURRENCIES.filter((c) => c !== 'USD')
const BOOK_KEY = 'trade-book'     // { stocks: { AAPL: { units, cost } }, fx: { EUR: { units, cost } } }
const QUOTES_KEY = 'trade-quotes'
const RATES_KEY = 'trade-rates'
const QUOTES_TTL = 5 * 60 * 1000  // Finnhub free tier is 60 calls/min, shared by every open tab
const RATES_TTL = 60 * 60 * 1000  // ECB rates only change once a day

const fmt = (n, d = 2) => n.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d })

function Gain({ h, value }) {
  const paid = Math.round(h.cost)
  const now = Math.round(value)
  const d = now - paid
  return <>Paid {paid} → now <b>{now}</b> <span className={d >= 0 ? 'up' : 'down'}>({d >= 0 ? '+' : ''}{d})</span></>
}

export default function TradeWidget() {
  const [tab, setTab] = useState('stocks')
  const [coins, setCoins] = useState(getCoins)
  const [book, setBook] = useState(() => storage.get(BOOK_KEY) ?? { stocks: {}, fx: {} })
  const [quotes, setQuotes] = useState(() => storage.get(QUOTES_KEY)?.quotes ?? {})
  const [rates, setRates] = useState(() => storage.get(RATES_KEY) ?? {})
  const [failed, setFailed] = useState({ stocks: false, fx: false })
  const [tickers, setTickers] = useState(() => storage.get(TICKERS_KEY) ?? DEFAULT_TICKERS)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [sel, setSel] = useState(tickers[0])
  const [cur, setCur] = useState('EUR')
  const [amount, setAmount] = useState('10')
  const [msg, setMsg] = useState('')

  // Blackjack and Warp spend from the same piggy
  useEffect(() => {
    const sync = () => setCoins(getCoins())
    window.addEventListener('coins-change', sync)
    return () => window.removeEventListener('coins-change', sync)
  }, [])

  useEffect(() => {
    const cached = storage.get(QUOTES_KEY)
    if (cached && Date.now() - cached.ts < QUOTES_TTL && tickers.every((t) => cached.quotes[t])) return
    api.getStocks(tickers)
      .then((list) => {
        const q = Object.fromEntries(list.map((x) => [x.symbol, x]))
        setQuotes(q)
        storage.set(QUOTES_KEY, { ts: Date.now(), quotes: q })
      })
      .catch(() => setFailed((f) => ({ ...f, stocks: true })))
  }, [tickers])

  useEffect(() => {
    const q = query.trim()
    if (!q) return
    const id = setTimeout(() => api.searchStocks(q).then(setResults).catch(() => setResults([])), 300)
    return () => clearTimeout(id)
  }, [query])

  function saveTickers(next) {
    setTickers(next)
    storage.set(TICKERS_KEY, next)
  }

  function addTicker(t) {
    if (!tickers.includes(t)) saveTickers([...tickers, t])
    setSel(t)
    setQuery('')
    setMsg('')
  }

  function removeTicker(t) {
    const next = tickers.filter((x) => x !== t)
    saveTickers(next)
    if (sel === t) setSel(next[0])
  }

  useEffect(() => {
    if (tab !== 'fx') return
    const cached = storage.get(RATES_KEY)?.[cur]
    if (cached && Date.now() - cached.ts < RATES_TTL) return
    api.getExchangeRate('USD', cur)
      .then(({ rate }) => setRates((r) => {
        const next = { ...r, [cur]: { rate, ts: Date.now() } }
        storage.set(RATES_KEY, next)
        return next
      }))
      .catch(() => setFailed((f) => ({ ...f, fx: true })))
  }, [tab, cur])

  function save(next) {
    setBook(next)
    storage.set(BOOK_KEY, next)
  }

  const a = Math.floor(Number(amount))
  const canBuy = a >= 1 && a <= coins

  // price = coins per unit (1 coin = 1 USD)
  function buy(kind, key, price) {
    if (!canBuy || !price) return
    const h = book[kind][key] ?? { units: 0, cost: 0 }
    save({ ...book, [kind]: { ...book[kind], [key]: { units: h.units + a / price, cost: h.cost + a } } })
    setCoins(addCoins(-a))
    setMsg(`Bought ${a} coins of ${key}`)
  }

  // shortcut: sells the whole position, rounded to whole coins; add partial sells if wanted later
  function sellAll(kind, key, price) {
    const h = book[kind][key]
    if (!h || !price) return
    const got = Math.round(h.units * price)
    const rest = { ...book[kind] }
    delete rest[key]
    save({ ...book, [kind]: rest })
    setCoins(addCoins(got))
    setMsg(`Sold ${key} for ${got} coins`)
  }

  function tradeRow(kind, key, price) {
    const h = book[kind][key]
    return (
      <div className="tw-trade">
        <input
          className="tw-amt"
          type="number"
          inputMode="numeric"
          min="1"
          step="1"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          aria-label="Coins to buy"
        />
        <button className="tw-btn tw-btn--accent" onClick={() => buy(kind, key, price)} disabled={!canBuy || !price}>
          Buy
        </button>
        <button className="tw-btn" onClick={() => sellAll(kind, key, price)} disabled={!h || !price}>
          Sell{h && price ? ` ${Math.round(h.units * price)}` : ''}
        </button>
      </div>
    )
  }

  let pfValue = 0
  let pfCost = 0
  for (const t of tickers) {
    const h = book.stocks[t]
    if (h && quotes[t]) { pfValue += h.units * quotes[t].price; pfCost += h.cost }
  }

  const price = quotes[sel]?.price
  const held = book.stocks[sel]
  const rate = rates[cur]?.rate
  const fxHeld = book.fx[cur]
  const big = rate > 100

  return (
    <div className="tw">
      <Segmented
        block
        label="Market"
        value={tab}
        onChange={(v) => { setTab(v); setMsg('') }}
        options={[{ value: 'stocks', label: 'Stocks' }, { value: 'fx', label: 'FX' }]}
      />
      <div className="tw-top">
        <span><Coin /> <b>{coins}</b></span>
        {tab === 'stocks'
          ? (pfCost
            ? <span><b>{fmt(pfValue, 1)}</b> <span className={pfValue >= pfCost ? 'up' : 'down'}>{pfValue >= pfCost ? '+' : ''}{fmt((pfValue / pfCost - 1) * 100)}%</span></span>
            : <span>No holdings</span>)
          : <span>1 coin = 1 USD</span>}
      </div>

      {tab === 'stocks' ? (
        <div className="tw-panel">
          <input
            className="tw-amt tw-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tickers.length < MAX_TICKERS ? 'Add ticker' : `Max ${MAX_TICKERS}`}
            disabled={tickers.length >= MAX_TICKERS}
            aria-label="Search tickers"
          />
          <div className="tw-list">
            {query.trim() ? (
              results.length ? results.map((r) => (
                <button key={r.symbol} className="tw-row tw-row--result" onClick={() => addTicker(r.symbol)}>
                  <span className="tw-sym">{r.symbol}</span>
                  <span className="tw-sub tw-name">{r.name}</span>
                </button>
              )) : <span className="tw-sub tw-hold">No matches</span>
            ) : tickers.map((t) => {
              const q = quotes[t]
              return (
                <div key={t} className="tw-item">
                  <button
                    className="tw-row"
                    aria-pressed={t === sel}
                    onClick={() => { setSel(t); setMsg('') }}
                  >
                    <span className="tw-sym">{t}</span>
                    <span className="tw-px">{q ? fmt(q.price) : failed.stocks ? '—' : '…'}</span>
                    <span className={`tw-sub tw-r ${q?.changePct >= 0 ? 'up' : 'down'}`}>
                      {q ? `${q.changePct >= 0 ? '+' : ''}${fmt(q.changePct)}%` : ''}
                    </span>
                  </button>
                  {/* held tickers stay so the portfolio total never drops a position */}
                  {!book.stocks[t] && tickers.length > 1 && (
                    <button className="tw-x" onClick={() => removeTicker(t)} aria-label={`Remove ${t}`}>×</button>
                  )}
                </div>
              )
            })}
          </div>
          <div className="tw-sub tw-hold" aria-live="polite">
            {msg || (failed.stocks && !price ? 'Quotes unavailable' : held && price ? <Gain h={held} value={held.units * price} /> : `No ${sel} yet`)}
          </div>
          {tradeRow('stocks', sel, price)}
        </div>
      ) : (
        <div className="tw-panel tw-panel--fx">
          <div className="tw-pair">
            <select className="tw-select" value={cur} onChange={(e) => { setCur(e.target.value); setMsg(''); setFailed((f) => ({ ...f, fx: false })) }} aria-label="Currency">
              {FX_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <span className="tw-sub">{rate ? `1 USD = ${fmt(rate, big ? 0 : 3)} ${cur}` : failed.fx ? 'Rate unavailable' : '…'}</span>
          </div>
          <div className="tw-box">
            <span className="tw-sub">Holding</span>
            <strong>{fmt(fxHeld?.units ?? 0, big ? 0 : 2)} {cur}</strong>
            <span className="tw-sub" aria-live="polite">{msg || (fxHeld && rate ? <Gain h={fxHeld} value={fxHeld.units / rate} /> : 'Nothing held')}</span>
          </div>
          {tradeRow('fx', cur, rate && 1 / rate)}
        </div>
      )}
    </div>
  )
}
