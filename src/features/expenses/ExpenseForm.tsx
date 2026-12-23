import { useState, type FormEvent } from 'react'
import { formatPaise } from '../../domain/billing'
import { CATEGORY_LABEL, EXPENSE_CATEGORIES, validateExpense, type ExpenseDraft, type ExpenseInput } from '../../domain/expenses'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/Field'
import { AmountInput } from '../billing/AmountInput'
import { ModePicker } from '../billing/ModePicker'

export function ExpenseForm({ today, busy, onSave }: { today: string; busy?: boolean; onSave: (e: ExpenseInput) => void }) {
  const [draft, setDraft] = useState<ExpenseDraft>({ date: today, category: null, amount: '', mode: 'cash', paidTo: '', note: '' })
  const [submitted, setSubmitted] = useState(false)
  const { value, errors } = validateExpense(draft, today)
  const err = (k: keyof ExpenseDraft) => (submitted ? errors[k] : undefined)
  const set = <K extends keyof ExpenseDraft>(k: K, v: ExpenseDraft[K]) => setDraft((d) => ({ ...d, [k]: v }))

  function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    if (value) onSave(value)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <Card title="Spent on">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Category">
          {EXPENSE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={draft.category === c}
              onClick={() => set('category', c)}
              className={`min-h-11 rounded-full px-3 text-sm font-medium ring-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                draft.category === c ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'
              }`}
            >
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        {err('category') && <p className="mt-2 text-sm text-red-700">{err('category')}</p>}
      </Card>

      <Card>
        <div className="space-y-4">
          <AmountInput label="Amount" value={draft.amount} onValue={(v) => set('amount', v)} error={err('amount')} />
          <ModePicker label="Paid by" value={draft.mode} onChange={(m) => set('mode', m)} />
          <TextField label="Date" type="date" max={today} value={draft.date} onChange={(e) => set('date', e.target.value)} error={err('date')} />
          <TextField
            label="Paid to (optional)"
            placeholder="Supplier, landlord, staff name"
            maxLength={80}
            value={draft.paidTo}
            onChange={(e) => set('paidTo', e.target.value)}
            error={err('paidTo')}
          />
          <TextField
            label={draft.category === 'other' ? 'What was it for?' : 'Note (optional)'}
            placeholder="e.g. Gloves and syringes, bill no. 2231"
            maxLength={200}
            value={draft.note}
            onChange={(e) => set('note', e.target.value)}
            error={err('note')}
          />
        </div>
      </Card>

      <Button type="submit" full busy={busy}>
        {value ? `Save expense · ${formatPaise(value.amount)}` : 'Save expense'}
      </Button>
    </form>
  )
}
