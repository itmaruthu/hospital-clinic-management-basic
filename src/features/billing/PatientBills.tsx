import { Link } from 'react-router-dom'
import { due, formatPaise } from '../../domain/billing'
import { Card } from '../../ui/Card'
import { BillStateBadge } from './BillStateBadge'
import { usePatientBills } from './useBilling'

/** A patient's bills, newest first, with the total still due. */
export function PatientBills({ patientId }: { patientId: string }) {
  const bills = usePatientBills(patientId)
  const owed = (bills ?? []).filter((b) => b.status === 'active').reduce((sum, b) => sum + due(b), 0)

  return (
    <Card className="mb-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="font-semibold">Bills</h2>
        <div className="flex items-center gap-3">
          {owed > 0 && <span className="text-sm font-semibold text-amber-800">Total due {formatPaise(owed)}</span>}
          <Link to={`/pharmacy/new?patient=${patientId}`} className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
            + Pharmacy sale
          </Link>
        </div>
      </div>
      {bills === undefined ? (
        <p className="py-2 text-sm text-slate-500">Loading…</p>
      ) : bills.length === 0 ? (
        <p className="py-2 text-sm text-slate-500">No bills yet. Bill a visit from the Today screen.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {bills.map((b) => (
            <li key={b.id}>
              <Link to={`/bills/${b.id}`} className="flex min-h-12 items-center gap-3 py-2 text-sm hover:bg-slate-50">
                <span className="font-medium">{b.billNo}</span>
                <span className="text-slate-500">{b.date}</span>
                <span className="ml-auto tabular-nums">{formatPaise(b.total)}</span>
                <BillStateBadge bill={b} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
