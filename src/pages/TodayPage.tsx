import { useState } from 'react'
import { ComingSoon, PageHeader } from '../components/PageHeader'
import { useClinic } from '../features/auth/AuthContext'
import { sessionFor } from '../lib/session'

export function TodayPage() {
  const { clinic } = useClinic()
  const [now] = useState(() => new Date())
  const session = sessionFor(now, clinic.sessionSplitHour)
  const dateLabel = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' })

  return (
    <>
      <PageHeader
        title="Today's OP"
        subtitle={`${dateLabel} · ${session === 'morning' ? 'Morning' : 'Evening'} session`}
      />
      <div className="mb-4 grid grid-cols-3 gap-3">
        {[
          ['Patients', '0'],
          ['Waiting', '0'],
          ['Collected', '₹0'],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200">
            <p className="text-xs text-slate-500">{label}</p>
            <p className="mt-1 text-lg font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>
      <ComingSoon step={4}>Token queue for the current session: register a patient, give a token, mark done.</ComingSoon>
    </>
  )
}
