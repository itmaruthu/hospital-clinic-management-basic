import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { formatPaise, MODE_LABEL, PAYMENT_MODES } from '../../domain/billing'
import { shortDate } from '../../domain/audit'
import {
  addMonths,
  advanceOutstanding,
  buildPayslip,
  dateIn,
  daysInMonth,
  defaultPayrollMonth,
  employedOn,
  monthLabel,
  monthOf,
  monthSummary,
  payFor,
  salaryDueDate,
  summaryText,
  type Employee,
  type MonthSummary,
  type PayslipExtras,
  type PayTerms,
} from '../../domain/staff'
import { localDateKey } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { SelectField, TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'
import { useAdvances, useCheckIns, useEmployees, useMonthAttendance, usePayslips, usePayTerms, useStaffActions } from './useStaff'

export function PayrollPage() {
  const { pro } = useFeatures()
  if (!pro)
    return (
      <ProUpsell title="Payroll">Work out each person's salary from attendance, give payslips, and book salaries as expenses.</ProUpsell>
    )
  return <Payroll />
}

function Payroll() {
  const today = localDateKey(useNow())
  const [params, setParams] = useSearchParams()
  const asked = params.get('month') ?? ''
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= monthOf(today) ? asked : defaultPayrollMonth(today)
  const employees = useEmployees()
  const terms = usePayTerms()
  const attendance = useMonthAttendance(month)
  const checkins = useCheckIns(dateIn(month, 1), dateIn(month, daysInMonth(month))) ?? []
  const payslips = usePayslips()
  const advances = useAdvances()
  const [open, setOpen] = useState<string | null>(null)

  const start = dateIn(month, 1)
  const end = dateIn(month, daysInMonth(month))
  const upTo = month === monthOf(today) ? today : undefined
  const people = (employees ?? []).filter((e) => employedOn(e, end) || employedOn(e, start) || (e.joinedOn >= start && e.joinedOn <= end))
  const paidFor = (id: string) => (payslips ?? []).find((p) => p.employeeId === id && p.month === month && p.status === 'paid')
  const rows = people.map((e) => {
    const s = monthSummary(
      e,
      month,
      attendance?.[e.id]?.days,
      new Set(checkins.filter((c) => c.employeeId === e.id).map((c) => c.date)),
      upTo,
    )
    const t = terms?.[e.id]
    return { e, s, t, paid: paidFor(e.id), gross: t ? payFor(t, month, s).gross : 0 }
  })
  const unpaid = rows.filter((r) => !r.paid && r.t)
  const due = salaryDueDate(month)
  const loading = employees === undefined || terms === undefined || payslips === undefined || attendance === undefined

  return (
    <div className="max-w-2xl space-y-4">
      <Link to="/staff" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700">
        ‹ Staff
      </Link>
      <PageHeader title="Payroll" subtitle="Salaries from attendance. Paying books the salary as an expense." />
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          compact
          aria-label="Previous month"
          onClick={() => setParams({ month: addMonths(month, -1) }, { replace: true })}
        >
          ‹
        </Button>
        <h2 className="min-w-40 text-center font-semibold" aria-live="polite">
          {monthLabel(month)}
        </h2>
        <Button
          variant="ghost"
          compact
          aria-label="Next month"
          disabled={month >= monthOf(today)}
          onClick={() => setParams({ month: addMonths(month, 1) }, { replace: true })}
        >
          ›
        </Button>
      </div>
      {upTo && <Notice tone="info">This month is not over. Figures are up to today; pay early only for someone leaving.</Notice>}
      {!loading && unpaid.length > 0 && (
        <Notice tone={today > due ? 'error' : 'warning'}>
          {unpaid.length} to pay · {formatPaise(unpaid.reduce((s, r) => s + r.gross, 0))} before extras. {today > due ? 'Was due' : 'Due'}{' '}
          by {shortDate(due)}.
        </Notice>
      )}
      {loading ? (
        <p className="text-stone-600">Loading…</p>
      ) : rows.length === 0 ? (
        <Card>
          <p className="text-sm text-stone-600">
            Nobody on the staff register worked this month.{' '}
            <Link to="/staff/new" className="font-semibold text-brand-700 underline">
              Add staff
            </Link>
          </p>
        </Card>
      ) : (
        <ul className="space-y-3">
          {rows.map(({ e, s, t, paid, gross }) => (
            <li key={e.id} aria-label={e.name}>
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <Link to={`/staff/${e.id}`} className="font-semibold hover:underline">
                      {e.name}
                    </Link>
                    <p className="text-sm text-stone-600">{summaryText(s)}</p>
                    {s.unmarked > 0 && !paid && (
                      <p className="text-xs text-amber-800">{s.unmarked} days not marked are counted as present.</p>
                    )}
                  </div>
                  {paid ? (
                    <Link to={`/payslips/${paid.id}`} className="text-right">
                      <span className="block font-semibold text-emerald-800">Paid {formatPaise(paid.net)}</span>
                      <span className="block text-sm text-brand-700 underline">Payslip · {shortDate(paid.paidOn)}</span>
                    </Link>
                  ) : !t ? (
                    <Link to={`/staff/${e.id}`} className="text-sm font-semibold text-brand-700 underline">
                      Add pay
                    </Link>
                  ) : (
                    <div className="text-right">
                      <p className="font-semibold">{formatPaise(gross)}</p>
                      {open !== e.id && (
                        <Button compact onClick={() => setOpen(e.id)} aria-label={`Pay ${e.name}`}>
                          Pay
                        </Button>
                      )}
                    </div>
                  )}
                </div>
                {open === e.id && t && !paid && (
                  <PayForm
                    e={e}
                    terms={t}
                    month={month}
                    summary={s}
                    outstanding={advanceOutstanding(
                      (advances ?? []).filter((a) => a.employeeId === e.id),
                      (payslips ?? []).filter((p) => p.employeeId === e.id),
                    )}
                    today={today}
                    onClose={() => setOpen(null)}
                  />
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function PayForm(props: {
  e: Employee
  terms: PayTerms
  month: string
  summary: MonthSummary
  outstanding: number
  today: string
  onClose: () => void
}) {
  const { e, terms, month, summary, outstanding, today, onClose } = props
  const navigate = useNavigate()
  const online = useOnlineStatus()
  const actions = useStaffActions()
  const w = payFor(terms, month, summary)
  const [x, setX] = useState<PayslipExtras>({
    bonus: '',
    advanceRecovered: outstanding ? String(Math.min(outstanding, w.gross) / 100) : '',
    otherDeduction: '',
    deductionNote: '',
    mode: 'cash',
    paidOn: today,
  })
  const [errors, setErrors] = useState<Partial<Record<keyof PayslipExtras, string>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const preview = buildPayslip(e, terms, month, summary, x, outstanding, today)
  const set = <K extends keyof PayslipExtras>(k: K, v: PayslipExtras[K]) => setX((f) => ({ ...f, [k]: v }))

  async function pay(ev: FormEvent) {
    ev.preventDefault()
    setError('')
    setErrors(preview.errors)
    if (!preview.draft) return
    if (!online) {
      setError('Paying salary needs internet, so the payslip and the expense are saved together.')
      return
    }
    setBusy(true)
    try {
      const id = await actions.pay(preview.draft)
      navigate(`/payslips/${id}`, { state: { saved: `${e.name}'s salary for ${monthLabel(month)} is paid.` } })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <form onSubmit={(ev) => void pay(ev)} noValidate className="mt-4 space-y-4 border-t border-stone-100 pt-4">
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
        <dt className="text-stone-600">{terms.payType === 'monthly' ? 'Monthly salary' : 'Daily wage'}</dt>
        <dd className="text-right">{formatPaise(terms.amount)}</dd>
        <dt className="text-stone-600">Days paid</dt>
        <dd className="text-right">
          {w.payableDays} of {summary.employedDays}
        </dd>
        {w.unpaidDays > 0 && (
          <>
            <dt className="text-stone-600">
              Cut for {w.unpaidDays} unpaid day{w.unpaidDays === 1 ? '' : 's'} ({terms.freeLeaves} allowed)
            </dt>
            <dd className="text-right">− {formatPaise(w.cut)}</dd>
          </>
        )}
        <dt className="font-medium">Earned</dt>
        <dd className="text-right font-medium">{formatPaise(w.gross)}</dd>
      </dl>
      <div className="grid gap-3 sm:grid-cols-2">
        <TextField
          label="Bonus / incentive"
          prefix="₹"
          inputMode="numeric"
          value={x.bonus}
          onChange={(ev) => set('bonus', ev.target.value)}
          error={errors.bonus}
        />
        <TextField
          label="Advance to recover"
          prefix="₹"
          inputMode="numeric"
          value={x.advanceRecovered}
          onChange={(ev) => set('advanceRecovered', ev.target.value)}
          error={errors.advanceRecovered}
          hint={outstanding ? `${formatPaise(outstanding)} outstanding` : 'No advance outstanding'}
          disabled={!outstanding}
        />
        <TextField
          label="Other deduction"
          prefix="₹"
          inputMode="numeric"
          value={x.otherDeduction}
          onChange={(ev) => set('otherDeduction', ev.target.value)}
          error={errors.otherDeduction}
        />
        <TextField
          label="Deduction is for"
          value={x.deductionNote}
          onChange={(ev) => set('deductionNote', ev.target.value)}
          error={errors.deductionNote}
          placeholder="Professional tax"
        />
        <SelectField
          label="Paid by"
          value={x.mode}
          onChange={(ev) => set('mode', ev.target.value as PayslipExtras['mode'])}
          options={PAYMENT_MODES.map((m) => ({ value: m, label: m === 'other' ? 'Bank transfer / other' : MODE_LABEL[m] }))}
        />
        <TextField
          label="Paid on"
          type="date"
          max={today}
          value={x.paidOn}
          onChange={(ev) => set('paidOn', ev.target.value)}
          error={errors.paidOn}
        />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Mark paid {preview.draft ? formatPaise(preview.draft.net) : ''}
        </Button>
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="text-xs text-stone-600">The salary is added to Expenses. Give the payslip on or before the day you pay.</p>
    </form>
  )
}
