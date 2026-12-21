import { useState } from 'react'
import { Link } from 'react-router-dom'
import { patientSummary } from '../../domain/patients'
import type { Patient } from '../../domain/types'
import { openVisitFor, type Visit } from '../../domain/visits'
import { formatLocalPhone } from '../../lib/format'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { Button } from '../../ui/Button'
import { usePatientSearch } from '../patients/usePatientSearch'

interface Props {
  /** Visits already in the selected session, to spot patients who already have a token. */
  sessionVisits: Visit[]
  busyPatientId: string | null
  onGive: (patient: Patient) => void
}

/** "Find patient → Give token" in one place, at the top of the queue. */
export function TokenSearch({ sessionVisits, busyPatientId, onGive }: Props) {
  const online = useOnlineStatus()
  const [text, setText] = useState('')
  const { list, searching } = usePatientSearch(text)
  const newHref = `/patients/new?token=1${text.trim() ? `&q=${encodeURIComponent(text.trim())}` : ''}`

  return (
    <div>
      <div className="flex gap-2">
        <label htmlFor="token-search" className="sr-only">
          Find patient to give a token
        </label>
        <input
          id="token-search"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Name, mobile or P-no."
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="block min-h-12 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
        <Link
          to={newHref}
          className="inline-flex min-h-12 shrink-0 items-center rounded-xl bg-white px-4 text-sm font-semibold text-brand-700 ring-1 ring-slate-300 hover:bg-slate-50"
        >
          New patient
        </Link>
      </div>

      {searching && (
        <p className="mt-2 text-sm text-slate-500" role="status">
          Searching…
        </p>
      )}
      {list && list.length === 0 && (
        <p className="mt-2 text-sm text-slate-600">
          No patient found.{' '}
          {!online && 'You are offline, so only patients already opened on this device can be found. '}
          <Link to={newHref} className="font-medium text-brand-700 underline">
            Register “{text.trim()}” and give a token
          </Link>
        </p>
      )}
      {list && list.length > 0 && (
        <ul className="mt-2 divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
          {list.map((p) => {
            const open = openVisitFor(sessionVisits, p.id)
            const summary = patientSummary(p)
            return (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {p.name}
                    {summary && (
                      <>
                        {' '}
                        <span className="ml-1 text-sm font-normal text-slate-500">{summary}</span>
                      </>
                    )}
                  </p>
                  <p className="truncate text-sm text-slate-500">
                    {p.code}
                    {p.phone && ` · ${formatLocalPhone(p.phone)}`}
                    {p.address && ` · ${p.address}`}
                  </p>
                </div>
                {open ? (
                  <span className="shrink-0 text-sm font-medium text-slate-600">Has token {open.token}</span>
                ) : (
                  <Button
                    busy={busyPatientId === p.id}
                    disabled={busyPatientId !== null}
                    onClick={() => {
                      onGive(p)
                      setText('')
                    }}
                  >
                    Give token
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
