import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { CircleHelp, Backpack, Sparkles, Circle, PiggyBank } from 'lucide-react'
import Segmented from './Segmented'
import storage from '../storage'
import { MAX_DEX, gifUrl, pngUrl, rollEncounter, loadNames, displayName } from '../utils/pokemon'
import { addCoins } from '../utils/tabOpens'

const DAILY_BALLS = 10
const PARTY_MAX = 6
const GOLD = '#D9A400'
const MILESTONE_EVERY = 25
const MILESTONE_COINS = 50

// Highest tier wins; every MILESTONE_EVERY-th new Dex species adds a one-time bonus.
function catchCoins(wild, isNew, dexSize) {
  const base = wild.shiny ? 100 : wild.rare ? 25 : isNew ? 5 : 1
  return base + (isNew && dexSize % MILESTONE_EVERY === 0 ? MILESTONE_COINS : 0)
}

// Global keys — the collection is shared across widget instances on purpose
const K_DEX = 'safari-dex'
const K_PARTY = 'safari-party'
const K_BALLS = 'safari-balls'
const K_PITY = 'safari-pity'

function today() {
  return format(new Date(), 'yyyy-MM-dd')
}

function freshBalls() {
  const stored = storage.get(K_BALLS)
  return stored?.date === today() ? stored : { date: today(), balls: DAILY_BALLS }
}

// Walks a fallback chain: animated showdown gif → static png → non-shiny png
function Sprite({ id, shiny, animated, size, fluid = false }) {
  const urls = animated
    ? [gifUrl(id, shiny), pngUrl(id, shiny), pngUrl(id, false)]
    : shiny
      ? [pngUrl(id, true), pngUrl(id, false)]
      : [pngUrl(id, false)]
  const [i, setI] = useState(0)
  if (i >= urls.length) {
    return <CircleHelp size={size * 0.5} strokeWidth={1.75} aria-hidden style={{ color: 'var(--text-secondary)' }} />
  }
  return (
    <img
      src={urls[i]}
      onError={() => setI(i + 1)}
      alt=""
      style={{
        width: size, height: size, objectFit: 'contain',
        imageRendering: 'pixelated', display: 'block',
        // fluid: shrink to the free height on short tiles instead of overlapping text
        ...(fluid && { flexShrink: 1, minHeight: 0 }),
      }}
    />
  )
}

function btn(bg, color, flex) {
  return {
    flex: flex || undefined, background: bg, color,
    border: bg === 'transparent' ? '1px solid var(--border)' : '1px solid transparent',
    borderRadius: 'var(--radius-control)', height: 28, padding: '0 12px', fontSize: 13, fontWeight: 500,
    cursor: 'pointer',
  }
}

const Shiny = ({ size = 12, style }) => (
  <Sparkles size={size} strokeWidth={1.75} aria-label="Shiny" style={{ color: GOLD, ...style }} />
)

export default function SafariWidget() {
  const [dex, setDex] = useState(() => storage.get(K_DEX) ?? {})
  const [party, setParty] = useState(() => storage.get(K_PARTY) ?? [])
  const [pity, setPity] = useState(() => storage.get(K_PITY) ?? 0)
  const [balls, setBalls] = useState(freshBalls)
  const [wild, setWild] = useState(() => rollEncounter(storage.get(K_PITY) ?? 0))
  const [names, setNames] = useState(null)
  const [view, setView] = useState('safari')       // safari | dex | party
  const [phase, setPhase] = useState(() => (freshBalls().balls > 0 ? 'encounter' : 'noballs'))
  const [caughtOutcome, setCaughtOutcome] = useState('joined')  // joined | released
  const [earned, setEarned] = useState(0)
  const [dexSel, setDexSel] = useState(null)
  const [confirmIdx, setConfirmIdx] = useState(null)
  // Blocks double-spending a ball when Catch is clicked again before re-render
  const busyRef = useRef(false)

  const saveDex = next => { setDex(next); storage.set(K_DEX, next) }
  const saveParty = next => { setParty(next); storage.set(K_PARTY, next) }
  const savePity = next => { setPity(next); storage.set(K_PITY, next) }
  const saveBalls = next => { setBalls(next); storage.set(K_BALLS, next) }

  useEffect(() => {
    let alive = true
    loadNames().then(n => { if (alive) setNames(n) }).catch(() => {})
    return () => { alive = false }
  }, [])

  // Self-heal past midnight while sitting on the out-of-balls screen
  useEffect(() => {
    if (phase !== 'noballs') return
    const tick = setInterval(() => {
      const b = freshBalls()
      if (b.balls > 0) {
        saveBalls(b)
        setWild(rollEncounter(storage.get(K_PITY) ?? 0))
        setPhase('encounter')
      }
    }, 60000)
    return () => clearInterval(tick)
  }, [phase])

  const nextEncounter = () => {
    busyRef.current = false
    const b = freshBalls()
    if (b.date !== balls.date) saveBalls(b)
    if (b.balls <= 0) { setPhase('noballs'); return }
    setWild(rollEncounter(pity))
    setPhase('encounter')
  }

  const doCatch = () => {
    if (busyRef.current) return
    const b = freshBalls()
    if (b.balls <= 0) { setPhase('noballs'); return }
    busyRef.current = true
    saveBalls({ ...b, balls: b.balls - 1 })

    const key = String(wild.id)
    const prev = dex[key]
    saveDex({
      ...dex,
      [key]: {
        name: names?.[wild.id - 1] ?? prev?.name ?? null,
        shiny: Boolean(prev?.shiny || wild.shiny),
        count: (prev?.count || 0) + 1,
        firstCaughtAt: prev?.firstCaughtAt || new Date().toISOString(),
      },
    })
    savePity(wild.rare ? 0 : pity + 1)
    const coins = catchCoins(wild, !prev, Object.keys(dex).length + (prev ? 0 : 1))
    addCoins(coins)
    setEarned(coins)

    if (party.length < PARTY_MAX) {
      saveParty([...party, { id: wild.id, shiny: wild.shiny, caughtAt: new Date().toISOString() }])
      setCaughtOutcome('joined')
      setPhase('caught')
    } else {
      setPhase('choose')
    }
  }

  const swapInto = idx => {
    const next = [...party]
    next[idx] = { id: wild.id, shiny: wild.shiny, caughtAt: new Date().toISOString() }
    saveParty(next)
    setCaughtOutcome('joined')
    setPhase('caught')
  }

  const letGo = () => {
    setCaughtOutcome('released')
    setPhase('caught')
  }

  const releaseAt = idx => {
    saveParty(party.filter((_, i) => i !== idx))
    setConfirmIdx(null)
  }

  const wildName = displayName(wild.id, names, dex[String(wild.id)])
  const cancel = 'react-grid-layout-cancel'

  return (
    <div style={{
      width: '100%', height: '100%', borderRadius: 'inherit', boxSizing: 'border-box',
      background: 'var(--bg-card)', padding: '10px 12px', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', gap: 4,
      color: 'var(--text-primary)',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-secondary)' }}>
          Safari zone
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, color: 'var(--text-secondary)', fontVariantNumeric: 'tabular-nums' }}>
          <Circle size={12} strokeWidth={1.75} aria-hidden /> {balls.balls}/{DAILY_BALLS}
        </div>
      </div>

      {/* Body */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
        {view === 'safari' && phase === 'encounter' && (
          <>
            <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
              A wild <b style={{ color: wild.shiny ? GOLD : 'var(--text-primary)' }}>{wildName}</b> appeared!
              {wild.shiny && <> <Shiny style={{ verticalAlign: '-2px' }} /></>}
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
              <Sprite key={`${wild.id}-${wild.shiny}`} id={wild.id} shiny={wild.shiny} animated size={72} fluid />
              <div style={{ fontSize: 12, fontVariantNumeric: 'tabular-nums', color: 'var(--text-secondary)' }}>
                #{String(wild.id).padStart(4, '0')}
              </div>
            </div>
            <button className={cancel} onClick={doCatch} style={btn('var(--accent)', 'var(--accent-fg)')}>Catch</button>
          </>
        )}

        {view === 'safari' && phase === 'caught' && (
          <>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3 }}>
              <Sprite key={`${wild.id}-${wild.shiny}`} id={wild.id} shiny={wild.shiny} animated size={60} fluid />
              <div style={{ fontSize: 13, fontWeight: 600 }}>
                Gotcha! <span style={{ color: wild.shiny ? GOLD : 'inherit' }}>{wildName}</span> was caught!
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {caughtOutcome === 'joined' ? 'Added to your party' : 'Released back into the wild'}
                {' · +'}{earned} <PiggyBank size={12} strokeWidth={1.75} aria-label="coins" style={{ verticalAlign: '-2px' }} />
              </div>
            </div>
            <button className={cancel} onClick={nextEncounter} style={btn('var(--accent)', 'var(--accent-fg)')}>
              Next Pokémon
            </button>
          </>
        )}

        {view === 'safari' && phase === 'choose' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Sprite key={`${wild.id}-${wild.shiny}`} id={wild.id} shiny={wild.shiny} animated size={40} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>Party full!</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tap a member to swap out</div>
              </div>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
              {party.map((p, i) => (
                <button
                  key={i}
                  className={cancel}
                  onClick={() => swapInto(i)}
                  title={displayName(p.id, names, dex[String(p.id)])}
                  aria-label={displayName(p.id, names, dex[String(p.id)])}
                  style={{
                    background: 'transparent', border: '1px solid var(--border)', borderRadius: 8,
                    padding: 2, cursor: 'pointer',
                  }}
                >
                  <Sprite id={p.id} shiny={p.shiny} animated={false} size={30} />
                </button>
              ))}
            </div>
            <button className={cancel} onClick={letGo} style={btn('transparent', 'var(--text-primary)')}>
              Let {wildName} go
            </button>
          </>
        )}

        {view === 'safari' && phase === 'noballs' && (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, color: 'var(--text-secondary)' }}>
            <Backpack size={16} strokeWidth={1.75} aria-hidden />
            <div style={{ fontSize: 13 }}>Out of Safari Balls</div>
            <div style={{ fontSize: 12 }}>Come back tomorrow, {DAILY_BALLS} more at midnight</div>
          </div>
        )}

        {view === 'dex' && (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 3 }}>
              Caught <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
                {Object.keys(dex).length} / {MAX_DEX}
              </span>
            </div>
            {Object.keys(dex).length === 0 ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
                Nothing caught yet
              </div>
            ) : (
              <div
                className={cancel}
                style={{
                  flex: 1, minHeight: 0, overflowY: 'auto',
                  display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(34px, 1fr))', gap: 3,
                  alignContent: 'start',
                }}
              >
                {Object.keys(dex).map(Number).sort((a, b) => a - b).map(id => {
                  const inParty = party.some(p => p.id === id)
                  return (
                    <button
                      key={id}
                      className={cancel}
                      onClick={() => setDexSel(dexSel === id ? null : id)}
                      aria-label={displayName(id, names, dex[String(id)])}
                      style={{
                        position: 'relative', background: 'transparent', cursor: 'pointer',
                        border: inParty ? '1.5px solid var(--text-primary)' : '1px solid var(--border)',
                        borderRadius: 7, padding: 1,
                      }}
                    >
                      <Sprite id={id} shiny={false} animated={false} size={28} />
                      {dex[String(id)].shiny && (
                        <Shiny size={10} style={{ position: 'absolute', top: -2, right: 0 }} />
                      )}
                    </button>
                  )
                })}
              </div>
            )}
            {dexSel && dex[String(dexSel)] && (
              <div style={{ fontSize: 12, textAlign: 'center', color: 'var(--text-secondary)', paddingTop: 2 }}>
                <b style={{ color: 'var(--text-primary)' }}>{displayName(dexSel, names, dex[String(dexSel)])}</b>
                {' '}· caught ×{dex[String(dexSel)].count}
                {dex[String(dexSel)].shiny && <span style={{ color: GOLD }}> · shiny</span>}
              </div>
            )}
          </>
        )}

        {view === 'party' && (
          <>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 3 }}>
              Your party <span style={{ fontVariantNumeric: 'tabular-nums', color: 'var(--text-primary)' }}>
                {party.length}/{PARTY_MAX}
              </span>
            </div>
            <div style={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              {Array.from({ length: PARTY_MAX }, (_, i) => {
                const p = party[i]
                if (!p) {
                  return (
                    <div key={i} style={{
                      width: 40, height: 40, borderRadius: 8,
                      border: '1px dashed var(--border)',
                    }} />
                  )
                }
                return (
                  <button
                    key={i}
                    className={cancel}
                    onClick={() => setConfirmIdx(confirmIdx === i ? null : i)}
                    title={displayName(p.id, names, dex[String(p.id)])}
                    aria-label={displayName(p.id, names, dex[String(p.id)])}
                    style={{
                      position: 'relative', width: 44, height: 44, borderRadius: 8,
                      background: 'transparent', cursor: 'pointer',
                      border: confirmIdx === i ? '1.5px solid var(--danger)' : '1px solid var(--border)',
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}
                  >
                    <Sprite id={p.id} shiny={p.shiny} animated size={36} />
                    {p.shiny && (
                      <Shiny size={12} style={{ position: 'absolute', top: -1, right: 1 }} />
                    )}
                  </button>
                )
              })}
            </div>
            {confirmIdx !== null && party[confirmIdx] ? (
              <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)', flex: 1 }}>
                  Release {displayName(party[confirmIdx].id, names, dex[String(party[confirmIdx].id)])}?
                </span>
                <button className={cancel} onClick={() => releaseAt(confirmIdx)} style={btn('var(--danger)', 'var(--text-inverse)')}>Release</button>
                <button className={cancel} onClick={() => setConfirmIdx(null)} style={btn('transparent', 'var(--text-primary)')}>Keep</button>
              </div>
            ) : (
              <div style={{ fontSize: 12, textAlign: 'center', color: 'var(--text-secondary)', }}>
                {party.length > 0 ? 'Tap a Pokémon to release it' : 'Catch Pokémon to fill your party'}
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom nav */}
      <div className={cancel} style={{ borderTop: '1px solid var(--border)', paddingTop: 6 }}>
        <Segmented
          block
          label="Safari view"
          value={view}
          onChange={v => { setView(v); if (v === 'dex') setDexSel(null); if (v === 'party') setConfirmIdx(null) }}
          options={[{ value: 'safari', label: 'Safari' }, { value: 'dex', label: 'Dex' }, { value: 'party', label: 'Party' }]}
        />
      </div>
    </div>
  )
}
