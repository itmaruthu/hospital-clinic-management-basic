import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { dayStatus, JOB_LABEL, monthOf, type Employee } from '../../domain/staff'
import { localDateKey } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'
import { DayChip } from './DayChip'
import { timeText } from './dayTone'
import { useCanMarkAttendance, useCheckIns, useEmployees, useMonthAttendance, usePayslips, useStaffActions } from './useStaff'
import { formatPaise } from '../../domain/billing'
import { monthLabel } from '../../domain/staff'

export function StaffPage() {
  const { pro } = useFeatures()
  if (!pro) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Staff & attendance" />
        <ProUpsell title="Staff, attendance and payroll">
          Keep a register of everyone who works here (even those without the app), mark daily attendance, and work out salaries with
          payslips.
        </ProUpsell>
      </div>
    )
  }
  return <StaffHome />
}

function StaffHome() {
  const { clinic, user, isOwner } = useClinic()
  const today = localDateKey(useNow())
  const location = useLocation()
  const saved = (location.state as { saved?: string } | null)?.saved
  const employees = useEmployees()
  const attendance = useMonthAttendance(monthOf(today))
  const checkins = useCheckIns(today, today) ?? []
  const canMark = useCanMarkAttendance()
  const actions = useStaffActions()
  const [showLeft, setShowLeft] = useState(false)
  const [error, setError] = useState('')
  const [deskCanMark, setDeskCanMark] = useState<boolean | null>(null)

  const active = (employees ?? []).filter((e) => e.active)
  const left = (employees ?? []).filter((e) => !e.active)
  const checkinOf = (id: string) => checkins.find((c) => c.employeeId === id)
  const statusOf = (e: Employee) => dayStatus(e, today, attendance?.[e.id]?.days, !!checkinOf(e.id))
  const statuses = active.map(statusOf)
  const absent = statuses.filter((s) => s.code === 'A').length
  const notMarked = statuses.filter((s) => !s.marked && !s.checkedIn && s.code === 'P').length
  const me = active.find((e) => e.uid === user.uid)
  const deskSetting = deskCanMark ?? clinic.staffCanMarkAttendance !== false

  async function tapIn(e: Employee) {
    setError('')
    try {
      await actions.checkIn(e.id, today)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <PageHeader
        title="Staff & attendance"
        subtitle={new Date(today + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })}
        action={
          isOwner && (
            <Link
              to="/staff/new"
              className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
            >
              Add staff
            </Link>
          )
        }
      />
      {saved && <Notice tone="success">{saved}</Notice>}
      {error && <Notice tone="error">{error}</Notice>}

      {me && (
        <Card>
          {checkinOf(me.id) ? (
            <p className="font-medium">You checked in at {timeText(checkinOf(me.id)!.at)} today.</p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-medium">Mark your attendance for today</p>
              <Button onClick={() => void tapIn(me)}>I'm here</Button>
            </div>
          )}
        </Card>
      )}

      <Card
        title="Today"
        action={
          canMark &&
          active.length > 0 && (
            <Link to="/staff/attendance" className="inline-flex min-h-11 items-center text-sm font-semibold text-brand-700 underline">
              Mark attendance
            </Link>
          )
        }
      >
        {employees === undefined ? (
          <p className="text-sm text-stone-600">Loading…</p>
        ) : active.length === 0 ? (
          <p className="text-sm text-stone-600">
            {isOwner ? 'Add the people who work here, including those who never use the app.' : 'The owner has not added staff yet.'}
          </p>
        ) : (
          <>
            <p className="mb-2 text-sm text-stone-700">
              {active.length} staff · {absent} absent{notMarked > 0 && ` · ${notMarked} not marked (counted as present)`}
            </p>
            <ul className="-mx-2 divide-y divide-stone-100">
              {active.map((e, i) => (
                <li key={e.id}>
                  <Link
                    to={`/staff/${e.id}`}
                    className="flex min-h-14 items-center justify-between gap-3 rounded-md px-2 py-2 hover:bg-stone-50"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{e.name}</span>
                      <span className="block text-sm text-stone-600">
                        {e.job === 'other' ? e.jobNote : JOB_LABEL[e.job]}
                        {checkinOf(e.id) && ` · in at ${timeText(checkinOf(e.id)!.at)}`}
                      </span>
                    </span>
                    <DayChip status={statuses[i]} />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {left.length > 0 && (
          <div className="mt-3 border-t border-stone-100 pt-2">
            <Button variant="ghost" compact onClick={() => setShowLeft((v) => !v)} aria-expanded={showLeft}>
              {showLeft ? 'Hide' : 'Show'} staff who left ({left.length})
            </Button>
            {showLeft && (
              <ul className="-mx-2 divide-y divide-stone-100">
                {left.map((e) => (
                  <li key={e.id}>
                    <Link
                      to={`/staff/${e.id}`}
                      className="flex min-h-12 items-center justify-between gap-3 rounded-md px-2 py-2 text-stone-600 hover:bg-stone-50"
                    >
                      <span>{e.name}</span>
                      <span className="text-sm">Left {e.leftOn}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

      {isOwner && (
        <Card>
          <Link to="/payroll" className="flex min-h-14 items-center justify-between gap-3 rounded-md px-2 py-2 hover:bg-stone-50">
            <span>
              <span className="block font-medium">Payroll</span>
              <span className="block text-sm text-stone-600">Salaries from attendance, advances and payslips</span>
            </span>
            <span aria-hidden className="text-stone-400">
              ›
            </span>
          </Link>
        </Card>
      )}

      {me && !isOwner && <MyPayslips />}

      {isOwner && (
        <Card title="Settings">
          <label className="flex min-h-11 items-start gap-3">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 accent-brand-700"
              checked={deskSetting}
              onChange={(e) => {
                const v = e.target.checked
                setDeskCanMark(v)
                actions.setDeskCanMark(v).catch((err: unknown) => {
                  setDeskCanMark(null)
                  setError(friendlyError(err))
                })
              }}
            />
            <span>
              <span className="block font-medium">The desk can mark attendance</span>
              <span className="block text-sm text-stone-600">
                Staff logins can mark today and yesterday. Salaries stay visible only to you.
              </span>
            </span>
          </label>
        </Card>
      )}
    </div>
  )
}

function MyPayslips() {
  const payslips = (usePayslips() ?? []).filter((p) => p.status === 'paid')
  return (
    <Card title="My payslips">
      {payslips.length === 0 ? (
        <p className="text-sm text-stone-600">No payslips yet.</p>
      ) : (
        <ul className="-mx-2 divide-y divide-stone-100">
          {payslips.map((p) => (
            <li key={p.id}>
              <Link
                to={`/payslips/${p.id}`}
                className="flex min-h-12 items-center justify-between gap-3 rounded-md px-2 py-2 hover:bg-stone-50"
              >
                <span>{monthLabel(p.month)}</span>
                <span className="font-semibold">{formatPaise(p.net)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
