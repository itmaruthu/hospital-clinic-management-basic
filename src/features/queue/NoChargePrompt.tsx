import { useId, useState } from 'react'
import { Button } from '../../ui/Button'

const QUICK = ['Free review visit', 'Staff or family', 'Charity', 'Doctor said no charge']

/** Asks why a visit is free before marking it; the reason shows in the day close. */
export function NoChargePrompt({
  patientName,
  onConfirm,
  onCancel,
}: {
  patientName: string
  onConfirm: (reason: string) => void
  onCancel: () => void
}) {
  const id = useId()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  return (
    <div className="mt-2 w-full rounded-lg bg-stone-50 p-3 ring-1 ring-stone-200">
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        Why is there no charge for {patientName}?
      </label>
      <div className="mb-2 flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            aria-pressed={reason === q}
            onClick={() => {
              setReason(q)
              setError('')
            }}
            className={`min-h-11 rounded-full px-3 text-sm ring-1 ${reason === q ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-800 ring-stone-300'}`}
          >
            {q}
          </button>
        ))}
      </div>
      <input
        id={id}
        maxLength={120}
        value={reason}
        placeholder="Or write the reason"
        aria-invalid={!!error || undefined}
        aria-describedby={error ? `${id}-err` : undefined}
        onChange={(e) => {
          setReason(e.target.value)
          if (e.target.value.trim()) setError('')
        }}
        className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
      />
      {error && (
        <p id={`${id}-err`} className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Back
        </Button>
        <Button onClick={() => (reason.trim() ? onConfirm(reason.trim()) : setError('Choose or write why there is no charge.'))}>
          Mark no charge
        </Button>
      </div>
    </div>
  )
}
