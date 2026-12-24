import { itemLine, type Prescription } from '../../domain/rx'
import { formatLocalPhone } from '../../lib/format'
import type { Clinic } from '../../domain/types'
import { doctorByName, doctorCredentials, regNoLine } from '../../domain/doctors'

function longDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** The prescription as printed: clinic heading, patient, ℞ list, advice, review date. */
export function RxView({ clinic, rx, patientLine }: { clinic: Clinic; rx: Prescription; patientLine: string }) {
  const doctor = doctorByName(clinic, rx.doctorName)
  const creds = doctor ? doctorCredentials(doctor) : ''
  const reg = doctor ? regNoLine(doctor) : ''
  return (
    <article className="rounded-lg border border-stone-200 bg-white p-5 print:border-0 print:p-0" aria-label="Prescription">
      <header className="border-b border-stone-300 pb-3">
        <p className="text-lg font-semibold">{clinic.name}</p>
        <p className="text-sm">
          {rx.doctorName}
          {creds && <span className="text-stone-700">, {creds}</span>}
        </p>
        {reg && <p className="text-xs text-stone-700">{reg}</p>}
        {(clinic.address || clinic.phone) && (
          <p className="text-xs text-stone-600">
            {[clinic.address, clinic.phone ? formatLocalPhone(clinic.phone) : ''].filter(Boolean).join(' · ')}
          </p>
        )}
      </header>
      <div className="flex flex-wrap justify-between gap-2 border-b border-stone-200 py-3 text-sm">
        <p>
          <span className="font-semibold">{rx.patientName}</span>
          {patientLine && <span className="text-stone-600"> · {patientLine}</span>}
          <span className="text-stone-600"> · {rx.patientCode}</span>
        </p>
        <p className="text-stone-600">{longDate(rx.date)}</p>
      </div>
      <p className="mt-3 font-serif text-2xl leading-none" aria-hidden>
        ℞
      </p>
      <ol className="mt-2 space-y-2">
        {rx.items.map((i, n) => (
          <li key={n} className="flex gap-3 text-sm">
            <span className="w-5 shrink-0 text-stone-600 tabular-nums">{n + 1}.</span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{i.name}</p>
              <p className="text-stone-700">{itemLine(i)}</p>
            </div>
            {i.qty > 0 && <span className="shrink-0 text-stone-600 tabular-nums">× {i.qty}</span>}
          </li>
        ))}
      </ol>
      {rx.advice && (
        <div className="mt-4 text-sm">
          <p className="font-semibold">Advice</p>
          <p className="whitespace-pre-line text-stone-700">{rx.advice}</p>
        </div>
      )}
      {rx.followUp && (
        <p className="mt-4 text-sm">
          <span className="font-semibold">Review visit:</span> {longDate(rx.followUp)}
        </p>
      )}
      <div className="mt-10 text-right text-sm text-stone-600">
        <p>{rx.doctorName}</p>
        {reg && <p className="text-xs">{reg}</p>}
      </div>
      {rx.createdByName && rx.createdByName !== rx.doctorName && (
        <p className="mt-3 text-xs text-stone-600 print:hidden">
          Entered by {rx.createdByName} for {rx.doctorName}
          {rx.updatedByName && rx.updatedByName !== rx.createdByName ? `, changed by ${rx.updatedByName}` : ''}
        </p>
      )}
    </article>
  )
}
