import { useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { formatPaise } from '../../domain/billing'
import {
  addMonths,
  dateIn,
  DAY_LABEL,
  daysInMonth,
  dayStatus,
  employedOn,
  JOB_LABEL,
  monthLabel,
  monthOf,
  monthSummary,
  payFor,
  payToForm,
  summaryText,
  validatePay,
  weekdayOf,
  WEEKDAYS,
  type Employee,
  type PayForm,
} from '../../domain/staff'
import { formatLocalPhone } from '../../lib/format'
import { localDateKey } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'
import { DAY_TONE } from './dayTone'
import { PayFields } from './PayFields'
import {
  useAdvances,
  useCheckIns,
  useEmployees,
  useMembers,
  useMonthAttendance,
  usePayslips,
  usePayTerms,
  useStaffActions,
} from './useStaff'
import { MODE_LABEL, PAYMENT_MODES, parseRupees } from '../../domain/billing'
import { shortDate } from '../../domain/audit'
import { SelectField } from '../../ui/Field'
import { advanceOutstanding, type Advance } from '../../domain/staff'

export function EmployeePage() {
  const { id } = useParams()
  const { pro } = useFeatures()
  const employees = useEmployees()
  if (!pro) return <ProUpsell title="Staff, attendance and payroll" />
  if (!employees) return <p className="text-stone-600">Loading…</p>
  const e = employees.find((x) => x.id === id)
  if (!e) return <Notice tone="error">This person is not on the staff register.</Notice>
  return <EmployeeDetails e={e} />
}

function EmployeeDetails({ e }: { e: Employee }) {
  const { isOwner } = useClinic()
  const today = localDateKey(useNow())
  const location = useLocation()
  const saved = (location.state as { saved?: string } | null)?.saved
  const [month, setMonth] = useState(monthOf(today))
  const attendance = useMonthAttendance(month)
  const checkins = useCheckIns(dateIn(month, 1), dateIn(month, daysInMonth(month))) ?? []
  const members = useMembers() ?? []
  const marks = attendance?.[e.id]?.days
  const checkinDays = new Set(checkins.filter((c) => c.employeeId === e.id).map((c) => c.date))
  const upTo = month === monthOf(today) ? today : undefined
  const summary = monthSummary(e, month, marks, checkinDays, upTo)
  const login = members.find((m) => m.uid === e.uid)
  const firstDay = weekdayOf(dateIn(month, 1))
  const job = e.job === 'other' ? e.jobNote : JOB_LABEL[e.job]

  return (
    <div className="max-w-2xl space-y-4">
      <Link to="/staff" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700">
        ‹ Staff
      </Link>
      <PageHeader
        title={e.name}
        subtitle={e.active ? job : `${job} · left on ${e.leftOn}`}
        action={
          isOwner && (
            <Link
              to={`/staff/${e.id}/edit`}
              className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold hover:bg-stone-50"
            >
              Change details
            </Link>
          )
        }
      />
      {saved && <Notice tone="success">{saved}</Notice>}

      <Card>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          <dt className="text-stone-600">Mobile</dt>
          <dd>
            {e.phone ? (
              <a href={`tel:+91${e.phone}`} className="text-brand-700 underline">
                {formatLocalPhone(e.phone)}
              </a>
            ) : (
              '—'
            )}
          </dd>
          <dt className="text-stone-600">Joined</dt>
          <dd>{e.joinedOn || '—'}</dd>
          <dt className="text-stone-600">Weekly off</dt>
          <dd>{e.weeklyOff >= 0 ? WEEKDAYS[e.weeklyOff] : 'No fixed day'}</dd>
          <dt className="text-stone-600">App login</dt>
          <dd>{login ? login.name : 'None'}</dd>
        </dl>
      </Card>

      <Card
        title="Attendance"
        action={
          <div className="flex items-center gap-1">
            <Button variant="ghost" compact aria-label="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))}>
              ‹
            </Button>
            <span className="min-w-32 text-center text-sm font-medium" aria-live="polite">
              {monthLabel(month)}
            </span>
            <Button
              variant="ghost"
              compact
              aria-label="Next month"
              disabled={month >= monthOf(today)}
              onClick={() => setMonth((m) => addMonths(m, 1))}
            >
              ›
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-7 gap-1 text-center text-xs" role="list" aria-label={`Attendance for ${monthLabel(month)}`}>
          {WEEKDAYS.map((d) => (
            <div key={d} className="py-1 font-medium text-stone-600" aria-hidden>
              {d.slice(0, 2)}
            </div>
          ))}
          {Array.from({ length: firstDay }, (_, i) => (
            <div key={`b${i}`} aria-hidden />
          ))}
          {Array.from({ length: daysInMonth(month) }, (_, i) => {
            const date = dateIn(month, i + 1)
            if (date > today || !employedOn(e, date)) {
              return (
                <div key={date} className="rounded-md py-2 text-stone-500" aria-hidden>
                  {i + 1}
                </div>
              )
            }
            const s = dayStatus(e, date, marks, checkinDays.has(date))
            const unmarked = !s.marked && !s.checkedIn && s.code === 'P'
            return (
              <div
                key={date}
                role="listitem"
                aria-label={`${i + 1}: ${unmarked ? 'not marked' : DAY_LABEL[s.code]}`}
                title={unmarked ? 'Not marked (counts as present)' : DAY_LABEL[s.code]}
                className={`rounded-md py-1.5 ring-1 ${unmarked ? 'bg-white text-stone-600 ring-stone-200' : DAY_TONE[s.code]}`}
              >
                <span className="block font-medium">{i + 1}</span>
                <span className="block text-[10px] font-semibold">{unmarked ? '·' : s.code === 'H' ? '½' : s.code}</span>
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-sm">{summaryText(summary) || 'No working days yet this month.'}</p>
        {summary.unmarked > 0 && <p className="text-xs text-stone-600">{summary.unmarked} days not marked are counted as present.</p>}
        <p className="mt-1 text-xs text-stone-600">P present · A absent · ½ half day · L paid leave · O weekly off · X holiday</p>
      </Card>

      {isOwner && <PayCard e={e} month={month} summary={summary} />}
      {isOwner && <AdvancesCard e={e} today={today} />}
      {isOwner && <LeftCard e={e} today={today} />}
    </div>
  )
}

function PayCard({ e, month, summary }: { e: Employee; month: string; summary: ReturnType<typeof monthSummary> }) {
  const payTerms = usePayTerms()
  const terms = payTerms?.[e.id]
  const actions = useStaffActions()
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<PayForm>(payToForm(undefined))
  const [errors, setErrors] = useState<Partial<Record<keyof PayForm, string>>>({})
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function save(ev: FormEvent) {
    ev.preventDefault()
    const r = validatePay(form)
    setErrors(r.errors)
    if (!r.terms) return
    setBusy(true)
    try {
      const res = await actions.setPay(e, r.terms)
      setEditing(false)
      setMessage({ tone: 'success', text: res === 'synced' ? 'Pay saved.' : 'Pay saved. Will sync when online.' })
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  const working = terms ? payFor(terms, month, summary) : null
  return (
    <Card
      title="Pay (only you see this)"
      action={
        !editing &&
        payTerms !== undefined && (
          <Button
            variant="ghost"
            compact
            onClick={() => {
              setForm(payToForm(terms))
              setErrors({})
              setMessage(null)
              setEditing(true)
            }}
          >
            {terms ? 'Change pay' : 'Add pay'}
          </Button>
        )
      }
    >
      {message && (
        <div className="mb-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      {editing ? (
        <form onSubmit={(ev) => void save(ev)} noValidate className="space-y-3">
          <PayFields value={form} onChange={setForm} errors={errors} />
          <div className="flex gap-2">
            <Button type="submit" busy={busy}>
              Save pay
            </Button>
            <Button variant="secondary" onClick={() => setEditing(false)}>
              Close
            </Button>
          </div>
        </form>
      ) : payTerms === undefined ? (
        <p className="text-sm text-stone-600">Loading…</p>
      ) : !terms ? (
        <p className="text-sm text-stone-600">No pay set yet. Add it to work out the salary each month.</p>
      ) : (
        <div className="space-y-1 text-sm">
          <p>
            <span className="font-semibold">{formatPaise(terms.amount)}</span> {terms.payType === 'monthly' ? 'a month' : 'a day'}
            {terms.payType === 'monthly' && ` · ${terms.freeLeaves} leave day${terms.freeLeaves === 1 ? '' : 's'} a month without a cut`}
          </p>
          {working && (
            <p className="text-stone-700">
              {monthLabel(month)} so far: {working.payableDays} paid day{working.payableDays === 1 ? '' : 's'}
              {working.unpaidDays > 0 && `, ${working.unpaidDays} cut`} →{' '}
              <span className="font-semibold">{formatPaise(working.gross)}</span>
            </p>
          )}
        </div>
      )}
    </Card>
  )
}

function LeftCard({ e, today }: { e: Employee; today: string }) {
  const actions = useStaffActions()
  const [date, setDate] = useState(today)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  async function run(leftOn: string) {
    setError('')
    try {
      await actions.setLeft(e, leftOn)
      setOpen(false)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <Card>
      {error && (
        <div className="mb-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {!e.active ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-stone-700">Left on {e.leftOn}. Attendance and pay stop after that day.</p>
          <Button variant="secondary" onClick={() => void run('')}>
            Working here again
          </Button>
        </div>
      ) : open ? (
        <div className="space-y-3">
          <div className="max-w-xs">
            <TextField
              label="Last working day"
              type="date"
              max={today}
              min={e.joinedOn || undefined}
              value={date}
              onChange={(ev) => setDate(ev.target.value)}
            />
          </div>
          <p className="text-sm text-stone-700">Final pay must be given within 2 working days of the last day.</p>
          <div className="flex gap-2">
            <Button variant="danger" disabled={!date} onClick={() => void run(date)}>
              Mark {e.name} as left
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Keep
            </Button>
          </div>
        </div>
      ) : (
        <Button variant="ghost" compact onClick={() => setOpen(true)}>
          {e.name} has left
        </Button>
      )}
    </Card>
  )
}

function AdvancesCard({ e, today }: { e: Employee; today: string }) {
  const advances = (useAdvances() ?? []).filter((a) => a.employeeId === e.id)
  const payslips = (usePayslips() ?? []).filter((p) => p.employeeId === e.id)
  const outstanding = advanceOutstanding(advances, payslips)
  const actions = useStaffActions()
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState('')
  const [mode, setMode] = useState<Advance['mode']>('cash')
  const [date, setDate] = useState(today)
  const [note, setNote] = useState('')
  const [errors, setErrors] = useState<{ amount?: string; date?: string }>({})
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  async function give(ev: FormEvent) {
    ev.preventDefault()
    const p = parseRupees(amount)
    const errs = {
      amount: p === null || p <= 0 || p % 100 !== 0 ? 'Enter whole rupees, like 2000' : undefined,
      date: !date || date > today ? 'Choose the date given' : undefined,
    }
    setErrors(errs)
    if (errs.amount || errs.date || p === null) return
    setBusy(true)
    try {
      const r = await actions.giveAdvance(e, { date, amount: p, mode, note: note.trim().slice(0, 100) })
      setOpen(false)
      setAmount('')
      setNote('')
      setMessage({
        tone: 'success',
        text: `Advance of ${formatPaise(p)} recorded${r === 'queued' ? '; will sync when online' : ''}. It is added to Expenses as salary.`,
      })
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card
      title="Advances"
      action={
        !open && (
          <Button variant="ghost" compact onClick={() => setOpen(true)}>
            Give advance
          </Button>
        )
      }
    >
      {message && (
        <div className="mb-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      <p className="text-sm">
        Outstanding: <span className="font-semibold">{formatPaise(outstanding)}</span>
        {outstanding > 0 && <span className="text-stone-600"> · recovered from the next salary</span>}
      </p>
      {open && (
        <form onSubmit={(ev) => void give(ev)} noValidate className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField
              label="Amount"
              prefix="₹"
              inputMode="numeric"
              value={amount}
              onChange={(ev) => setAmount(ev.target.value)}
              error={errors.amount}
            />
            <SelectField
              label="Paid by"
              value={mode}
              onChange={(ev) => setMode(ev.target.value as Advance['mode'])}
              options={PAYMENT_MODES.map((m) => ({ value: m, label: MODE_LABEL[m] }))}
            />
            <TextField
              label="Date given"
              type="date"
              max={today}
              value={date}
              onChange={(ev) => setDate(ev.target.value)}
              error={errors.date}
            />
            <TextField label="Note (optional)" value={note} onChange={(ev) => setNote(ev.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" busy={busy}>
              Give advance
            </Button>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Close
            </Button>
          </div>
        </form>
      )}
      {advances.length > 0 && (
        <ul className="mt-3 divide-y divide-stone-100 text-sm">
          {advances.map((a) => (
            <li key={a.id} className="flex justify-between gap-3 py-1.5">
              <span>
                {shortDate(a.date)}
                {a.note && <span className="text-stone-600"> · {a.note}</span>}
              </span>
              <span className="tabular-nums">{formatPaise(a.amount)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
