import { useState } from 'react'
import { Button } from '../../ui/Button'

/** Inline "why?" box used before cancelling any money entry. */
export function ReasonPrompt({
  label,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: {
  label: string
  confirmLabel: string
  busy?: boolean
  onConfirm: (reason: string) => void
  onCancel: () => void
}) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  return (
    <div className="mt-2 rounded-lg bg-red-50 p-3 ring-1 ring-red-200">
      <label htmlFor="cancel-reason" className="mb-1 block text-sm font-medium text-red-900">
        {label}
      </label>
      <input
        id="cancel-reason"
        autoFocus
        maxLength={200}
        value={reason}
        placeholder="e.g. Wrong amount entered"
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        onChange={(e) => {
          setReason(e.target.value)
          if (e.target.value.trim()) setError('')
        }}
        className="min-h-11 w-full rounded-lg border border-red-200 bg-white px-3 text-base outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
      />
      {error && <p className="mt-1 text-sm text-red-800">{error}</p>}
      <div className="mt-2 flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Keep
        </Button>
        <Button
          variant="danger"
          busy={busy}
          onClick={() => (reason.trim() ? onConfirm(reason.trim()) : setError('Write a short reason; it is kept in the records.'))}
        >
          {confirmLabel}
        </Button>
      </div>
    </div>
  )
}
