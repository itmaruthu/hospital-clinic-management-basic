import { useEffect, useState } from 'react'
import { APP_NAME } from '../../config/app'
import type { Firestore } from 'firebase/firestore'
import { changePlan, listClinics, type ClinicSummary, type PlanChange } from '../../data/adminRepo'
import { recentFeedback, recentProblems } from '../../data/feedbackRepo'
import { planAccess, planLabel } from '../../domain/plan'
import { getSpecialty } from '../../domain/specialties'
import { TIER_INFO, TIERS, type Tier } from '../../domain/tiers'
import { db } from '../../lib/firebase'
import { formatPhone } from '../../lib/format'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { SelectField, TextField } from '../../ui/Field'
import { FullScreen, LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { Stat, Stats } from '../../ui/Stats'
import { useAuth } from '../auth/AuthContext'
import { LoginPage } from '../auth/LoginPage'

const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function addMonths(from: Date, months: number) {
  const d = new Date(from)
  d.setMonth(d.getMonth() + months)
  return d
}

/** Platform admin: every clinic that signed up, and its plan. */
export function AdminPage() {
  const { state, isAdmin, refreshClaims, signOut } = useAuth()

  if (state.status === 'unconfigured' || state.status === 'loading' || (state.status !== 'signedOut' && isAdmin === undefined))
    return <LoadingScreen />
  if (state.status === 'signedOut') return <LoginPage />
  if (!isAdmin) {
    return (
      <FullScreen>
        <h1 className="text-xl font-semibold">Not an admin</h1>
        <p className="mt-2 mb-6 text-sm text-stone-600">
          This login is not allowed to manage clinics. If you were just made an admin, check again.
        </p>
        <div className="flex gap-2">
          <Button onClick={() => void refreshClaims()}>Check again</Button>
          <Button variant="secondary" onClick={() => void signOut()}>
            Sign out
          </Button>
        </div>
      </FullScreen>
    )
  }
  return <AdminHome onSignOut={() => void signOut()} />
}

type Tab = 'clinics' | 'feedback' | 'problems'

function AdminHome({ onSignOut }: { onSignOut: () => void }) {
  const [tab, setTab] = useState<Tab>('clinics')
  return (
    <div className="min-h-full bg-stone-50">
      <header className="flex h-14 items-center justify-between border-b border-stone-200 bg-white px-4 md:px-8">
        <span className="font-semibold text-brand-800">{APP_NAME} admin</span>
        <Button variant="secondary" onClick={onSignOut}>
          Sign out
        </Button>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-6 md:px-8">
        <div role="tablist" aria-label="Admin" className="mb-4 flex gap-2">
          {(
            [
              ['clinics', 'Clinics'],
              ['feedback', 'Feedback'],
              ['problems', 'Problems'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`rounded-full px-3 py-1.5 text-sm ring-1 ${tab === id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'clinics' ? <ClinicList /> : tab === 'feedback' ? <FeedbackList /> : <ProblemList />}
      </main>
    </div>
  )
}

const when = (t: { toDate?: () => Date } | undefined) =>
  t?.toDate?.().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) ?? ''

function useAdminList<T>(load: (db: Firestore) => Promise<T[]>) {
  const [rows, setRows] = useState<T[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!db) return
    let live = true
    load(db).then(
      (r) => live && setRows(r),
      (e) => live && setError(friendlyError(e)),
    )
    return () => {
      live = false
    }
    // `load` is a module-level function.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return { rows, error }
}

function FeedbackList() {
  const { rows, error } = useAdminList(recentFeedback)
  if (error) return <Notice tone="error">{error}</Notice>
  if (!rows) return <p className="text-sm text-stone-600">Loading…</p>
  if (rows.length === 0)
    return <p className="py-6 text-center text-sm text-stone-600">No feedback yet. Clinics send it from More → Help & feedback.</p>
  return (
    <ul className="divide-y divide-stone-100 rounded-lg bg-white border border-stone-200" aria-label="Feedback">
      {rows.map((f) => (
        <li key={f.id} className="p-3 md:p-4" data-feedback>
          <p className="whitespace-pre-wrap">{f.message}</p>
          <p className="mt-1 text-xs text-stone-600">
            {f.clinicName} · {f.name} ({f.role}) · {when(f.at)} · v{f.version}
          </p>
        </li>
      ))}
    </ul>
  )
}

function ProblemList() {
  const { rows, error } = useAdminList(recentProblems)
  if (error) return <Notice tone="error">{error}</Notice>
  if (!rows) return <p className="text-sm text-stone-600">Loading…</p>
  if (rows.length === 0)
    return <p className="py-6 text-center text-sm text-stone-600">No problems reported. App crashes and unexpected errors show up here.</p>
  return (
    <ul className="divide-y divide-stone-100 rounded-lg bg-white border border-stone-200" aria-label="Problems">
      {rows.map((p) => (
        <li key={p.id} className="p-3 md:p-4">
          <p className="font-mono text-sm break-words text-red-800">{p.message}</p>
          <p className="mt-1 text-xs text-stone-600">
            {p.path} · {when(p.at)} · v{p.version} · clinic {p.clinicId || '—'}
          </p>
          {p.stack && (
            <details className="mt-1">
              <summary className="cursor-pointer text-xs text-stone-600">Details</summary>
              <pre className="mt-1 max-h-48 overflow-auto rounded bg-stone-50 p-2 text-xs whitespace-pre-wrap">{p.stack}</pre>
              <p className="mt-1 text-xs text-stone-600">{p.userAgent}</p>
            </details>
          )}
        </li>
      ))}
    </ul>
  )
}

function ClinicList() {
  const now = useNow().getTime()
  const [rows, setRows] = useState<ClinicSummary[] | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    if (!db) return
    let live = true
    listClinics(db)
      .then((r) => live && setRows(r))
      .catch((e) => live && setError(friendlyError(e)))
    return () => {
      live = false
    }
  }, [reload])

  if (error) return <Notice tone="error">{error}</Notice>
  if (!rows) return <p className="text-sm text-stone-600">Loading…</p>

  const q = search.trim().toLowerCase()
  const shown = q
    ? rows.filter(({ clinic, owner }) =>
        [clinic.name, clinic.doctorName, owner?.phone ?? '', clinic.id].some((v) => v.toLowerCase().includes(q)),
      )
    : rows
  const states = rows.map((r) => planAccess(r.clinic.plan, now))
  const tally = {
    trial: states.filter((a) => a.state !== 'locked' && 'kind' in a && a.kind === 'trial').length,
    paid: states.filter((a) => a.state !== 'locked' && 'kind' in a && a.kind === 'paid').length,
    locked: states.filter((a) => a.state === 'locked').length,
  }

  return (
    <>
      <Stats count={3} className="mb-4">
        <Stat label="On trial" value={tally.trial} />
        <Stat label="Paying" value={tally.paid} />
        <Stat label="Locked" value={tally.locked} />
      </Stats>

      <div className="mb-4">
        <TextField
          label="Find a clinic"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Clinic, doctor, phone or ID"
        />
      </div>

      <ul className="space-y-2" aria-label="Clinics">
        {shown.map((row) => (
          <ClinicRow
            key={row.clinic.id}
            row={row}
            now={now}
            open={openId === row.clinic.id}
            onToggle={() => setOpenId(openId === row.clinic.id ? null : row.clinic.id)}
            onChanged={() => setReload((n) => n + 1)}
          />
        ))}
      </ul>
      {shown.length === 0 && <p className="py-6 text-center text-sm text-stone-600">No clinics found.</p>}
    </>
  )
}

function ClinicRow({
  row,
  now,
  open,
  onToggle,
  onChanged,
}: {
  row: ClinicSummary
  now: number
  open: boolean
  onToggle: () => void
  onChanged: () => void
}) {
  const { clinic, owner } = row
  const access = planAccess(clinic.plan, now)
  const tone = access.state === 'locked' ? 'text-red-700' : access.state === 'ok' ? 'text-emerald-700' : 'text-amber-800'
  const created = clinic.createdAt?.toDate?.().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) ?? ''

  return (
    <li className="rounded-lg bg-white border border-stone-200" data-clinic={clinic.name}>
      <button type="button" aria-expanded={open} onClick={onToggle} className="flex w-full items-center gap-3 p-3 text-left md:p-4">
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{clinic.name}</p>
          <p className="truncate text-sm text-stone-600">
            {clinic.doctorName} · {getSpecialty(clinic.specialty).label} · {owner ? formatPhone(owner.phone) : 'owner unknown'}
          </p>
          <p className="text-xs text-stone-600">
            Joined {created} · {row.patients} patients · {row.opBills + row.pharmacyBills} bills ·{' '}
            <span className={row.todayTokens ? 'font-medium text-emerald-700' : ''} data-today>
              {row.todayTokens} tokens today
            </span>
          </p>
        </div>
        <span className={`shrink-0 text-sm font-medium ${tone}`} data-plan-label>
          {planLabel(access)}
        </span>
      </button>
      {open && <PlanActions row={row} onChanged={onChanged} />}
    </li>
  )
}

function PlanActions({ row, onChanged }: { row: ClinicSummary; onChanged: () => void }) {
  const { clinic } = row
  const [until, setUntil] = useState(() => isoDate(addMonths(clinic.plan.paidUntil?.toDate() ?? new Date(), 12)))
  const [note, setNote] = useState('')
  const [tier, setTier] = useState<Tier>(clinic.plan.tier ?? 'basic')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function apply(change: PlanChange, done: string) {
    if (!db) return
    setBusy(true)
    setMessage(null)
    try {
      await changePlan(db, clinic, change)
      setMessage({ tone: 'success', text: done })
      onChanged()
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) })
    } finally {
      setBusy(false)
    }
  }

  const [y, m, d] = until.split('-').map(Number)
  return (
    <div className="space-y-4 border-t border-stone-100 p-3 md:p-4">
      <p className="text-xs text-stone-600">
        Clinic ID: {clinic.id}
        {clinic.plan.note && <> · Note: {clinic.plan.note}</>}
      </p>

      <div className="flex flex-wrap items-end gap-2">
        <div className="w-36">
          <SelectField
            label="Plan"
            value={tier}
            onChange={(e) => setTier(e.target.value as Tier)}
            options={TIERS.map((t) => ({ value: t, label: `${TIER_INFO[t].name} · ₹${TIER_INFO[t].monthly}/mo` }))}
          />
        </div>
        <div className="w-44">
          <TextField label="Paid until" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
        </div>
        <div className="min-w-48 flex-1">
          <TextField
            label="Note (optional)"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
            placeholder="₹3,000 by UPI, ref 1234"
          />
        </div>
        <Button
          disabled={busy || !until}
          onClick={() =>
            void apply({ kind: 'paidUntil', until: new Date(y, m - 1, d), note, tier }, `Marked as paid (${TIER_INFO[tier].name}).`)
          }
        >
          Mark paid
        </Button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void apply({ kind: 'extendTrial', days: 14 }, 'Trial extended by 14 days.')}
        >
          Extend trial 14 days
        </Button>
        {clinic.plan.status === 'suspended' ? (
          <Button variant="secondary" disabled={busy} onClick={() => void apply({ kind: 'reactivate' }, 'Turned back on.')}>
            Turn back on
          </Button>
        ) : (
          <Button variant="secondary" disabled={busy} onClick={() => void apply({ kind: 'suspend', note }, 'Suspended.')}>
            Suspend
          </Button>
        )}
      </div>
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
    </div>
  )
}
