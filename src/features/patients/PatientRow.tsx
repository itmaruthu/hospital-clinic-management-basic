import { Link } from 'react-router-dom'
import { patientSummary } from '../../domain/patients'
import type { Patient } from '../../domain/types'
import { formatLocalPhone } from '../../lib/format'

export function PatientRow({ patient, to }: { patient: Patient; to?: string }) {
  const summary = patientSummary(patient)
  return (
    <li data-kbd-item tabIndex={-1}>
      <Link
        to={to ?? `/patients/${patient.id}`}
        className="flex items-center gap-3 px-1 py-3 hover:bg-stone-50 focus-visible:bg-stone-50 md:px-2"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">
            {patient.name}
            {summary && (
              <>
                {' '}
                <span className="ml-1 text-sm font-normal text-stone-600">{summary}</span>
              </>
            )}
          </p>
          <p className="truncate text-sm text-stone-600">
            {[patient.phone ? formatLocalPhone(patient.phone) : 'No phone', patient.address].filter(Boolean).join(' · ')}
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-stone-100 px-2 py-1 text-xs font-semibold text-stone-600 tabular-nums">{patient.code}</span>
      </Link>
    </li>
  )
}
