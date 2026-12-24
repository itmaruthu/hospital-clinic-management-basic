import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import type { BillTotals, PaymentMode } from '../../domain/billing'
import { sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { clinicPayee } from '../../domain/upi'
import { useClinic } from '../auth/AuthContext'
import { useMedicines } from '../stock/useStock'
import { useRx } from '../rx/useRx'
import { rxSaleItems } from '../rx/rxSale'
import { useFeatures } from '../plan/useFeatures'
import { BillForm } from '../billing/BillForm'
import { newLineKey } from '../billing/draft'
import { useBillingActions } from '../billing/useBilling'
import { usePatient } from '../patients/usePatient'
import { useDayVisits } from '../queue/useVisits'
import { isWalkIn, type Customer } from './customer'
import { CustomerPicker } from './CustomerPicker'

export interface SaleSaved {
  id: string
  billNo: string
  patientName: string
  total: number
  paid: number
  queued: boolean
}

/** Pharmacy sale: /pharmacy/new, /pharmacy/new?patient=<id> from a profile, &rx=<visit> from a prescription, &visit=<id> from the queue. */
export function NewSalePage() {
  const { clinic } = useClinic()
  const [params] = useSearchParams()
  const patientId = params.get('patient') ?? undefined
  const rxId = params.get('rx') ?? undefined
  /** From the pharmacy queue without a prescription: the token the sale is for. */
  const visitParam = params.get('visit') ?? undefined
  const fromRx = useRx(rxId, !!rxId)
  const fromProfile = usePatient(clinic.id, patientId)
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const visits = useDayVisits(today)
  const { create } = useBillingActions()
  const navigate = useNavigate()
  const [picked, setPicked] = useState<Customer | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const tracking = useFeatures().stockOn
  const medicines = useMedicines(tracking)
  // Without a stock list, most sales are one line: "Medicines" and the amount from the pharmacy's own bill.
  const plainStart = () => (tracking ? [] : [{ key: newLineKey(), serviceId: null, name: 'Medicines', qty: 1, price: '' }])

  if ((patientId && fromProfile === undefined) || (tracking && medicines === undefined) || (rxId && fromRx === undefined))
    return <LoadingScreen />
  // From a prescription: its medicines, at stock prices when they are on the stock list.
  const initialItems = fromRx ? rxSaleItems(fromRx.items, tracking ? (medicines ?? []) : []) : plainStart()
  const preset: Customer | null = fromProfile
    ? { patientId: fromProfile.id, patientName: fromProfile.name, patientCode: fromProfile.code }
    : null
  const customer = picked ?? preset

  async function save(totals: BillTotals, receive: { amount: number; mode: PaymentMode }) {
    if (!customer) return
    setBusy(true)
    setError('')
    try {
      const { patientId, patientName, patientCode } = customer // only these go on the bill
      // A sale made from a prescription or the pharmacy queue keeps its token, so the patient leaves the queue.
      const queued = visits?.find((v) => v.id === visitParam && v.patientId === patientId)
      const visitId = fromRx && fromRx.patientId === patientId ? fromRx.visitId : (queued?.id ?? null)
      const saved = await create(
        { kind: 'pharmacy', visitId, patientId, patientName, patientCode },
        totals,
        receive.amount > 0 ? receive : null,
      )
      const saleSaved: SaleSaved = {
        id: saved.id,
        billNo: saved.billNo,
        patientName: customer.patientName,
        total: totals.total,
        paid: receive.amount,
        queued: saved.queued,
      }
      navigate('/pharmacy', { replace: true, state: { saleSaved } })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <Link to="/pharmacy" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        ‹ Pharmacy
      </Link>
      <h1 className="mb-4 text-xl font-semibold md:text-2xl">New pharmacy sale</h1>

      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {!customer ? (
        <CustomerPicker todayVisits={visits ?? []} onPick={setPicked} />
      ) : (
        <>
          <div className="mb-4 flex items-center gap-3 rounded-lg bg-white p-3 border border-stone-200">
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{customer.patientName}</p>
              <p className="text-sm text-stone-600">
                {isWalkIn(customer) ? 'No patient record, so the sale must be paid in full' : customer.patientCode}
              </p>
            </div>
            {!busy && (
              <Button
                variant="ghost"
                onClick={() => {
                  setPicked(null)
                  if (preset) navigate('/pharmacy/new', { replace: true })
                }}
              >
                Change
              </Button>
            )}
          </div>
          <BillForm
            services={[]}
            initialItems={initialItems}
            title="Items"
            noun="sale"
            fullPaymentOnly={isWalkIn(customer)}
            medicines={tracking ? medicines!.filter((m) => m.active) : undefined}
            upi={clinicPayee(clinic)}
            upiNote={`${clinic.name} pharmacy`}
            busy={busy}
            onSave={(t, r) => void save(t, r)}
          />
        </>
      )}
    </div>
  )
}
