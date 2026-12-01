import { useState } from 'react'
import { PiggyBank } from 'lucide-react'
import { getCoins, addCoins } from '../utils/tabOpens'
import './BlackjackWidget.css'

const Coin = () => <PiggyBank size={12} strokeWidth={1.75} aria-label="coins" style={{ verticalAlign: '-2px' }} />

const BET = 10
const SUITS = ['♠', '♥', '♦', '♣']
const VALUES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']

function newDeck() {
  const deck = SUITS.flatMap(s => VALUES.map(v => ({ s, v })))
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[deck[i], deck[j]] = [deck[j], deck[i]]
  }
  return deck
}

function cardScore(card) {
  if (['J', 'Q', 'K'].includes(card.v)) return 10
  if (card.v === 'A') return 11
  return parseInt(card.v)
}

function total(hand) {
  let sum = hand.reduce((t, c) => t + cardScore(c), 0)
  let aces = hand.filter(c => c.v === 'A').length
  while (sum > 21 && aces-- > 0) sum -= 10
  return sum
}

function Card({ card, hidden }) {
  const red = card?.s === '♥' || card?.s === '♦'
  return (
    <div className={`bj-card${hidden ? ' bj-card--hidden' : ''}${red ? ' bj-card--red' : ''}`}>
      {hidden ? '?' : <><span>{card.v}</span><span>{card.s}</span></>}
    </div>
  )
}

// Cards overlap once the hand grows, so a hand never wraps or overflows the cell
function Hand({ cards, hideFirst }) {
  const overlap = cards.length > 5 ? -14 : 3
  return (
    <div style={{ display: 'flex' }}>
      {cards.map((c, i) => (
        <div key={i} style={{ marginLeft: i === 0 ? 0 : overlap }}>
          <Card card={c} hidden={hideFirst && i === 0} />
        </div>
      ))}
    </div>
  )
}

export default function BlackjackWidget() {
  const [deck, setDeck] = useState([])
  const [player, setPlayer] = useState([])
  const [dealer, setDealer] = useState([])
  const [phase, setPhase] = useState('idle') // idle | playing | done
  const [result, setResult] = useState(null)
  const [stats, setStats] = useState({ w: 0, l: 0, p: 0 })
  const [coins, setCoins] = useState(getCoins)
  const [stake, setStake] = useState(0)

  // Stake is taken up front, so closing the tab mid-hand forfeits it
  const pay = (r, s) => {
    const payout = { win: 2 * s, blackjack: 2 * s, push: s }[r] || 0
    if (payout) setCoins(addCoins(payout))
  }

  const deal = () => {
    if (coins < BET) return
    setCoins(addCoins(-BET))
    setStake(BET)
    const d = newDeck()
    const p = [d.pop(), d.pop()]
    const dl = [d.pop(), d.pop()]

    setDeck(d)
    setPlayer(p)
    setDealer(dl)
    setResult(null)

    if (total(p) === 21) {
      const r = total(dl) === 21 ? 'push' : 'blackjack'
      setResult(r)
      setPhase('done')
      pay(r, BET)
      setStats(s => ({ ...s, w: r === 'blackjack' ? s.w + 1 : s.w, p: r === 'push' ? s.p + 1 : s.p }))
    } else {
      setPhase('playing')
    }
  }

  const hit = () => {
    const d = [...deck]
    const p = [...player, d.pop()]
    setDeck(d)
    setPlayer(p)
    if (total(p) > 21) {
      setResult('bust')
      setPhase('done')
      setStats(s => ({ ...s, l: s.l + 1 }))
    }
  }

  // Double the stake, take exactly one card, then stand
  const double = () => {
    const d = [...deck]
    const p = [...player, d.pop()]
    const s = stake * 2
    setCoins(addCoins(-stake))
    setStake(s)
    setPlayer(p)
    setDeck(d)
    if (total(p) > 21) {
      setResult('bust')
      setPhase('done')
      setStats(st => ({ ...st, l: st.l + 1 }))
    } else {
      stand(p, d, s)
    }
  }

  const stand = (hand = player, d = [...deck], s = stake) => {
    let dl = [...dealer]
    while (total(dl) < 17) dl.push(d.pop())
    setDealer(dl)
    setDeck(d)

    const pt = total(hand)
    const dt = total(dl)
    const r = dt > 21 || pt > dt ? 'win' : pt === dt ? 'push' : 'lose'
    setResult(r)
    setPhase('done')
    pay(r, s)
    setStats(s => ({
      w: r === 'win' ? s.w + 1 : s.w,
      l: r === 'lose' ? s.l + 1 : s.l,
      p: r === 'push' ? s.p + 1 : s.p,
    }))
  }

  const resultLabel = {
    win: 'You win',
    lose: 'Dealer wins',
    push: 'Push',
    blackjack: 'Blackjack',
    bust: 'Bust',
  }[result]

  const resultColor = result === 'push' || ['win', 'blackjack'].includes(result)
    ? 'var(--text-primary)'
    : 'var(--danger)'

  const showDealerFull = phase === 'done'

  return (
    <div className="bj">
      <div className="bj-tally"><Coin /> {coins} · {stats.w}W {stats.l}L {stats.p}P</div>

      {phase !== 'idle' && (
        <div>
          <div className="bj-label">Dealer{showDealerFull ? ` · ${total(dealer)}` : ''}</div>
          <Hand cards={dealer} hideFirst={!showDealerFull} />
        </div>
      )}

      {phase !== 'idle' && (
        <div style={{ flex: 1, minHeight: 0 }}>
          <div className="bj-label bj-label-row">
            You · {total(player)}
            {result && <span className="bj-result" style={{ color: resultColor }}>{resultLabel}</span>}
          </div>
          <Hand cards={player} />
        </div>
      )}

      {phase === 'idle' && <div className="bj-idle">Press deal to play</div>}

      <div className="bj-controls">
        {phase === 'playing' ? (
          <>
            <button className="bj-btn bj-btn--accent" onClick={hit}>Hit</button>
            <button className="bj-btn" onClick={() => stand()}>Stand</button>
            {player.length === 2 && (
              <button className="bj-btn" onClick={double} disabled={coins < stake}>Double</button>
            )}
          </>
        ) : (
          <button className="bj-btn bj-btn--accent" onClick={deal} disabled={coins < BET}>
            {coins < BET ? 'Need' : 'Deal'} {BET} <Coin />
          </button>
        )}
      </div>
    </div>
  )
}
