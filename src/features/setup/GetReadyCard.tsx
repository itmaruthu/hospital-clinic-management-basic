import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { watchInvites } from '../../data/clinicRepo'
import { readyFlag, readySteps, setReadyFlag } from '../../domain/setup'
import type { Invite } from '../../domain/types'
import { db } from '../../lib/firebase'
import { useLive } from '../../lib/useLive'
import { useClinic } from '../auth/AuthContext'
import { useMembers } from '../staff/useStaff'

/** "Get your clinic ready": the owner's first steps, on Today until done or hidden. */
export function GetReadyCard({ hadToken }: { hadToken: boolean }) {
  const { clinic } = useClinic()
  const members = useMembers()
  const invites = useLive<Invite[]>(db ? `${clinic.id}/invites` : null, (set) => watchInvites(db!, clinic.id, set))
  const [hidden, setHidden] = useState(() => readyFlag(clinic.id, 'hidden'))
  // Remember the first token, so the step stays ticked on later days with no tokens yet.
  useEffect(() => {
    if (hadToken) setReadyFlag(clinic.id, 'token')
  }, [hadToken, clinic.id])
  if (hidden || members === undefined || invites === undefined) return null

  const steps = readySteps({
    upiId: clinic.upiId,
    doctorRegNo: clinic.doctorRegNo,
    feesChecked: readyFlag(clinic.id, 'fees'),
    staffCount: members.filter((m) => m.uid !== clinic.ownerUid && m.active).length + invites.length,
    hadToken: hadToken || readyFlag(clinic.id, 'token'),
  })
  const done = steps.filter((s) => s.done).length
  if (done === steps.length) return null
  const next = steps.find((s) => !s.done)!

  return (
    <section aria-labelledby="get-ready" className="mb-4 rounded-lg border border-brand-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="get-ready" className="font-semibold">
            Get your clinic ready
          </h2>
          <p className="text-sm text-stone-600">
            {done} of {steps.length} done · takes about 5 minutes
          </p>
        </div>
        <button
          type="button"
          className="-mt-1 min-h-11 px-2 text-sm text-stone-600 underline"
          onClick={() => {
            setReadyFlag(clinic.id, 'hidden')
            setHidden(true)
          }}
        >
          Hide
        </button>
      </div>
      <div
        className="mt-3 h-1.5 overflow-hidden rounded-full bg-stone-100"
        role="progressbar"
        aria-label="Steps done"
        aria-valuemin={0}
        aria-valuemax={steps.length}
        aria-valuenow={done}
      >
        <div className="h-full rounded-full bg-brand-600" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <ol className="mt-3 divide-y divide-stone-100">
        {steps.map((s) => (
          <li key={s.id} className="flex items-center gap-3 py-2.5">
            <span
              aria-hidden
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                s.done ? 'bg-brand-700 text-white' : 'border-2 border-stone-300 text-transparent'
              }`}
            >
              ✓
            </span>
            <div className="min-w-0 flex-1">
              <p className={`text-sm font-medium ${s.done ? 'text-stone-500 line-through' : ''}`}>
                {s.title}
                <span className="sr-only">{s.done ? ' (done)' : ' (to do)'}</span>
              </p>
              {s.id === next.id && <p className="text-sm text-stone-600">{s.why}</p>}
            </div>
            {!s.done && (
              <Link
                to={s.to}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold ${
                  s.id === next.id
                    ? 'bg-brand-700 text-white hover:bg-brand-800'
                    : 'border border-stone-300 text-brand-700 hover:bg-stone-50'
                }`}
              >
                {s.action}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}
