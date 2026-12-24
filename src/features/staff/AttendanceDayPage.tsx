import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { addDays } from '../../domain/stock'
import { DAY_CODES, DAY_LABEL, dayStatus, employedOn, JOB_LABEL, monthOf, type DayCode, type Employee } from '../../domain/staff'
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
import { DayChip } from './DayChip'
import { DAY_TONE, timeText } from './dayTone'
import { useCanMarkAttendance, useCheckIns, useEmployees, useMonthAttendance, useStaffActions } from './useStaff'

const SHORT: Record<DayCode, string> = { P: 'Present', A: 'Absent', H: 'Half day', L: 'Leave', O: 'Off', X: 'Holiday' }

/** The daily register: everyone on one screen, one tap per person. */
export function AttendanceDayPage() {
  const { pro } = useFeatures()
  const canMark = useCanMarkAttendance()
  if (!pro) return <ProUpsell title="Staff, attendance and payroll" />
  if (!canMark) return <Notice tone="info">The owner marks attendance at this clinic.</Notice>
  return <Register />
}

function Register() {
  const { isOwner } = useClinic()
  const today = localDateKey(useNow())
  const [params, setParams] = useSearchParams()
  // The desk marks today and yesterday; the owner any earlier day.
  const min = isOwner ? '2020-01-01' : addDays(today, -1)
  const asked = params.get('date') ?? today
  const date = asked >= min && asked <= today && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : today
  const employees = useEmployees()
  const attendance = useMonthAttendance(monthOf(date))
  const checkins = useCheckIns(date, date) ?? []
  const actions = useStaffActions()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)

  const people = (employees ?? []).filter((e) => employedOn(e, date) && (e.active || (e.leftOn && date <= e.leftOn)))
  const checkinOf = (id: string) => checkins.find((c) => c.employeeId === id)
  const statusOf = (e: Employee) => dayStatus(e, date, attendance?.[e.id]?.days, !!checkinOf(e.id))
  const unmarked = people.filter((e) => !statusOf(e).marked)

  async function mark(marks: { employeeId: string; code: DayCode | null }[], key: string) {
    setError('')
    setBusy(key)
    try {
      await actions.mark(date, marks)
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <Link to="/staff" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700">
        ‹ Staff
      </Link>
      <PageHeader title="Mark attendance" subtitle="Tap what applies. Days nobody marks count as present." />
      <div className="max-w-xs">
        <TextField
          label="Date"
          type="date"
          min={min}
          max={today}
          value={date}
          onChange={(e) => e.target.value && setParams({ date: e.target.value }, { replace: true })}
          hint={isOwner ? undefined : 'The desk can mark today and yesterday'}
        />
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {employees !== undefined && people.length === 0 ? (
        <Notice tone="info">Nobody was on the staff register on this day.</Notice>
      ) : (
        <Card>
          {unmarked.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-3">
              <p className="text-sm text-stone-700">{unmarked.length} not marked yet</p>
              <Button
                variant="secondary"
                compact
                busy={busy === 'all'}
                onClick={() =>
                  void mark(
                    unmarked.map((e) => ({ employeeId: e.id, code: statusOf(e).code })),
                    'all',
                  )
                }
              >
                Confirm the rest as shown
              </Button>
            </div>
          )}
          <ul className="divide-y divide-stone-100">
            {people.map((e) => {
              const s = statusOf(e)
              const ci = checkinOf(e.id)
              return (
                <li key={e.id} className="py-3">
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{e.name}</span>
                      <span className="block text-sm text-stone-600">
                        {e.job === 'other' ? e.jobNote : JOB_LABEL[e.job]}
                        {ci && ` · in at ${timeText(ci.at)}`}
                      </span>
                    </span>
                    <DayChip status={s} />
                  </div>
                  <div role="radiogroup" aria-label={`Attendance for ${e.name}`} className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                    {DAY_CODES.map((c) => {
                      const on = s.marked && s.code === c
                      return (
                        <button
                          key={c}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          aria-label={DAY_LABEL[c]}
                          disabled={busy === e.id}
                          onClick={() => void mark([{ employeeId: e.id, code: on ? null : c }], e.id)}
                          className={`min-h-11 rounded-lg px-2 text-sm font-semibold ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                            on ? DAY_TONE[c] + ' ring-2' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'
                          }`}
                        >
                          {SHORT[c]}
                        </button>
                      )
                    })}
                  </div>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 text-xs text-stone-600">Tap a marked choice again to clear it.</p>
        </Card>
      )}
    </div>
  )
}
