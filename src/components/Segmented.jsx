// Segmented control with a sliding indicator (styles: .seg in index.css).
// options: [{ value, label }]. `block` stretches it to the container width.
export default function Segmented({ options, value, onChange, block = false, label, className = '' }) {
  const i = Math.max(0, options.findIndex((o) => o.value === value))
  return (
    <div
      className={`seg${block ? ' seg--block' : ''}${className ? ` ${className}` : ''}`}
      style={{ '--n': options.length, '--i': i }}
      role="group"
      aria-label={label}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className="seg-btn"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
