import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { doctorField, doctorName, MAIN_DOCTOR } from '../../domain/doctors'
import { formatPaise, type BillTotals, type DraftItem, type PaymentMode } from '../../domain/billing'
import { needsConsent, offeredTests, orderTests, OWN_GROUP } from '../../domain/lab'
import { LAB_GROUPS } from '../../domain/labCatalog'
import { formatAge } from '../../domain/patients'
import { clinicPayee } from '../../domain/upi'
import { sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { SelectField, TextField } from '../../ui/Field'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { BillForm } from '../billing/BillForm'
import { usePatient } from '../patients/usePatient'
import { CustomerPicker } from '../pharmacy/CustomerPicker'
import type { Customer } from '../pharmacy/customer'
import { useDoctors } from '../queue/useDoctors'
import { useDayVisits } from '../queue/useVisits'
import { LabPage } from './LabPage'
import { useLabActions, useLabOn, useLabTests } from './useLab'

const OTHER = 'other'

/** /lab/new, /lab/new?patient=<id>&visit=<id> from the doctor's screen or a patient page. */
export function NewLabOrderPage() {
  const labOn = useLabOn()
  if (!labOn) return <LabPage />
  return <NewLabOrder />
}

function NewLabOrder() {
  const { clinic } = useClinic()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<Customer | null>(null)
  const patientId = picked?.patientId ?? params.get('patient') ?? undefined
  const patient = usePatient(clinic.id, patientId)
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const visits = useDayVisits(today)
  const tests = useLabTests()
  const doctors = useDoctors()
  const actions = useLabActions()
  const [codes, setCodes] = useState<string[]>([])
  const [find, setFind] = useState('')
  const [doctorChoice, setDoctorChoice] = useState<string | null>(null)
  const [outsideDoctor, setOutsideDoctor] = useState('')
  const [consent, setConsent] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (tests === undefined || (patientId && patient === undefined)) return <LoadingScreen />
  const offered = offeredTests(tests)
  // Today's token for this patient: the order is linked to it, and the doctor comes from it.
  const visit =
    (visits ?? []).find((v) => v.id === params.get('visit') && v.patientId === patientId) ??
    (visits ?? []).find((v) => v.patientId === patientId && v.status !== 'cancelled')
  const doctorId = doctorChoice ?? visit?.doctorId ?? MAIN_DOCTOR
  const chosen = orderTests(offered, codes)
  const consentNeeded = needsConsent(codes)
  const items: DraftItem[] = chosen.map((t) => ({ key: t.code, serviceId: null, name: t.name, qty: 1, price: String(t.price / 100) }))
  const q = find.trim().toLowerCase()

  function toggle(code: string) {
    setCodes((c) => (c.includes(code) ? c.filter((x) => x !== code) : [...c, code]))
  }

  async function save(totals: BillTotals, receive: { amount: number; mode: PaymentMode }) {
    setSubmitted(true)
    if (!patient || chosen.length === 0) return
    if (consentNeeded && !consent) return
    if (doctorId === OTHER && !outsideDoctor.trim()) return
    setBusy(true)
    setError('')
    try {
      const saved = await actions.order(
        {
          patientId: patient.id,
          patientName: patient.name,
          patientCode: patient.code,
          patientPhone: patient.phone,
          patientSex: patient.gender ?? '',
          patientAge: formatAge(patient.dob),
          visitId: visit?.id ?? null,
          ...doctorField(doctorId === OTHER ? undefined : doctorId),
          doctorName: doctorId === OTHER ? outsideDoctor.trim() : doctorName(doctors, doctorId, clinic.doctorName),
          tests: chosen,
          confidential: consentNeeded,
          consent: consentNeeded && consent,
          outsideLab: '',
        },
        totals,
        receive.amount > 0 ? receive : null,
      )
      const paid = receive.amount > 0 ? `, ${formatPaise(receive.amount)} received` : ', not paid yet'
      navigate(`/lab/${saved.id}`, {
        replace: true,
        state: { saved: `${saved.billNo} saved for ${patient.name}${paid}.${saved.queued ? ' It will sync when online.' : ''}` },
      })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <Link to="/lab" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        ‹ Lab
      </Link>
      <PageHeader title="New lab order" />
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {!patient ? (
        <CustomerPicker title="Which patient?" walkIn={false} todayVisits={visits ?? []} onPick={setPicked} />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-3 rounded-lg border border-stone-200 bg-white p-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{patient.name}</p>
              <p className="text-sm text-stone-600">
                {[patient.code, formatAge(patient.dob), patient.gender ? patient.gender[0].toUpperCase() + patient.gender.slice(1) : '']
                  .filter(Boolean)
                  .join(' · ')}
                {visit && ` · Token ${visit.token}`}
              </p>
            </div>
            {!busy && (
              <Button
                variant="ghost"
                onClick={() => {
                  setPicked(null)
                  setCodes([])
                  if (params.get('patient')) navigate('/lab/new', { replace: true })
                }}
              >
                Change
              </Button>
            )}
          </div>
          {!patient.gender && <Notice tone="info">Add the patient’s sex on their page to show the right normal ranges.</Notice>}

          <Card title={`Tests${chosen.length ? ` (${chosen.length})` : ''}`}>
            {offered.length === 0 ? (
              <p className="text-sm text-stone-600">No tests have a price yet.</p>
            ) : (
              <>
                <label htmlFor="lab-find" className="mb-1 block text-sm font-medium text-stone-700">
                  Find a test
                </label>
                <input
                  id="lab-find"
                  type="search"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  placeholder="CBC, sugar, urine…"
                  className="mb-3 block min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
                />
                {[...LAB_GROUPS, OWN_GROUP].map((g) => {
                  const list = offered.filter((t) => t.group === g && (!q || t.name.toLowerCase().includes(q)))
                  if (list.length === 0) return null
                  return (
                    <fieldset key={g} className="mb-3">
                      <legend className="mb-1 text-sm font-semibold text-stone-700">{g}</legend>
                      {list.map((t) => (
                        <label key={t.code} className="flex min-h-11 items-center gap-3 rounded-lg px-1 hover:bg-stone-50">
                          <input
                            type="checkbox"
                            checked={codes.includes(t.code)}
                            onChange={() => toggle(t.code)}
                            className="h-5 w-5 accent-brand-600"
                          />
                          <span className="min-w-0 flex-1">{t.name}</span>
                          <span className="text-sm tabular-nums text-stone-700">{formatPaise(t.price)}</span>
                        </label>
                      ))}
                    </fieldset>
                  )
                })}
                {submitted && chosen.length === 0 && (
                  <p role="alert" className="text-sm text-red-700">
                    Choose at least one test
                  </p>
                )}
              </>
            )}
          </Card>

          {consentNeeded && (
            <Card title="Consent for HIV test">
              <p className="mb-2 text-sm text-stone-700">
                By law, HIV testing needs the patient’s informed consent, and the result is kept confidential. Only the owner and doctors
                will see the result in the app.
              </p>
              <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="h-5 w-5 accent-brand-600"
                />
                The patient was counselled and agrees to the test
              </label>
              {submitted && !consent && (
                <p role="alert" className="mt-1 text-sm text-red-700">
                  Record the consent, or remove the HIV test
                </p>
              )}
            </Card>
          )}

          <Card title="Referred by">
            <div className="space-y-3">
              <SelectField
                label="Doctor"
                value={doctorId}
                onChange={(e) => setDoctorChoice(e.target.value)}
                options={[...doctors.map((d) => ({ value: d.id, label: d.name })), { value: OTHER, label: 'Outside doctor' }]}
              />
              {doctorId === OTHER && (
                <TextField
                  label="Outside doctor’s name"
                  value={outsideDoctor}
                  maxLength={80}
                  onChange={(e) => setOutsideDoctor(e.target.value)}
                  error={submitted && !outsideDoctor.trim() ? 'Enter the doctor’s name' : undefined}
                />
              )}
            </div>
          </Card>

          {chosen.length > 0 ? (
            <BillForm
              key={codes.join(',')}
              services={[]}
              initialItems={items}
              lockedItems
              title="Lab bill"
              noun="lab bill"
              saveLabel="Save order"
              upi={clinicPayee(clinic)}
              upiNote={`${clinic.name} lab`}
              busy={busy}
              onSave={(t, r) => void save(t, r)}
            />
          ) : (
            <p className="text-sm text-stone-600">Choose the tests to see the bill.</p>
          )}
        </div>
      )}
    </div>
  )
}
