import { useEffect, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { setVisitComplaint, setVisitStatus } from '../../data/visitRepo'
import { collectionByMode, formatPaise, MODE_LABEL, type Bill } from '../../domain/billing'
import type { Patient } from '../../domain/types'
import { groupQueue, nextToCall, queueStats, type Visit, type VisitStatus } from '../../domain/visits'
import { db } from '../../lib/firebase'
import { SESSION_LABEL, sessionKeyFor, type OpSession } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { useDayBills, useDayPayments } from '../billing/useBilling'
import { QueueCard } from './QueueCard'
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
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold tracking-wide text-slate-500 uppercase">
        {collapsible ? (
          <button type="button" className="flex min-h-8 items-center gap-2" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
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
  const { clinic, actor } = useClinic()
  const now = useNow()
  const online = useOnlineStatus()
  const navigate = useNavigate()
  const location = useLocation()
  const current = sessionKeyFor(now, clinic.sessionSplitHour)
  const [picked, setPicked] = useState<OpSession | null>(null)
  const session = picked ?? current.session
  const key = { date: current.date, session }

  const dayVisits = useDayVisits(current.date)
  const visits = (dayVisits ?? []).filter((v) => v.session === session)
  const groups = groupQueue(visits)
  const stats = queueStats(visits)
  const next = nextToCall(visits)

  const dayBills = useDayBills(current.date)
  const dayPayments = useDayPayments(current.date)
  const billByVisit = new Map<string, Bill>()
  for (const b of dayBills ?? []) if (b.kind === 'op' && b.visitId && b.status === 'active') billByVisit.set(b.visitId, b)
  const collected = collectionByMode((dayPayments ?? []).filter((p) => p.session === session), 'op')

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
      setGiven(await giveToken(patient, key))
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
  const card = (v: Visit) => (
    <QueueCard key={v.id} visit={v} bill={billByVisit.get(v.id)} onStatus={(s) => status(v, s)} onComplaint={(c) => complaint(v, c)} />
  )

  const dateLabel = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold md:text-2xl">Today's OP</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {dateLabel} · {SESSION_LABEL[session]} session
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-slate-100 p-1" role="radiogroup" aria-label="Session">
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
              className={`min-h-10 rounded-md px-4 text-sm font-medium ${session === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
            >
              {SESSION_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Tokens', String(stats.patients)],
          ['Waiting', String(stats.waiting)],
          ['Done', String(stats.done)],
          ['OP collected', formatPaise(collected.total)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200" data-stat={label}>
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
            {label === 'OP collected' && collected.total > 0 && (
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {(['cash', 'upi', 'card', 'other'] as const)
                  .filter((m) => collected[m] > 0)
                  .map((m) => `${MODE_LABEL[m]} ${formatPaise(collected[m])}`)
                  .join(' · ')}
              </p>
            )}
          </div>
        ))}
      </div>

      {session !== current.session && (
        <div className="mb-4">
          <Notice tone="info">
            You are viewing the {SESSION_LABEL[session].toLowerCase()} session. New tokens will be added to it.
          </Notice>
        </div>
      )}

      <div className="mb-4">
        <TokenSearch sessionVisits={visits} busyPatientId={busyPatient} onGive={(p) => void give(p)} />
      </div>

      {given && (
        <div className="mb-4 flex items-center gap-4 rounded-xl bg-brand-700 p-4 text-white" role="status">
          <div className="text-center">
            <p className="text-xs uppercase opacity-80">Token</p>
            <p className="text-4xl leading-none font-bold tabular-nums">{given.token}</p>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{given.patientName}</p>
            <p className="text-sm opacity-90">{given.queued ? 'Saved on this device. Will sync when online.' : 'Added to the queue.'}</p>
          </div>
          <button type="button" className="min-h-11 px-2 text-sm underline" onClick={() => setGiven(null)}>
            Dismiss
          </button>
        </div>
      )}

      {billSaved && (
        <div className="mb-4 flex items-center gap-3 rounded-xl bg-emerald-50 p-4 text-emerald-900 ring-1 ring-emerald-200" role="status">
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
            View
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
        <p className="text-sm text-slate-500">Loading queue…</p>
      ) : visits.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center">
          <p className="font-medium">No tokens yet this session</p>
          <p className="mt-1 text-sm text-slate-500">Find a patient above and tap “Give token”, or register a new patient.</p>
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
          <Section title="Done" count={groups.done.length} collapsible>
            {groups.done.map(card)}
          </Section>
          <Section title="Cancelled" count={groups.cancelled.length} collapsible>
            {groups.cancelled.map(card)}
          </Section>
        </>
      )}
    </div>
  )
}
