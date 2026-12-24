import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { watchVisit } from '../../data/visitRepo'
import type { BillTotals, PaymentMode } from '../../domain/billing'
import type { Visit } from '../../domain/visits'
import { db } from '../../lib/firebase'
import { SESSION_LABEL } from '../../lib/session'
import { useLive } from '../../lib/useLive'
import { friendlyError } from '../../lib/writes'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { BillForm } from './BillForm'
import { draftFromService } from './draft'
import { clinicPayee } from '../../domain/upi'
import { useActiveServices, useBillingActions, useDayBills } from './useBilling'

/** Bill for an OP visit: /bill/new?visit=<visitId>. */
export function NewBillPage() {
  const { clinic } = useClinic()
  const [params] = useSearchParams()
  const visitId = params.get('visit')
  const visit = useLive<Visit | null>(db && visitId ? `${clinic.id}/visit/${visitId}` : null, (set) =>
    watchVisit(db!, clinic.id, visitId!, set, () => set(null)),
  )
  const services = useActiveServices()
  const dayBills = useDayBills(visit?.date ?? '')
  const { create } = useBillingActions()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!visitId) return <Navigate to="/" replace />
  if (visit === undefined || services === undefined || (visit && dayBills === undefined)) return <LoadingScreen />
  if (visit === null) {
    return (
      <p className="py-16 text-center">
        Visit not found. <Link to="/" className="text-brand-700 underline">Back to queue</Link>
      </p>
    )
  }

  // One active bill per visit: open it instead of making a duplicate.
  const existing = dayBills?.find((b) => b.kind === 'op' && b.visitId === visit.id && b.status === 'active')
  if (existing && !busy) return <Navigate to={`/bills/${existing.id}`} replace />

  const consultation = services.find((s) => /consult/i.test(s.name)) ?? services[0]
  const initialItems = consultation ? [draftFromService(consultation)] : []

  async function save(totals: BillTotals, receive: { amount: number; mode: PaymentMode }) {
    if (!visit) return
    setBusy(true)
    setError('')
    try {
      const saved = await create(
        { kind: 'op', visitId: visit.id, patientId: visit.patientId, patientName: visit.patientName, patientCode: visit.patientCode, doctorId: visit.doctorId },
        totals,
        receive.amount > 0 ? receive : null,
      )
      navigate('/', {
        replace: true,
        state: { billSaved: { id: saved.id, billNo: saved.billNo, patientName: visit.patientName, total: totals.total, paid: receive.amount, queued: saved.queued } },
      })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <Link to="/" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        ‹ Queue
      </Link>
      <div className="mb-4">
        <h1 className="text-xl font-semibold md:text-2xl">New bill</h1>
        <p className="mt-0.5 text-sm text-stone-600">
          Token {visit.token} · {SESSION_LABEL[visit.session]} · {visit.patientName} ({visit.patientCode})
        </p>
      </div>
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <BillForm
        services={services}
        initialItems={initialItems}
        busy={busy}
        catalog
        upi={clinicPayee(clinic)}
        upiNote={`${clinic.name} OP fee`}
        onSave={(t, r) => void save(t, r)}
      />
    </div>
  )
}
