import { Link } from 'react-router-dom'
import { daysBetween, dueFollowUps, reminderText, type FollowUp } from '../../domain/rx'
import type { Visit } from '../../domain/visits'
import { formatLocalPhone } from '../../lib/format'
import { useClinic } from '../auth/AuthContext'
import { useFollowUps } from './useRx'

const shift = (date: string, days: number) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}
const longDate = (date: string) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}
const when = (f: FollowUp) => (f.inDays === 0 ? 'Due today' : f.inDays === 1 ? 'Tomorrow' : `${-f.inDays} day${f.inDays === -1 ? '' : 's'} late`)

/** On Today (Plus): patients the doctor asked to come back, with a WhatsApp reminder. */
export function FollowUpsCard({ today, dayVisits }: { today: string; dayVisits: Visit[] }) {
  const { clinic } = useClinic()
  const list = useFollowUps(shift(today, -7), shift(today, 1), true)
  if (!list) return null
  const came = new Set(dayVisits.filter((v) => v.status !== 'cancelled').map((v) => v.patientId))
  const due = dueFollowUps(list, today, came)
  if (due.length === 0) return null

  return (
    <section className="mb-4 rounded-lg border border-stone-200 bg-white p-4" aria-labelledby="fu-title">
      <h2 id="fu-title" className="font-semibold">
        Review visits due <span className="text-stone-600 tabular-nums">· {due.length}</span>
      </h2>
      <ul className="mt-2 divide-y divide-stone-100">
        {due.map((f) => {
          const phone = f.rx.patientPhone?.replace(/\D/g, '').slice(-10)
          return (
            <li key={f.rx.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
              <div className="min-w-0 flex-1">
                <Link to={`/patients/${f.rx.patientId}`} className="font-medium hover:underline">
                  {f.rx.patientName}
                </Link>
                <p className="text-sm text-stone-600">
                  <span className={f.inDays < 0 ? 'font-medium text-amber-800' : ''}>{when(f)}</span>
                  {' · '}seen {longDate(f.rx.date)} ({daysBetween(f.rx.date, today)} days ago){phone ? ` · ${formatLocalPhone(phone)}` : ''}
                </p>
              </div>
              {phone && (
                <a
                  href={`https://wa.me/91${phone}?text=${encodeURIComponent(reminderText(clinic, f, longDate(f.rx.followUp!)))}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Remind ${f.rx.patientName} on WhatsApp`}
                  className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
                >
                  Remind
                </a>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
