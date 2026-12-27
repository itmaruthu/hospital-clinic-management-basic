import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { due, formatPaise, MODE_LABEL, validateReceive, type PaymentMode } from '../../domain/billing'
import { receiptText } from '../../domain/receipt'
import { clinicPayee } from '../../domain/upi'
import { SESSION_LABEL } from '../../lib/session'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { AmountInput } from './AmountInput'
import { BillStateBadge } from './BillStateBadge'
import { ModePicker } from './ModePicker'
import { ReasonPrompt } from './ReasonPrompt'
import { useClinic } from '../auth/AuthContext'
import { UpiPayButton } from './UpiQr'
import { BillReceipt } from './BillReceipt'
import { usePatient } from '../patients/usePatient'
import { useBill, useBillingActions, useBillPayments } from './useBilling'

function formatDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function BillPage() {
  const { id } = useParams()
  const { clinic } = useClinic()
  const upi = clinicPayee(clinic)
  const bill = useBill(id)
  const payments = useBillPayments(id)
  const patient = usePatient(clinic.id, bill?.patientId || undefined)
  const { receive, voidPayment, voidBill } = useBillingActions()
  const [amount, setAmount] = useState<string | null>(null)
  const [mode, setMode] = useState<PaymentMode>('cash')
  const [cancelling, setCancelling] = useState<string | null>(null) // payment id or 'bill'
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  if (bill === undefined || payments === undefined) return <LoadingScreen />
  if (bill === null) {
    return (
      <p className="py-16 text-center">
        Bill not found.{' '}
        <Link to="/" className="text-brand-700 underline">
          Back to queue
        </Link>
      </p>
    )
  }

  const balance = due(bill)
  const amountText = amount ?? String(balance / 100)
  const check = validateReceive(amountText, balance)
  const activePayments = payments.filter((p) => p.status === 'active')

  async function run(action: () => Promise<unknown>, success: string) {
    setBusy(true)
    setMessage(null)
    try {
      const r = await action()
      setMessage({ tone: 'success', text: r === 'queued' ? `${success} Saved on this device; will sync when online.` : success })
      return true
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err) })
      return false
    } finally {
      setBusy(false)
    }
  }

  const phone = (patient?.phone ?? '').replace(/\D/g, '').slice(-10)
  const whatsApp = `https://wa.me/${phone ? `91${phone}` : ''}?text=${encodeURIComponent(receiptText(clinic, bill, payments, formatDate))}`

  return (
    <div className="max-w-xl">
      <div className="hidden print:block">
        <BillReceipt clinic={clinic} bill={bill} payments={payments} />
      </div>
      <div className="print:hidden">
        <Link
          to={bill.kind === 'pharmacy' ? '/pharmacy' : bill.kind === 'lab' ? '/lab' : '/'}
          className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700"
        >
          ‹ {bill.kind === 'pharmacy' ? 'Pharmacy' : bill.kind === 'lab' ? 'Lab' : 'Queue'}
        </Link>
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold md:text-2xl">
              {bill.kind === 'pharmacy' ? 'Pharmacy sale' : bill.kind === 'lab' ? 'Lab bill' : 'Bill'} {bill.billNo}
            </h1>
            <p className="mt-0.5 text-sm text-stone-600">
              {formatDate(bill.date)} · {SESSION_LABEL[bill.session]} ·{' '}
              {bill.patientId ? (
                <>
                  <Link to={`/patients/${bill.patientId}`} className="text-brand-700 underline">
                    {bill.patientName}
                  </Link>{' '}
                  ({bill.patientCode})
                </>
              ) : (
                bill.patientName
              )}
            </p>
          </div>
          <BillStateBadge bill={bill} />
        </div>

        {message && (
          <div className="mb-4">
            <Notice tone={message.tone}>{message.text}</Notice>
          </div>
        )}
        {bill.status === 'cancelled' && (
          <div className="mb-4">
            <Notice tone="warning">Cancelled: {bill.cancelReason}</Notice>
          </div>
        )}

        <Card className="mb-4">
          <ul className="divide-y divide-stone-100 text-sm">
            {bill.items.map((i, n) => (
              <li key={n} className="flex justify-between gap-3 py-2">
                <span>
                  {i.name}
                  {i.qty > 1 && (
                    <span className="text-stone-600">
                      {' '}
                      × {i.qty} @ {formatPaise(i.price)}
                    </span>
                  )}
                </span>
                <span className="tabular-nums">{formatPaise(i.amount)}</span>
              </li>
            ))}
          </ul>
          <dl className="mt-2 space-y-1 border-t border-stone-200 pt-2 text-sm">
            {bill.discount > 0 && (
              <>
                <div className="flex justify-between">
                  <dt className="text-stone-600">Subtotal</dt>
                  <dd className="tabular-nums">{formatPaise(bill.subtotal)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-stone-600">Discount{bill.discountReason ? ` · ${bill.discountReason}` : ''}</dt>
                  <dd className="tabular-nums">− {formatPaise(bill.discount)}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between text-base font-semibold">
              <dt>Total</dt>
              <dd className="tabular-nums">{formatPaise(bill.total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-stone-600">Paid</dt>
              <dd className="tabular-nums">{formatPaise(bill.paid)}</dd>
            </div>
            {balance > 0 && (
              <div className="flex justify-between font-semibold text-amber-800">
                <dt>Due</dt>
                <dd className="tabular-nums">{formatPaise(balance)}</dd>
              </div>
            )}
          </dl>
        </Card>

        {balance > 0 && (
          <Card title="Receive payment" className="mb-4">
            <div className="space-y-3">
              <ModePicker value={mode} onChange={setMode} />
              <AmountInput label="Amount received" value={amountText} onValue={setAmount} error={check.error} />
              {mode === 'upi' && upi && !!check.amount && (
                <UpiPayButton payee={upi} amount={check.amount} note={`${bill.billNo} ${clinic.name}`} />
              )}
              <Button
                full
                busy={busy && cancelling === null}
                disabled={!check.amount}
                onClick={() =>
                  check.amount &&
                  void run(
                    () => receive(bill, { amount: check.amount!, mode }),
                    `${formatPaise(check.amount)} received (${MODE_LABEL[mode]}).`,
                  ).then((ok) => ok && setAmount(null))
                }
              >
                Receive {check.amount ? formatPaise(check.amount) : ''}
              </Button>
            </div>
          </Card>
        )}

        <Card title="Receipt for the patient" className="mb-4">
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              Print receipt
            </Button>
            <a
              href={whatsApp}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Send on WhatsApp
            </a>
          </div>
          <p className="mt-2 text-xs text-stone-600">
            {phone
              ? `WhatsApp opens with +91 ${phone.slice(0, 5)} ${phone.slice(5)}.`
              : 'No mobile number on record: choose the chat in WhatsApp.'}{' '}
            The receipt fits a small receipt printer or A4.
          </p>
        </Card>

        <Card title="Payments" className="mb-4">
          {payments.length === 0 ? (
            <p className="text-sm text-stone-600">No payments yet.</p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {payments.map((p) => (
                <li key={p.id} className="py-2.5 text-sm">
                  <div className="flex items-center justify-between gap-3">
                    <div className={p.status === 'cancelled' ? 'text-stone-600 line-through' : ''}>
                      <span className="font-semibold tabular-nums">{formatPaise(p.amount)}</span> · {MODE_LABEL[p.mode]}
                      <span className="text-stone-600">
                        {' '}
                        · {formatDate(p.date)}
                        {p.createdAt && `, ${p.createdAt.toDate().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`}
                      </span>
                    </div>
                    {p.status === 'active' && cancelling !== p.id && (
                      <Button variant="ghost" onClick={() => setCancelling(p.id)}>
                        Cancel
                      </Button>
                    )}
                  </div>
                  {p.status === 'cancelled' && <p className="text-xs text-stone-600">Cancelled: {p.cancelReason}</p>}
                  {cancelling === p.id && (
                    <ReasonPrompt
                      label={`Why cancel this ${formatPaise(p.amount)} payment?`}
                      confirmLabel="Cancel payment"
                      busy={busy}
                      onCancel={() => setCancelling(null)}
                      onConfirm={(reason) =>
                        void run(() => voidPayment(p, reason), `Payment of ${formatPaise(p.amount)} cancelled.`).then(() =>
                          setCancelling(null),
                        )
                      }
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {bill.status === 'active' && (
          <div>
            {cancelling === 'bill' ? (
              <ReasonPrompt
                label={`Why cancel bill ${bill.billNo}?`}
                confirmLabel="Cancel bill"
                busy={busy}
                onCancel={() => setCancelling(null)}
                onConfirm={(reason) =>
                  void run(() => voidBill(bill, reason), `Bill ${bill.billNo} cancelled.`).then(() => setCancelling(null))
                }
              />
            ) : activePayments.length > 0 ? (
              <p className="text-sm text-stone-600">To cancel this bill, cancel its payments first.</p>
            ) : (
              <Button variant="danger" onClick={() => setCancelling('bill')}>
                Cancel bill
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
