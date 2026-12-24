import { formatPaise } from '../../domain/billing'
import { byDoctor, MAIN_DOCTOR } from '../../domain/doctors'
import type { Bill, Payment } from '../../domain/billing'
import type { Visit } from '../../domain/visits'
import { Card } from '../../ui/Card'
import { useClinic } from '../auth/AuthContext'

/** Patients and OP money per doctor (Pro, clinics with more than one doctor). */
export function DoctorsCard({ visits, bills, payments, from, to }: { visits: Visit[]; bills: Bill[]; payments: Payment[]; from: string; to: string }) {
  const { clinic } = useClinic()
  const rows = byDoctor(clinic.doctors ?? [], clinic.doctorName, visits, bills, payments, from, to)
  if (rows.length < 2 && !(clinic.doctors ?? []).some((d) => d.active)) return null
  return (
    <Card title="By doctor" className="mb-4">
      <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5" tabIndex={0} role="region" aria-label="By doctor table">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-stone-200 text-left text-xs text-stone-600">
              <th scope="col" className="py-2 pr-3 font-medium">Doctor</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">Patients</th>
              <th scope="col" className="py-2 pr-3 text-right font-medium">OP billed</th>
              <th scope="col" className="py-2 text-right font-medium">OP collected</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row" className="py-2 pr-3 text-left font-medium">
                  {r.name}
                  {r.id === MAIN_DOCTOR && <span className="block text-xs font-normal text-stone-600">Main doctor</span>}
                </th>
                <td className="py-2 pr-3 text-right tabular-nums">{r.tokens}</td>
                <td className="py-2 pr-3 text-right tabular-nums">{formatPaise(r.billed)}</td>
                <td className="py-2 text-right tabular-nums">{formatPaise(r.collected)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
