import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { createPatient } from '../../data/patientRepo'
import { EMPTY_PATIENT, type PatientInput } from '../../domain/patients'
import { db } from '../../lib/firebase'
import { normalizeIndianPhone } from '../../lib/format'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { FamilyOnNumber } from './FamilyOnNumber'
import { PatientForm } from './PatientForm'

/** Pre-fills from the search box: digits go to phone, words go to name. */
function initialFromQuery(q: string): PatientInput {
  const digits = q.replace(/[\s-]/g, '')
  if (/^\+?\d+$/.test(digits)) return { ...EMPTY_PATIENT, phone: normalizeIndianPhone(digits) ?? digits.replace(/\D/g, '').slice(-10) }
  return { ...EMPTY_PATIENT, name: q }
}

export function NewPatientPage() {
  const { clinic, user } = useClinic()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [initial] = useState(() => initialFromQuery(params.get('q') ?? ''))

  async function save(input: PatientInput) {
    if (!db) return
    setBusy(true)
    setError('')
    try {
      const created = await createPatient(db, clinic.id, user.uid, input, online)
      const result = await runWrite(created.committed, online)
      navigate(`/patients/${created.id}`, { replace: true, state: { registered: created.code, queued: result === 'queued' } })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="New patient" subtitle="Only the name is required" />
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <Card>
        <PatientForm
          initial={initial}
          submitLabel="Register patient"
          busy={busy}
          phoneExtra={(phone) => <FamilyOnNumber clinicId={clinic.id} phone={phone} />}
          onSubmit={(input) => void save(input)}
        />
      </Card>
    </div>
  )
}
