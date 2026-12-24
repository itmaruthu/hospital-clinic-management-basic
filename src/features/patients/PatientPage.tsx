import { Link, useLocation, useParams } from 'react-router-dom'
import { formatAge, GENDER_LABEL } from '../../domain/patients'
import { formatLocalPhone } from '../../lib/format'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { PatientBills } from '../billing/PatientBills'
import { PatientVisits } from '../queue/PatientVisits'
import { usePatient } from './usePatient'
import { useFeatures } from '../plan/useFeatures'
import { RxHistory } from '../rx/RxHistory'
import { PatientLab } from '../lab/PatientLab'
import { usePatientRx } from '../rx/useRx'

export function PatientPage() {
  const { id } = useParams()
  const { clinic } = useClinic()
  const location = useLocation()
  const patient = usePatient(clinic.id, id)
  const { plus } = useFeatures()
  const rxList = usePatientRx(id, plus)
  const flash = location.state as { registered?: string; queued?: boolean; saved?: boolean } | null

  if (patient === undefined) return <LoadingScreen />
  if (patient === null) {
    return (
      <div className="py-16 text-center">
        <p className="text-lg font-semibold">Patient not found</p>
        <Link to="/patients" className="mt-3 inline-block text-brand-700 underline">
          Back to patients
        </Link>
      </div>
    )
  }

  const rows: [string, string][] = [
    ['Mobile', patient.phone ? `+91 ${formatLocalPhone(patient.phone)}` : 'Not given'],
    ['Age', formatAge(patient.dob) || 'Not given'],
    ['Gender', patient.gender ? GENDER_LABEL[patient.gender] : 'Not given'],
    ['Address', patient.address || 'Not given'],
    [
      'Registered',
      patient.createdAt
        ? patient.createdAt.toDate().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
        : 'Just now',
    ],
  ]

  return (
    <div className="max-w-2xl">
      <Link to="/patients" className="mb-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        ‹ Patients
      </Link>

      {flash?.registered && (
        <div className="mb-4">
          <Notice tone="success">
            Registered as <strong>{flash.registered}</strong>.{flash.queued ? ' Saved on this device; will sync when online.' : ''}
          </Notice>
        </div>
      )}
      {flash?.saved && (
        <div className="mb-4">
          <Notice tone="success">Changes saved.</Notice>
        </div>
      )}

      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold break-words md:text-2xl">{patient.name}</h1>
          <p className="mt-0.5 text-sm text-stone-600">{patient.code}</p>
        </div>
        <Link
          to={`/patients/${patient.id}/edit`}
          className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-white px-4 text-sm font-semibold text-stone-800 ring-1 ring-stone-300 hover:bg-stone-50"
        >
          Edit
        </Link>
      </div>

      <Card className="mb-4">
        <dl className="divide-y divide-stone-100">
          {rows.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[7rem_1fr] gap-3 py-2.5 text-sm">
              <dt className="text-stone-600">{label}</dt>
              <dd className={value === 'Not given' ? 'text-stone-600' : ''}>{value}</dd>
            </div>
          ))}
        </dl>
      </Card>

      {plus && <RxHistory list={rxList ?? []} empty={rxList === undefined ? 'Loading…' : undefined} />}

      <PatientLab patientId={patient.id} />
      <PatientBills patientId={patient.id} />

      <PatientVisits patient={patient} />
    </div>
  )
}
