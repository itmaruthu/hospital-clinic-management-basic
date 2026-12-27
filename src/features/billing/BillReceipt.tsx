import { due, formatPaise, MODE_LABEL, type Bill, type Payment } from '../../domain/billing'
import { doctorCredentials, regNoLine } from '../../domain/doctors'
import { RECEIPT_TITLE, receiptDoctor, receiptPayments } from '../../domain/receipt'
import type { Clinic } from '../../domain/types'
import { formatLocalPhone } from '../../lib/format'

function dateTime(bill: Bill) {
  const [y, m, d] = bill.date.split('-').map(Number)
  const day = new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
  const time = bill.createdAt?.toDate?.().toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  return time ? `${day}, ${time}` : day
}

/**
 * The patient's receipt, as printed. Narrow (80 mm) so it suits a small receipt printer, and still
 * reads well on A5 or A4. Shown only when printing; the bill screen shows the same figures.
 */
export function BillReceipt({ clinic, bill, payments }: { clinic: Clinic; bill: Bill; payments: Payment[] }) {
  const doctor = receiptDoctor(clinic, bill)
  const creds = doctor ? [doctorCredentials(doctor), regNoLine(doctor)].filter(Boolean).join(' · ') : ''
  const paid = receiptPayments(payments)
  const left = due(bill)
  return (
    <article aria-label={RECEIPT_TITLE[bill.kind]} className="mx-auto w-full max-w-[80mm] text-[12px] leading-snug text-black">
      <header className="border-b border-dashed border-black pb-2 text-center">
        <p className="text-[15px] font-bold">{clinic.name}</p>
        {clinic.address && <p>{clinic.address}</p>}
        {clinic.phone && <p>Phone {formatLocalPhone(clinic.phone)}</p>}
        {doctor && (
          <p className="mt-1">
            {doctor.name}
            {creds && <span className="block">{creds}</span>}
          </p>
        )}
      </header>
      <div className="border-b border-dashed border-black py-2">
        <p className="text-center font-bold uppercase tracking-wide">{RECEIPT_TITLE[bill.kind]}</p>
        <p className="flex justify-between gap-2">
          <span>No. {bill.billNo}</span>
          <span>{dateTime(bill)}</span>
        </p>
        <p>
          {bill.patientName}
          {bill.patientCode && ` (${bill.patientCode})`}
        </p>
      </div>
      <table className="w-full border-b border-dashed border-black">
        <tbody>
          {bill.items.map((i, n) => (
            <tr key={n} className="align-top">
              <td className="py-0.5 pr-2">
                {i.name}
                {i.qty > 1 && (
                  <span className="block">
                    {i.qty} × {formatPaise(i.price)}
                  </span>
                )}
              </td>
              <td className="py-0.5 text-right tabular-nums">{formatPaise(i.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="space-y-0.5 py-2">
        {bill.discount > 0 && (
          <>
            <div className="flex justify-between">
              <dt>Subtotal</dt>
              <dd className="tabular-nums">{formatPaise(bill.subtotal)}</dd>
            </div>
            <div className="flex justify-between">
              <dt>Discount</dt>
              <dd className="tabular-nums">− {formatPaise(bill.discount)}</dd>
            </div>
          </>
        )}
        <div className="flex justify-between text-[14px] font-bold">
          <dt>Total</dt>
          <dd className="tabular-nums">{formatPaise(bill.total)}</dd>
        </div>
        {bill.status === 'cancelled' ? (
          <p className="pt-1 text-center font-bold">CANCELLED</p>
        ) : (
          <>
            {paid.map((p) => (
              <div key={p.id} className="flex justify-between">
                <dt>Paid · {MODE_LABEL[p.mode]}</dt>
                <dd className="tabular-nums">{formatPaise(p.amount)}</dd>
              </div>
            ))}
            {left > 0 && (
              <div className="flex justify-between font-bold">
                <dt>Due</dt>
                <dd className="tabular-nums">{formatPaise(left)}</dd>
              </div>
            )}
          </>
        )}
      </dl>
      <p className="border-t border-dashed border-black pt-2 text-center">Thank you</p>
    </article>
  )
}
