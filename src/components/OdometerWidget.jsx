import { useState, useEffect } from 'react'
import { PiggyBank } from 'lucide-react'
import { getCoins } from '../utils/tabOpens'
import './OdometerWidget.css'

const MIN_DIGITS = 6

export default function OdometerWidget() {
  const [count, setCount] = useState(getCoins)
  useEffect(() => {
    const sync = () => setCount(getCoins())
    window.addEventListener('coins-change', sync)
    return () => window.removeEventListener('coins-change', sync)
  }, [])
  const str = String(count)
  const digits = str.padStart(Math.max(MIN_DIGITS, str.length), '0').split('')
  const firstSignificant = digits.length - str.length

  return (
    <div className="odometer-widget" title="+1 per new tab, spent in Blackjack and Warp">
      <div className="odometer-digits">
        {digits.map((d, i) => (
          <span
            key={i}
            className={`odometer-digit${i < firstSignificant && count > 0 ? ' odometer-digit--dim' : i < digits.length - 1 && count === 0 ? ' odometer-digit--dim' : ''}`}
          >
            {d}
          </span>
        ))}
      </div>
      <p className="odometer-label"><PiggyBank size={14} strokeWidth={1.75} aria-label="coins" /></p>
    </div>
  )
}
