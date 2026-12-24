import { useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ageFromDob, patientSummary } from '../../domain/patients'
import { rxText } from '../../domain/rx'
import { friendlyError } from '../../lib/writes'
import { useNow } from '../../lib/useNow'
import { Button } from '../../ui/Button'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ProUpsell } from '../plan/ProUpsell'
import { hasVitals, vitalsParts } from '../../domain/vitals'
import { useFeatures } from '../plan/useFeatures'
import { useMedicines } from '../stock/useStock'
import { RxForm } from './RxForm'
import { RxView } from './RxView'
import { RxHistory } from './RxHistory'
import { doctorByName, fullCredentials } from '../../domain/doctors'
import { usePatientRx, useRx, useSaveRx, useVisit } from './useRx'

/** /visits/:id/rx: write, print and send the prescription for a token. */
export function RxPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const from = params.get('from')
  /** Back to where the prescription was opened from: the pharmacy queue, the doctor's screen or Today. */
  const back =
    from === 'pharmacy'
      ? { to: '/pharmacy', label: 'Pharmacy' }
      : from === 'doctor'
        ? { to: '/doctor', label: 'Doctor' }
        : { to: '/', label: 'Today' }
  const { clinic } = useClinic()
  const { plus, stockOn } = useFeatures()
  const visit = useVisit(id)
  const rx = useRx(id, plus)
  const history = usePatientRx(visit?.patientId, plus)
  const medicines = useMedicines(stockOn)
  const save = useSaveRx()
  const now = useNow().getTime()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  if (!plus) {
    return (
      <div className="max-w-2xl">
        <h1 className="mb-4 text-xl font-semibold">Prescription</h1>
        <ProUpsell title="Prescriptions" tier="plus">
          Write the prescription on the token, print it on your letterhead or send it on WhatsApp, repeat last time’s in one tap, and turn
          it into a pharmacy sale.
        </ProUpsell>
      </div>
    )
  }
  if (visit === undefined || rx === undefined) return <LoadingScreen />
  if (!visit) return <Notice tone="error">This token was not found.</Notice>

  const patientLine = patientSummary({ dob: visit.patientDob, gender: visit.patientGender })
  const previous = history?.find((p) => p.visitId !== visit.id)
  const earlier = (history ?? []).filter((p) => p.visitId !== visit.id)
  const editable = !rx || !rx.createdAt || now < rx.createdAt.toMillis() + 24 * 3600_000
  const showForm = !rx || editing

  return (
    <div className="max-w-2xl">
      <Link to={back.to} className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 hover:underline print:hidden">
        ‹ {back.label}
      </Link>
      <div className="mb-4 print:hidden">
        <h1 className="text-xl font-semibold md:text-2xl">Prescription</h1>
        <p className="text-sm text-stone-600">
          Token {visit.token} · {visit.patientName}
          {patientLine && ` · ${patientLine}`}
          {visit.complaint && ` · ${visit.complaint}`}
        </p>
        {hasVitals(visit.vitals) && (
          <p className="mt-1 rounded-md bg-stone-100 px-2 py-1 text-sm text-stone-800">
            <span className="font-medium">Readings: </span>
            {vitalsParts(visit.vitals, !visit.patientDob || ageFromDob(visit.patientDob).years >= 18).join(' · ')}
          </p>
        )}
      </div>

      {message && (
        <div className="mb-4 print:hidden">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}

      {/* While writing: what this patient was given before, so the doctor doesn't have to remember. */}
      {showForm && history && (
        <div className="print:hidden">
          <RxHistory
            title={`Earlier prescriptions for ${visit.patientName}`}
            list={earlier}
            open={1}
            empty="First prescription for this patient here."
          />
        </div>
      )}

      {showForm ? (
        <RxForm
          date={visit.date}
          initial={rx}
          previous={previous}
          medicines={medicines ?? []}
          busy={busy}
          onCancel={rx ? () => setEditing(false) : undefined}
          onSave={(input) => {
            setBusy(true)
            setMessage(null)
            save(visit, !!rx, input)
              .then((r) => {
                setEditing(false)
                setMessage({ tone: 'success', text: r === 'queued' ? 'Saved on this device; will sync.' : 'Prescription saved.' })
              })
              .catch((e: unknown) => setMessage({ tone: 'error', text: friendlyError(e) }))
              .finally(() => setBusy(false))
          }}
        />
      ) : (
        <>
          <RxView clinic={clinic} rx={rx!} patientLine={patientLine} />
          <div className="mt-4 flex flex-wrap gap-2 print:hidden">
            <Button onClick={() => window.print()}>Print</Button>
            {visit.patientPhone && (
              <a
                href={`https://wa.me/91${visit.patientPhone.replace(/\D/g, '').slice(-10)}?text=${encodeURIComponent(rxText(clinic, rx!, fullCredentials(doctorByName(clinic, rx!.doctorName))))}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Send on WhatsApp
              </a>
            )}
            <Link
              to={`/pharmacy/new?patient=${visit.patientId}&rx=${visit.id}`}
              className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Make pharmacy sale
            </Link>
            {editable && (
              <Button variant="ghost" onClick={() => setEditing(true)}>
                Edit
              </Button>
            )}
          </div>
        </>
      )}
      {/* After the prescription: what this patient was given before. */}
      {history && !showForm && earlier.length > 0 && (
        <div className="mt-6 print:hidden">
          <RxHistory title={`Earlier prescriptions for ${visit.patientName}`} list={earlier} open={0} />
        </div>
      )}
    </div>
  )
}
