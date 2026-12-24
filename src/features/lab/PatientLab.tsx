import { Link } from 'react-router-dom'
import { STATUS_LABEL } from '../../domain/lab'
import { Card } from '../../ui/Card'
import { useLabOn, usePatientLabOrders } from './useLab'

/** A patient's lab orders, newest first, with a button to order more. */
export function PatientLab({ patientId }: { patientId: string }) {
  const labOn = useLabOn()
  const orders = usePatientLabOrders(patientId, labOn)
  if (!labOn) return null
  return (
    <Card
      title="Lab tests"
      action={
        <Link
          to={`/lab/new?patient=${patientId}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline"
        >
          Order tests
        </Link>
      }
    >
      {orders === undefined ? (
        <p className="text-sm text-stone-600">Loading…</p>
      ) : orders.length === 0 ? (
        <p className="text-sm text-stone-600">No lab tests yet.</p>
      ) : (
        <ul className="-my-2 divide-y divide-stone-100">
          {orders.map((o) => (
            <li key={o.id}>
              <Link to={`/lab/${o.id}`} className="flex items-center gap-3 py-2 hover:bg-stone-50">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{o.confidential ? 'Confidential test' : o.tests.map((t) => t.name).join(', ')}</p>
                  <p className="text-sm text-stone-600">
                    {o.orderNo} · {o.date.split('-').reverse().join('/')}
                  </p>
                </div>
                <span className={`shrink-0 text-sm ${o.status === 'cancelled' ? 'text-red-700' : 'text-stone-700'}`}>
                  {STATUS_LABEL[o.status]}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
