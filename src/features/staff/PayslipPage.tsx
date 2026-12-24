import { useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { formatPaise, MODE_LABEL } from '../../domain/billing'
import { shortDate } from '../../domain/audit'
import { DAY_CODES, DAY_LABEL, monthLabel, payslipText, type Payslip } from '../../domain/staff'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { useEmployees, usePayslips, useStaffActions } from './useStaff'

/** A paid month as a wage slip: print, WhatsApp, or cancel if paid by mistake (owner). */
export function PayslipPage() {
  const { id } = useParams()
  const payslips = usePayslips()
  if (!payslips) return <p className="text-stone-600">Loading…</p>
  const p = payslips.find((x) => x.id === id)
  if (!p) return <Notice tone="error">Payslip not found.</Notice>
  return <PayslipView p={p} />
}

function PayslipView({ p }: { p: Payslip }) {
  const { clinic, isOwner } = useClinic()
  const location = useLocation()
  const saved = (location.state as { saved?: string } | null)?.saved
  const employees = useEmployees() ?? []
  const phone = employees.find((e) => e.id === p.employeeId)?.phone
  const actions = useStaffActions()
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const counts = DAY_CODES.filter((c) => p.counts[c] > 0)
    .map((c) => `${DAY_LABEL[c]} ${p.counts[c]}`)
    .join(' · ')
  const row = (label: string, value: string, strong = false) => (
    <div className={`flex justify-between gap-4 py-1.5 ${strong ? 'font-semibold' : ''}`}>
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )

  async function cancel() {
    if (!reason.trim()) {
      setError('Write why this payslip is cancelled')
      return
    }
    setError('')
    try {
      await actions.cancelPayslip(p, reason)
      setCancelling(false)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <div className="max-w-xl space-y-4">
      <Link
        to={isOwner ? `/payroll?month=${p.month}` : '/staff'}
        className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 print:hidden"
      >
        ‹ {isOwner ? 'Payroll' : 'Staff'}
      </Link>
      {saved && (
        <div className="print:hidden">
          <Notice tone="success">{saved}</Notice>
        </div>
      )}
      {p.status === 'cancelled' && <Notice tone="error">Cancelled: {p.cancelReason}</Notice>}
      <article aria-label="Payslip" className="rounded-lg border border-stone-200 bg-white p-5 print:border-0 print:p-0">
        <header className="border-b border-stone-200 pb-3">
          <p className="text-lg font-semibold">{clinic.name}</p>
          {clinic.address && <p className="text-sm text-stone-600">{clinic.address}</p>}
          <h1 className="mt-2 font-semibold">Salary slip · {monthLabel(p.month)}</h1>
        </header>
        <div className="border-b border-stone-200 py-3 text-sm">
          <p className="font-medium">{p.employeeName}</p>
          <p className="text-stone-600">{p.job}</p>
          <p className="mt-1 text-stone-600">{counts}</p>
        </div>
        <dl className="divide-y divide-stone-100 text-sm">
          {row(p.payType === 'monthly' ? 'Monthly salary' : 'Daily wage', formatPaise(p.rate))}
          {row('Days paid', `${p.payableDays} of ${p.employedDays}`)}
          {p.unpaidDays > 0 && row(`Unpaid days (${p.freeLeaves} allowed)`, `${p.unpaidDays} · − ${formatPaise(p.cut)}`)}
          {row('Earned', formatPaise(p.gross))}
          {p.bonus > 0 && row('Bonus / incentive', formatPaise(p.bonus))}
          {p.advanceRecovered > 0 && row('Less advance', `− ${formatPaise(p.advanceRecovered)}`)}
          {p.otherDeduction > 0 && row(`Less ${p.deductionNote}`, `− ${formatPaise(p.otherDeduction)}`)}
          {row('Paid', formatPaise(p.net), true)}
        </dl>
        <p className="mt-3 text-sm text-stone-600">
          Paid by {p.mode === 'other' ? 'bank transfer / other' : MODE_LABEL[p.mode]} on {shortDate(p.paidOn)} · {p.createdByName}
        </p>
        <div className="mt-10 hidden grid-cols-2 gap-8 text-sm print:grid">
          <p className="border-t border-stone-400 pt-1">Employer</p>
          <p className="border-t border-stone-400 pt-1">Received by {p.employeeName}</p>
        </div>
      </article>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2 print:hidden">
        <Button onClick={() => window.print()}>Print</Button>
        <a
          href={`https://wa.me/${phone ? '91' + phone : ''}?text=${encodeURIComponent(payslipText(p, clinic.name))}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
        >
          Send on WhatsApp
        </a>
        {isOwner && p.status === 'paid' && !cancelling && (
          <Button variant="ghost" onClick={() => setCancelling(true)}>
            Cancel payslip
          </Button>
        )}
      </div>
      {cancelling && (
        <div className="space-y-3 rounded-lg border border-red-200 bg-white p-4 print:hidden">
          <TextField label="Why cancel? (paid by mistake, wrong amount…)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <p className="text-sm text-stone-600">The salary expense is cancelled too. You can then pay this month again.</p>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => void cancel()}>
              Cancel payslip
            </Button>
            <Button variant="secondary" onClick={() => setCancelling(false)}>
              Keep
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
