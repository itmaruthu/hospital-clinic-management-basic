import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { createPatient } from '../../data/patientRepo'
import { EMPTY_PATIENT, type PatientInput } from '../../domain/patients'
import { EMPTY_VITALS, validateVitals } from '../../domain/vitals'
import { db } from '../../lib/firebase'
import { normalizeIndianPhone } from '../../lib/format'
import { sessionKeyFor } from '../../lib/session'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Card } from '../../ui/Card'
import { SelectField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { useDoctorChoice } from '../queue/useDoctors'
import { useGiveToken } from '../queue/useVisits'
import { VisitDetailsFields, type VisitDetailsErrors, type VisitDetailsForm } from '../queue/VisitDetailsFields'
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
  /** Register and give a token in one step. On when opened from the queue. */
  const [withToken, setWithToken] = useState(params.get('token') === '1')
  const [details, setDetails] = useState<VisitDetailsForm>({ complaint: '', vitals: EMPTY_VITALS })
  const [detailErrors, setDetailErrors] = useState<VisitDetailsErrors>({})
  const [doctorId, setDoctorId, doctors] = useDoctorChoice()
  const giveToken = useGiveToken()

  function detailsValid(): boolean {
    if (!withToken) return true
    const found = validateVitals(details.vitals).errors
    setDetailErrors(found)
    return Object.keys(found).length === 0
  }

  async function save(input: PatientInput) {
    if (!db) return
    setBusy(true)
    setError('')
    try {
      const created = await createPatient(db, clinic.id, user.uid, input, online)
      const result = await runWrite(created.committed, online)
      if (withToken) {
        const vitals = validateVitals(details.vitals).value ?? {}
        const tokenGiven = await giveToken(
          created.patient,
          sessionKeyFor(new Date(), clinic.sessionSplitHour),
          doctorId,
          details.complaint,
          vitals,
        )
        navigate('/', { replace: true, state: { tokenGiven } })
        return
      }
      navigate(`/patients/${created.id}`, { replace: true, state: { registered: created.code, queued: result === 'queued' } })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  const tokenSection = (
    <div className="rounded-lg border border-stone-200 bg-stone-50 p-3">
      <label className="flex min-h-11 cursor-pointer items-center gap-3 font-medium">
        <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={withToken} onChange={(e) => setWithToken(e.target.checked)} />
        Give a token now
      </label>
      {withToken && (
        <div className="mt-2 space-y-3">
          {doctors.length > 1 && (
            <SelectField
              label="Doctor"
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value)}
              options={doctors.map((d) => ({ value: d.id, label: d.name }))}
            />
          )}
          <VisitDetailsFields
            value={details}
            errors={detailErrors}
            onChange={(next) => {
              setDetails(next)
              if (Object.keys(detailErrors).length) setDetailErrors(validateVitals(next.vitals).errors)
            }}
          />
        </div>
      )}
    </div>
  )

  return (
    <div className="max-w-xl">
      <PageHeader title="New patient" subtitle="Name and mobile number are required. Everything else is optional." />
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <Card>
        <PatientForm
          initial={initial}
          submitLabel={withToken ? 'Register and give token' : 'Register patient'}
          busy={busy}
          phoneExtra={(phone) => <FamilyOnNumber clinicId={clinic.id} phone={phone} />}
          extra={tokenSection}
          extraValid={detailsValid}
          onSubmit={(input) => void save(input)}
        />
      </Card>
    </div>
  )
}
