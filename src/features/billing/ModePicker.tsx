import { MODE_LABEL, PAYMENT_MODES, type PaymentMode } from '../../domain/billing'

export function ModePicker({ value, onChange, label = 'Payment mode' }: { value: PaymentMode; onChange: (m: PaymentMode) => void; label?: string }) {
  return (
    <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={label}>
      {PAYMENT_MODES.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={value === m}
          onClick={() => onChange(m)}
          className={`min-h-11 rounded-lg text-sm font-semibold ring-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
            value === m ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'
          }`}
        >
          {MODE_LABEL[m]}
        </button>
      ))}
    </div>
  )
}
