import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { setVisitComplaint, setVisitDetails, setVisitNoCharge, setVisitStatus } from '../../data/visitRepo'
import { collectionByMode, formatPaise, modeBreakdown, type Bill } from '../../domain/billing'
import type { Patient } from '../../domain/types'
import { groupQueue, nextToCall, queueStats, type Visit, type VisitStatus } from '../../domain/visits'
import type { Vitals } from '../../domain/vitals'
import { db } from '../../lib/firebase'
import { SESSION_LABEL, sessionKeyFor, type OpSession } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { Stat, Stats } from '../../ui/Stats'
import { useClinic } from '../auth/AuthContext'
import { useFeatures } from '../plan/useFeatures'
import { useDayBills, useDayPayments } from '../billing/useBilling'
import { FollowUpsCard } from '../rx/FollowUpsCard'
import { SalaryDueCard } from '../staff/SalaryDueCard'
import { GetReadyCard } from '../setup/GetReadyCard'
import { QueueCard } from './QueueCard'
import { useDoctorChoice } from './useDoctors'
import { doctorIdOf } from '../../domain/doctors'
import { TokenSearch } from './TokenSearch'
import { useDayVisits, useGiveToken, type TokenResult } from './useVisits'

interface BillSaved {
  id: string
  billNo: string
  patientName: string
  total: number
  paid: number
  queued: boolean
}

function Section({ title, count, children, collapsible }: { title: string; count: number; children: ReactNode; collapsible?: boolean }) {
  const [open, setOpen] = useState(!collapsible)
  if (count === 0) return null
  return (
    <section className="mb-5">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-stone-700">
        {collapsible ? (
          <button type="button" className="flex min-h-11 items-center gap-2" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            <span aria-hidden>{open ? '▾' : '▸'}</span> {title} ({count})
          </button>
        ) : (
          <>
            {title} ({count})
          </>
        )}
      </h2>
      {open && <ul className="space-y-2">{children}</ul>}
    </section>
  )
}

export function TodayPage() {
  const { plus, pro } = useFeatures()
  const { clinic, actor, isOwner, member } = useClinic()
  const now = useNow()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const location = useLocation()
  const current = sessionKeyFor(now, clinic.sessionSplitHour)
  const [picked, setPicked] = useState<OpSession | null>(null)
  const session = picked ?? current.session
  const key = { date: current.date, session }

  const [doctorId, setDoctorId, doctors] = useDoctorChoice()
  const many = doctors.length > 1
  const dayVisits = useDayVisits(current.date)
  const visits = (dayVisits ?? []).filter((v) => v.session === session && doctorIdOf(v) === doctorId)
  const groups = groupQueue(visits)
  const stats = queueStats(visits)
  const next = nextToCall(visits)

  const dayBills = useDayBills(current.date)
  const dayPayments = useDayPayments(current.date)
  const billByVisit = new Map<string, Bill>()
  for (const b of dayBills ?? []) if (b.kind === 'op' && b.visitId && b.status === 'active') billByVisit.set(b.visitId, b)
  // Only once the day's bills have loaded, so nobody is wrongly shown as not billed.
  const notBilled = dayBills ? groups.done.filter((v) => !billByVisit.has(v.id) && !v.noCharge) : []
  const collected = collectionByMode(
    (dayPayments ?? []).filter((p) => p.session === session && doctorIdOf(p) === doctorId),
    'op',
  )

  const giveToken = useGiveToken()
  const [busyPatient, setBusyPatient] = useState<string | null>(null)
  const navState = location.state as { tokenGiven?: TokenResult; billSaved?: BillSaved } | null
  const [given, setGiven] = useState<TokenResult | null>(navState?.tokenGiven ?? null)
  const [billSaved, setBillSaved] = useState<BillSaved | null>(navState?.billSaved ?? null)
  const [error, setError] = useState('')

  // The "token given" message arrives once via navigation state; clear it so a refresh doesn't repeat it.
  useEffect(() => {
    if (location.state) navigate('.', { replace: true, state: null })
  }, [location.state, navigate])

  async function give(patient: Patient) {
    setBusyPatient(patient.id)
    setError('')
    try {
      setGiven(await giveToken(patient, key, doctorId))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusyPatient(null)
    }
  }

  async function write(p: Promise<unknown> | undefined) {
    if (!p) return
    setError('')
    try {
      await runWrite(p, online)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const status = (v: Visit, s: VisitStatus) => db && void write(setVisitStatus(db, clinic.id, actor, v, s))
  const complaint = (v: Visit, c: string) => db && void write(setVisitComplaint(db, clinic.id, v.id, c))
  const vitals = (v: Visit, x: Vitals) => db && void write(setVisitDetails(db, clinic.id, v.id, v.complaint, x))
  const noCharge = (v: Visit, r: string | null) => db && void write(setVisitNoCharge(db, clinic.id, v.id, r, member.name))
  const card = (v: Visit) => (
    <QueueCard
      key={v.id}
      visit={v}
      bill={billByVisit.get(v.id)}
      rx={plus}
      onStatus={(s) => status(v, s)}
      onComplaint={(c) => complaint(v, c)}
      onVitals={(x) => vitals(v, x)}
      onNoCharge={(r) => noCharge(v, r)}
    />
  )

  const dateLabel = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold md:text-2xl">Today's OP</h1>
          <p className="mt-0.5 text-sm text-stone-600">
            {dateLabel} · {SESSION_LABEL[session]} session
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-stone-200 p-1" role="radiogroup" aria-label="Session">
          {(['morning', 'evening'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={session === s}
              onClick={() => {
                setPicked(s === current.session ? null : s)
                setGiven(null)
              }}
              className={`min-h-11 rounded-md px-4 text-sm font-medium ${session === s ? 'bg-white text-stone-900 ring-1 ring-stone-200' : 'text-stone-600'}`}
            >
              {SESSION_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {many && (
        <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-stone-200 p-1" role="radiogroup" aria-label="Doctor">
          {doctors.map((d) => {
            const waiting = (dayVisits ?? []).filter(
              (v) => v.session === session && doctorIdOf(v) === d.id && v.status === 'waiting',
            ).length
            return (
              <button
                key={d.id}
                type="button"
                role="radio"
                aria-checked={doctorId === d.id}
                onClick={() => {
                  setDoctorId(d.id)
                  setGiven(null)
                }}
                className={`min-h-11 shrink-0 rounded-md px-3 text-left text-sm font-medium ${doctorId === d.id ? 'bg-white text-stone-900 ring-1 ring-stone-200' : 'text-stone-600'}`}
              >
                {d.name}
                <span className="block text-xs font-normal text-stone-600">
                  {[d.room, `${waiting} waiting`].filter(Boolean).join(' · ')}
                </span>
              </button>
            )
          })}
        </div>
      )}

      <Stats count={4} className="mb-4">
        <Stat label="Tokens" value={stats.patients} />
        <Stat label="To see" value={stats.waiting} />
        <Stat label="Done" value={stats.done} />
        <Stat label="OP collected" value={formatPaise(collected.total)}>
          {collected.total > 0 && modeBreakdown(collected)}
        </Stat>
      </Stats>

      {session !== current.session && (
        <div className="mb-4">
          <Notice tone="info">You are viewing the {SESSION_LABEL[session].toLowerCase()} session. New tokens will be added to it.</Notice>
        </div>
      )}

      {isOwner && dayVisits && <GetReadyCard hadToken={dayVisits.length > 0} />}
      {plus && dayVisits && <FollowUpsCard today={current.date} dayVisits={dayVisits} />}
      {pro && isOwner && <SalaryDueCard today={current.date} />}

      <div className="mb-4">
        <TokenSearch sessionVisits={visits} busyPatientId={busyPatient} onGive={(p) => void give(p)} />
      </div>

      {given && (
        <div className="mb-4 flex items-center gap-4 rounded-lg bg-brand-700 p-4 text-white" role="status">
          <div className="text-center">
            <p className="text-xs uppercase opacity-80">Token</p>
            <p className="text-4xl leading-none font-semibold tabular-nums">{given.token}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{given.patientName}</p>
            <p className="text-sm opacity-90">
              {given.queued
                ? 'Saved on this device. Will sync when online.'
                : many
                  ? `Added to ${doctors.find((d) => d.id === doctorId)?.name}'s queue.`
                  : 'Added to the queue.'}
            </p>
          </div>
          <button type="button" className="min-h-11 px-2 text-sm underline" onClick={() => setGiven(null)}>
            Dismiss
          </button>
        </div>
      )}

      {billSaved && (
        <div className="mb-4 flex items-center gap-3 rounded-lg bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200" role="status">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">
              Bill {billSaved.billNo} saved · {billSaved.patientName}
            </p>
            <p className="text-sm">
              {formatPaise(billSaved.paid)} received
              {billSaved.total > billSaved.paid ? ` · ${formatPaise(billSaved.total - billSaved.paid)} due` : ''}
              {billSaved.queued ? ' · saved on this device, will sync' : ''}
            </p>
          </div>
          <Link to={`/bills/${billSaved.id}`} className="inline-flex min-h-11 items-center text-sm font-semibold underline">
            Receipt
          </Link>
          <button type="button" className="min-h-11 px-1 text-sm underline" onClick={() => setBillSaved(null)}>
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {dayVisits === undefined ? (
        <p className="text-sm text-stone-600">Loading queue…</p>
      ) : visits.length === 0 ? (
        <div className="rounded-lg border border-dashed border-stone-300 bg-white p-6 text-center">
          <p className="font-medium">No tokens yet this session</p>
          <p className="mt-1 text-sm text-stone-600">Find a patient above and tap “Give token”, or register a new patient.</p>
        </div>
      ) : (
        <>
          {next && groups.withDoctor.length === 0 && (
            <div className="mb-4">
              <Button full onClick={() => status(next, 'with_doctor')}>
                Call next: token {next.token} · {next.patientName}
              </Button>
            </div>
          )}
          <Section title="With doctor" count={groups.withDoctor.length}>
            {groups.withDoctor.map(card)}
          </Section>
          <Section title="Waiting" count={groups.waiting.length}>
            {groups.waiting.map(card)}
          </Section>
          <Section title="Seen, not billed" count={notBilled.length}>
            {notBilled.map(card)}
          </Section>
          <Section title="Done" count={groups.done.length - notBilled.length} collapsible>
            {groups.done.filter((v) => !notBilled.includes(v)).map(card)}
          </Section>
          <Section title="Cancelled" count={groups.cancelled.length} collapsible>
            {groups.cancelled.map(card)}
          </Section>
        </>
      )}
    </div>
  )
}
