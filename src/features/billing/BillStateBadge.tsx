import { billState, due, formatPaise, type Bill } from '../../domain/billing'

const STYLE = {
  paid: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  partly_paid: 'bg-amber-50 text-amber-900 ring-amber-200',
  unpaid: 'bg-amber-50 text-amber-900 ring-amber-200',
  cancelled: 'bg-stone-100 text-stone-600 ring-stone-200',
}

export function BillStateBadge({ bill }: { bill: Pick<Bill, 'total' | 'paid' | 'status'> }) {
  const state = billState(bill)
  const text =
    state === 'paid' ? `Paid ${formatPaise(bill.paid)}` : state === 'cancelled' ? 'Bill cancelled' : `Due ${formatPaise(due(bill))}`
  return <span className={`inline-flex shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STYLE[state]}`}>{text}</span>
}
