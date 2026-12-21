import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { AUDIT_GROUP, AUDIT_TITLE, type AuditEntry, type AuditGroup } from '../../domain/audit'
import { formatPaise } from '../../domain/billing'
import { db } from '../../lib/firebase'
import { useLive } from '../../lib/useLive'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { watchAudit } from '../../data/audit'
import { useClinic } from '../auth/AuthContext'

const PAGE = 50
const FILTERS: { id: 'all' | AuditGroup; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'money', label: 'Money' },
  { id: 'patients', label: 'Patients & tokens' },
  { id: 'staff', label: 'Staff & settings' },
]

const TONE: Record<AuditGroup, string> = {
  money: 'bg-red-50 text-red-800 ring-red-200',
  patients: 'bg-sky-50 text-sky-800 ring-sky-200',
  staff: 'bg-slate-100 text-slate-700 ring-slate-200',
}

function when(e: AuditEntry) {
  const d = e.at?.toDate?.()
  if (!d) return ''
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })
}

/** Owner-only list of cancellations, edits and settings changes: who did what, when, and why. */
export function ActivityPage() {
  const { clinic } = useClinic()
  const [max, setMax] = useState(PAGE)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const entries = useLive<AuditEntry[]>(db ? `${clinic.id}/audit/${max}` : null, (set) => watchAudit(db!, clinic.id, max, set, () => set([])))

  if (entries === undefined) return <LoadingScreen />
  const shown = filter === 'all' ? entries : entries.filter((e) => AUDIT_GROUP[e.action] === filter)

  return (
    <div className="max-w-2xl">
      <PageHeader title="Activity" subtitle="Cancellations, edits and settings changes, newest first. Entries cannot be changed or deleted." />

      <div role="radiogroup" aria-label="Show" className="mb-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-3 py-1.5 text-sm ring-1 ${filter === f.id ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-slate-700 ring-slate-300 hover:bg-slate-50'}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <Card>
          <p className="py-4 text-center text-sm text-slate-600">
            {entries.length === 0 ? 'Nothing yet. Cancelled bills, payments and expenses, patient edits and staff changes will be listed here.' : 'Nothing of this kind in the entries loaded.'}
          </p>
        </Card>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-xl bg-white shadow-sm ring-1 ring-slate-200" aria-label="Activity">
          {shown.map((e) => {
            const group = AUDIT_GROUP[e.action] ?? 'staff'
            return (
              <li key={e.id} className="p-3 md:p-4" data-action={e.action}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${TONE[group]}`}>{AUDIT_TITLE[e.action] ?? e.action}</span>
                    <p className="mt-1 break-words">{e.summary}</p>
                    {e.reason && <p className="mt-0.5 text-sm text-slate-600">Reason: {e.reason}</p>}
                    <p className="mt-0.5 text-xs text-slate-500">
                      {e.byName} · {when(e)}
                    </p>
                  </div>
                  {e.amount !== undefined && <span className="shrink-0 font-semibold tabular-nums">{formatPaise(e.amount)}</span>}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      {entries.length >= max && (
        <div className="mt-4 text-center">
          <Button variant="secondary" onClick={() => setMax(max + PAGE)}>
            Show older
          </Button>
        </div>
      )}
    </div>
  )
}
