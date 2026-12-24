import { useState, type FormEvent } from 'react'
import { formatPaise } from '../../domain/billing'
import {
  CATEGORY_LABEL,
  EXPENSE_CATEGORIES,
  validateExpense,
  type ExpenseCategory,
  type ExpenseDraft,
  type ExpenseInput,
} from '../../domain/expenses'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { SelectField, TextField } from '../../ui/Field'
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
      <Card>
        <div className="space-y-4">
          <SelectField
            label="Spent on"
            value={draft.category ?? ''}
            onChange={(e) => set('category', (e.target.value || null) as ExpenseCategory | null)}
            error={err('category')}
            options={[
              { value: '', label: 'Choose the expense' },
              ...EXPENSE_CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] })),
            ]}
          />
          {draft.category === 'other' && (
            <TextField
              label="Details of the other expense"
              placeholder="e.g. Courier to lab, fire extinguisher refill"
              maxLength={200}
              autoFocus
              value={draft.note}
              onChange={(e) => set('note', e.target.value)}
              error={err('note')}
            />
          )}
        </div>
      </Card>

      <Card>
        <div className="space-y-4">
          <AmountInput label="Amount" value={draft.amount} onValue={(v) => set('amount', v)} error={err('amount')} />
          <ModePicker label="Paid by" value={draft.mode} onChange={(m) => set('mode', m)} />
          <TextField
            label="Date"
            type="date"
            max={today}
            value={draft.date}
            onChange={(e) => set('date', e.target.value)}
            error={err('date')}
          />
          <TextField
            label="Paid to (optional)"
            placeholder="Supplier, landlord, staff name"
            maxLength={80}
            value={draft.paidTo}
            onChange={(e) => set('paidTo', e.target.value)}
            error={err('paidTo')}
          />
          {draft.category !== 'other' && (
            <TextField
              label="Note (optional)"
              placeholder="e.g. Gloves and syringes, bill no. 2231"
              maxLength={200}
              value={draft.note}
              onChange={(e) => set('note', e.target.value)}
              error={err('note')}
            />
          )}
        </div>
      </Card>

      <Button type="submit" full busy={busy}>
        {value ? `Save expense · ${formatPaise(value.amount)}` : 'Save expense'}
      </Button>
    </form>
  )
}
