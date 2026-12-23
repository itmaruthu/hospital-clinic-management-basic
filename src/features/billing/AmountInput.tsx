import { useId, type InputHTMLAttributes } from 'react'

/** ₹-prefixed amount box; digits and one decimal point only. */
export function AmountInput({
  label,
  hideLabel,
  error,
  value,
  onValue,
  className = '',
  ...rest
}: { label: string; hideLabel?: boolean; error?: string; value: string; onValue: (v: string) => void } & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1 block text-sm font-medium text-stone-700'}>
        {label}
      </label>
      <div className="flex">
        <span className="inline-flex items-center rounded-l-lg border border-r-0 border-stone-300 bg-stone-50 px-2.5 text-stone-600">₹</span>
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          onChange={(e) => onValue(e.target.value.replace(/[^\d.]/g, ''))}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          className={`min-h-11 w-full min-w-0 rounded-r-lg border px-2.5 text-right text-base tabular-nums outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 ${error ? 'border-red-400' : 'border-stone-300'}`}
          {...rest}
        />
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-1 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}
