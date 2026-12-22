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
      {/* A visible label (not just a placeholder) so the field still says what it is once typing starts. */}
      <div className="mb-1 flex items-end justify-between gap-3">
        <label htmlFor="token-search" className="text-sm font-medium text-stone-700">
          Find patient to give a token
        </label>
        <Link to={newHref} className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-brand-700 hover:underline">
          New patient
        </Link>
      </div>
      <input
        id="token-search"
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        placeholder="Name, mobile number or P-no."
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="block min-h-12 w-full rounded-lg border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
      />

      {searching && (
        <p className="mt-2 text-sm text-stone-600" role="status">
          Searching…
        </p>
      )}
      {list && list.length === 0 && (
        <p className="mt-2 text-sm text-stone-600">
          No patient found.{' '}
          {!online && 'You are offline, so only patients already opened on this device can be found. '}
          <Link to={newHref} className="font-medium text-brand-700 underline">
            Register “{text.trim()}” and give a token
          </Link>
        </p>
      )}
      {list && list.length > 0 && (
        <ul className="mt-2 divide-y divide-stone-100 rounded-lg bg-white border border-stone-200">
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
                        <span className="ml-1 text-sm font-normal text-stone-600">{summary}</span>
                      </>
                    )}
                  </p>
                  <p className="truncate text-sm text-stone-600">
                    {p.code}
                    {p.phone && ` · ${formatLocalPhone(p.phone)}`}
                    {p.address && ` · ${p.address}`}
                  </p>
                </div>
                {open ? (
                  <span className="shrink-0 text-sm font-medium text-stone-600">Has token {open.token}</span>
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
