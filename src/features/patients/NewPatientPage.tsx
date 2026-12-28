import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { createPatient, findPatientsByPhone } from '../../data/patientRepo'
import { EMPTY_PATIENT, sameNameOnNumber, type PatientInput } from '../../domain/patients'
import type { Patient } from '../../domain/types'
import { openVisitFor } from '../../domain/visits'
import { EMPTY_VITALS, validateVitals } from '../../domain/vitals'
import { db } from '../../lib/firebase'
import { normalizeIndianPhone } from '../../lib/format'
import { sessionKeyFor } from '../../lib/session'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { SelectField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { useDoctorChoice } from '../queue/useDoctors'
import { useDayVisits, useGiveToken } from '../queue/useVisits'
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
  /** Who is already registered on the typed number. */
  const [family, setFamily] = useState<Patient[]>([])
  /** A patient on that number with the same name: asked about before a second record is made. */
  const [sameAs, setSameAs] = useState<{ patient: Patient; input: PatientInput } | null>(null)
  const [session] = useState(() => sessionKeyFor(new Date(), clinic.sessionSplitHour))
  const dayVisits = useDayVisits(session.date)
  const sessionVisits = (dayVisits ?? []).filter((v) => v.session === session.session)

  function detailsValid(): boolean {
    if (!withToken) return true
    const found = validateVitals(details.vitals).errors
    setDetailErrors(found)
    return Object.keys(found).length === 0
  }

  /** The same person is already registered: give them the token (or open their record) instead. */
  async function pickExisting(p: Patient) {
    if (!withToken) {
      navigate(`/patients/${p.id}`)
      return
    }
    if (openVisitFor(sessionVisits, p.id)) {
      navigate('/')
      return
    }
    setBusy(true)
    setError('')
    try {
      const vitals = validateVitals(details.vitals).value ?? {}
      const tokenGiven = await giveToken(p, session, doctorId, details.complaint, vitals)
      navigate('/', { replace: true, state: { tokenGiven } })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  /** Who is on the number, looked up now if the box has not finished looking (a quick tap on Register). */
  async function familyOn(phone: string): Promise<Patient[]> {
    if (!db) return family
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 2500))
    const found = await Promise.race([findPatientsByPhone(db, clinic.id, phone).catch(() => null), timeout])
    return found ?? family
  }

  async function save(input: PatientInput, differentPerson = false) {
    if (!db) return
    setBusy(true)
    const match = differentPerson ? undefined : sameNameOnNumber(await familyOn(input.phone), input.name)
    if (match) {
      setSameAs({ patient: match, input })
      setBusy(false)
      return
    }
    setSameAs(null)
    setBusy(true)
    setError('')
    try {
      const created = await createPatient(db, clinic.id, user.uid, input, online)
      const result = await runWrite(created.committed, online)
      if (withToken) {
        const vitals = validateVitals(details.vitals).value ?? {}
        const tokenGiven = await giveToken(created.patient, session, doctorId, details.complaint, vitals)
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

  const existingLabel = (p: Patient) => {
    const open = withToken ? openVisitFor(sessionVisits, p.id) : undefined
    return open ? `Has token ${open.token}: open queue` : withToken ? `Give token to ${p.code}` : `Open ${p.code}`
  }

  const sameAsPanel = sameAs && (
    <div className="rounded-lg bg-amber-50 p-4 ring-1 ring-amber-300" role="alert">
      <p className="font-semibold text-amber-950">
        {sameAs.patient.name} ({sameAs.patient.code}) is already registered on this number.
      </p>
      <p className="mt-1 text-sm text-amber-900">Is this the same person? A second record splits their visits, bills and prescriptions.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button busy={busy} onClick={() => void pickExisting(sameAs.patient)}>
          {withToken && openVisitFor(sessionVisits, sameAs.patient.id)
            ? 'Yes, same person: open the queue'
            : withToken
              ? 'Yes, same person: give token'
              : 'Yes, same person: open record'}
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => void save(sameAs.input, true)}>
          No, register a new patient
        </Button>
      </div>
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
          phoneExtra={(phone) => (
            <FamilyOnNumber
              clinicId={clinic.id}
              phone={phone}
              onFound={setFamily}
              action={(p) => (
                <Button
                  variant="secondary"
                  compact
                  disabled={busy}
                  onClick={() => void pickExisting(p)}
                  aria-label={`${existingLabel(p)} (${p.name})`}
                >
                  {existingLabel(p).startsWith('Has') ? 'Open queue' : withToken ? 'Give token' : 'Open'}
                </Button>
              )}
            />
          )}
          extra={
            <>
              {tokenSection}
              {sameAsPanel}
            </>
          }
          extraValid={detailsValid}
          onSubmit={(input) => void save(input)}
        />
      </Card>
    </div>
  )
}
