import { useEffect, useMemo, useState } from 'react'
import { PiggyBank } from 'lucide-react'
import storage from '../storage'
import { getCoins, addCoins } from '../utils/tabOpens'
import { COST, REFUND, MAX_E, cachedPool, fetchPool, iconUrl, pull } from '../utils/warp'
import './WarpWidget.css'

const Coin = () => <PiggyBank size={12} strokeWidth={1.75} aria-label="coins" style={{ verticalAlign: '-2px' }} />

const STATE_KEY = 'warp-state'
const FRESH = { pity: 0, eidolons: {}, last: null, lastRefund: false }
const TEAM_KEY = 'warp-team'
const TEAM_SIZE = 4

export default function WarpWidget() {
  const [pool, setPool] = useState(cachedPool)
  const [error, setError] = useState(false)
  const [coins, setCoins] = useState(getCoins)
  const [st, setSt] = useState(() => storage.get(STATE_KEY) ?? FRESH)
  const [view, setView] = useState('main') // main | roster | team
  const [team, setTeam] = useState(() => storage.get(TEAM_KEY) ?? Array(TEAM_SIZE).fill(null))
  const [zoom, setZoom] = useState(null)
  const [reveal, setReveal] = useState(0) // bumps to replay the reveal animation

  useEffect(() => {
    fetchPool().then(list => { setPool(list); setError(false) }).catch(() => setError(true))
  }, [])

  useEffect(() => {
    if (zoom == null) return
    const onKey = e => { if (e.key === 'Escape') setZoom(null) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [zoom])

  const byId = useMemo(() => Object.fromEntries((pool ?? []).map(c => [c.id, c])), [pool])

  const warp = () => {
    if (!pool || getCoins() < COST) return
    const { state, refund } = pull(st, pool)
    setCoins(addCoins(refund - COST))
    setSt(state)
    storage.set(STATE_KEY, state)
    setReveal(r => r + 1)
  }

  const saveTeam = t => { setTeam(t); storage.set(TEAM_KEY, t) }
  const addToTeam = id => {
    const i = team.indexOf(null)
    if (i < 0 || team.includes(id)) return
    saveTeam(team.map((x, k) => (k === i ? id : x)))
  }

  const last = st.last != null ? byId[st.last] : null
  const broke = coins < COST

  if (view === 'team') {
    const owned = (pool ?? []).filter(c => c.id in st.eidolons).sort((a, b) => b.r - a.r || a.n.localeCompare(b.n))
    return (
      <div className="warp">
        <div className="warp-top">
          <span>Team {team.filter(x => x != null).length}/{TEAM_SIZE}</span>
          <button className="warp-ghost" type="button" onClick={() => setView('main')}>Back</button>
        </div>
        <div className="warp-team">
          {team.map((id, k) => {
            const c = id != null ? byId[id] : null
            return (
              <button
                key={k}
                type="button"
                className={`warp-slot${c ? ` r${c.r}` : ''}`}
                onClick={() => c && saveTeam(team.map((x, j) => (j === k ? null : x)))}
                disabled={!c}
                aria-label={c ? `Remove ${c.n}` : 'Empty slot'}
              >
                {c ? <img src={iconUrl(c.icon)} alt="" /> : '+'}
              </button>
            )
          })}
        </div>
        <div className="warp-roster">
          {owned.length ? (
            <div className="warp-grid">
              {owned.map(c => (
                <button
                  key={c.id}
                  type="button"
                  className={`warp-tile r${c.r}${team.includes(c.id) ? ' picked' : ''}`}
                  onClick={() => addToTeam(c.id)}
                  aria-label={`Add ${c.n}`}
                >
                  <img src={iconUrl(c.icon)} alt="" loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
          ) : <span className="warp-empty-note">Warp to recruit</span>}
        </div>
      </div>
    )
  }

  if (view === 'roster') {
    const zoomed = zoom != null ? byId[zoom] : null
    return (
      <div className="warp">
        <div className="warp-top">
          <span>Roster {Object.keys(st.eidolons).length}/{pool?.length ?? 0}</span>
          <button className="warp-ghost" type="button" onClick={() => { setView('main'); setZoom(null) }}>Back</button>
        </div>
        <div className="warp-roster">
          {[5, 4].map(r => {
            const own = c => c.id in st.eidolons
            const list = (pool ?? []).filter(c => c.r === r).sort((a, b) =>
              own(b) - own(a) || (st.eidolons[b.id] ?? -1) - (st.eidolons[a.id] ?? -1) || a.n.localeCompare(b.n))
            return (
              <section key={r} className={`warp-sec r${r}`}>
                <div className="warp-sec-h">{r}★ {list.filter(own).length}/{list.length}</div>
                <div className="warp-grid">
                  {list.map(c => {
                    const e = st.eidolons[c.id]
                    return (
                      <button
                        key={c.id}
                        type="button"
                        className={`warp-tile${e == null ? ' locked' : ''}`}
                        onClick={() => setZoom(c.id)}
                        aria-label={e == null ? `${c.n}, not recruited` : `${c.n} E${e}`}
                      >
                        <img src={iconUrl(c.icon)} alt="" loading="lazy" decoding="async" />
                        {e != null && <b className={e === MAX_E ? 'max' : ''}>E{e}</b>}
                      </button>
                    )
                  })}
                </div>
              </section>
            )
          })}
        </div>
        {zoomed && (
          <button
            type="button"
            className={`warp-zoom r${zoomed.r}${zoomed.id in st.eidolons ? '' : ' locked'}`}
            onClick={() => setZoom(null)}
            aria-label="Close"
          >
            <div className="warp-big"><img src={iconUrl(zoomed.icon)} alt={zoomed.n} /></div>
            <div className="warp-zname">{zoomed.n}</div>
            <div className="warp-zmeta">
              <span className="warp-stars">{'★'.repeat(zoomed.r)}</span>
              {zoomed.id in st.eidolons ? (
                <>
                  <span className="warp-pips">
                    {[1, 2, 3, 4, 5, 6].map(k => <i key={k} className={k <= st.eidolons[zoomed.id] ? 'on' : ''} />)}
                  </span>
                  E{st.eidolons[zoomed.id]}
                </>
              ) : 'Not recruited'}
            </div>
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="warp">
      {reveal > 0 && last && <div key={reveal} className={`warp-flash r${last.r}`} />}
      <div className="warp-top">
        <span><Coin /> {coins}</span>
        <span>{st.pity} since last 5★</span>
      </div>
      <div className="warp-main">
        <div key={reveal} className={`warp-portrait${last ? ` r${last.r}` : ''}${reveal ? ' pop' : ''}`}>
          {last ? <img src={iconUrl(last.icon)} alt={last.n} /> : <span className="warp-empty">✦</span>}
        </div>
        <div className="warp-info">
          <div className="warp-name">{last ? last.n : error && !pool ? 'Can’t load characters' : 'No warps yet'}</div>
          <div className={`warp-meta${last ? ` r${last.r}` : ''}`}>
            {last ? (
              <>
                <span className="warp-stars">{'★'.repeat(last.r)}</span> · E{st.eidolons[last.id]}
                {st.traded && <span className="warp-trade"> · 4★ set trade</span>}
                {st.lastRefund && <span className="warp-refund"> · +{REFUND} <Coin /></span>}
              </>
            ) : <>{COST} <Coin /> per warp</>}
          </div>
          <div className="warp-actions">
            <button className="warp-btn" type="button" onClick={warp} disabled={!pool || broke}>
              {broke ? `Need ${COST}` : `Warp ${COST}`}
            </button>
            <button className="warp-ghost" type="button" onClick={() => setView('roster')} disabled={!pool}>Roster</button>
            <button className="warp-ghost" type="button" onClick={() => setView('team')} disabled={!pool}>Team</button>
          </div>
        </div>
      </div>
    </div>
  )
}
