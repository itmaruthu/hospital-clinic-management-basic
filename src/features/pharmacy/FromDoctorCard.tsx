import { Link } from 'react-router-dom'
import { itemLine, type Prescription } from '../../domain/rx'
import { Card } from '../../ui/Card'

/**
 * The doctor's prescriptions, sent to the pharmacy: what to give each patient,
 * and a button that fills the sale from the prescription.
 */
export function FromDoctorCard({ waiting }: { waiting: Prescription[] }) {
  if (waiting.length === 0) return null
  return (
    <Card title={`From the doctor (${waiting.length})`} className="mb-4">
      <p className="-mt-1 mb-2 text-sm text-stone-600">Prescriptions written today, waiting for medicines.</p>
      <ul className="divide-y divide-stone-100">
        {waiting.map((rx) => (
          <li key={rx.id} className="flex items-start justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="font-semibold">
                {rx.patientName} <span className="text-sm font-normal text-stone-600">· {rx.patientCode}</span>
              </p>
              <p className="text-xs text-stone-600">{rx.doctorName}</p>
              <ul className="mt-1 text-sm text-stone-700">
                {rx.items.map((i, n) => (
                  <li key={n}>
                    {i.name} · {itemLine(i)}
                    {i.qty > 0 && ` · × ${i.qty}`}
                  </li>
                ))}
              </ul>
            </div>
            <Link
              to={`/pharmacy/new?patient=${rx.patientId}&rx=${rx.visitId}`}
              className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
              aria-label={`Give medicines to ${rx.patientName}`}
            >
              Give medicines
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  )
}
