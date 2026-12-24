import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { updatePatient } from '../../data/patientRepo'
import { ageFromDob, type PatientInput } from '../../domain/patients'
import type { Patient } from '../../domain/types'
import { db } from '../../lib/firebase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { FamilyOnNumber } from './FamilyOnNumber'
import { PatientForm } from './PatientForm'
import { usePatient } from './usePatient'

function toInput(p: Patient): PatientInput {
  const age = p.dob ? ageFromDob(p.dob) : null
  return {
    name: p.name,
    phone: p.phone,
    address: p.address,
    gender: p.gender,
    ageYears: age ? String(age.years) : '',
    ageMonths: age && age.years < 5 && age.months ? String(age.months) : '',
  }
}

export function EditPatientPage() {
  const { id } = useParams()
  const { clinic, actor } = useClinic()
  const patient = usePatient(clinic.id, id)
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (patient === undefined) return <LoadingScreen />
  if (patient === null) {
    return (
      <p className="py-16 text-center">
        Patient not found.{' '}
        <Link to="/patients" className="text-brand-700 underline">
          Back to patients
        </Link>
      </p>
    )
  }

  async function save(input: PatientInput, ageChanged: boolean) {
    if (!db || !patient) return
    setBusy(true)
    setError('')
    try {
      await runWrite(updatePatient(db, clinic.id, actor, patient, input, ageChanged), online)
      navigate(`/patients/${patient.id}`, { replace: true, state: { saved: true } })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader title={`Edit ${patient.code}`} subtitle={patient.name} />
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <Card>
        <PatientForm
          key={patient.id}
          initial={toInput(patient)}
          submitLabel="Save changes"
          busy={busy}
          phoneExtra={(phone) =>
            phone !== patient.phone ? <FamilyOnNumber clinicId={clinic.id} phone={phone} excludeId={patient.id} /> : null
          }
          onSubmit={(input, ageChanged) => void save(input, ageChanged)}
        />
      </Card>
      <Link to={`/patients/${patient.id}`} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        Cancel
      </Link>
    </div>
  )
}
