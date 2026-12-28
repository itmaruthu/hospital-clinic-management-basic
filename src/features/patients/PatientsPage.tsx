import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { searchPatients, watchRecentPatients } from '../../data/patientRepo'
import { parseSearch } from '../../domain/patients'
import type { Patient } from '../../domain/types'
import { db } from '../../lib/firebase'
import { useDebounced } from '../../lib/useDebounced'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError } from '../../lib/writes'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { PatientRow } from './PatientRow'

type Results = { query: string; patients: Patient[] } | null

export function PatientsPage() {
  const { clinic } = useClinic()
  const online = useOnlineStatus()
  const [params, setParams] = useSearchParams()
  const text = params.get('q') ?? ''
  const debounced = useDebounced(text.trim(), 250)
  const parsed = useMemo(() => parseSearch(debounced), [debounced])
  const [results, setResults] = useState<Results>(null)
  const [recent, setRecent] = useState<Patient[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!db) return
    return watchRecentPatients(db, clinic.id, setRecent, (e) => setError(friendlyError(e)))
  }, [clinic.id])

  useEffect(() => {
    if (!db || parsed.kind === 'none') return
    let stale = false
    searchPatients(db, clinic.id, parsed)
      .then((patients) => !stale && setResults({ query: debounced, patients }))
      .catch((e: unknown) => !stale && setError(friendlyError(e)))
    return () => {
      stale = true
    }
  }, [clinic.id, debounced, parsed])

  const searching = text.trim() !== '' && parsed.kind !== 'none'
  // Never show results for an older search while the user is still typing.
  const current = results && debounced === text.trim() && results.query === debounced ? results.patients : null
  const newPatientHref = `/patients/new${text.trim() ? `?q=${encodeURIComponent(text.trim())}` : ''}`

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Patients"
        subtitle="Search by name, mobile number, last 4 digits or P- number"
        action={
          <Link
            to={newPatientHref}
            className="inline-flex min-h-11 shrink-0 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
          >
            New patient
          </Link>
        }
      />

      <div className="mb-4">
        <label htmlFor="patient-search" className="mb-1 block text-sm font-medium text-stone-700">
          Find a patient
        </label>
        <input
          id="patient-search"
          type="search"
          autoComplete="off"
          enterKeyHint="search"
          placeholder="Name, mobile number or P-0001"
          value={text}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
          className="block min-h-12 w-full rounded-lg border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        />
      </div>

      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {text.trim() && parsed.kind === 'none' && debounced === text.trim() && (
        <p className="mb-4 text-sm text-stone-600">Type at least 3 digits of the number, or a name.</p>
      )}

      {searching ? (
        <Card>
          {current === null ? (
            <p className="py-2 text-sm text-stone-600" role="status">
              Searching…
            </p>
          ) : current.length === 0 ? (
            <div className="py-4 text-center">
              <p className="font-medium">No patient found for “{text.trim()}”</p>
              <p className="mt-1 mb-4 text-sm text-stone-600">
                {online
                  ? 'Check the spelling or number, or register them now.'
                  : 'You are offline, so only patients already opened on this device can be found.'}
              </p>
              <Link
                to={newPatientHref}
                className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
              >
                Register new patient
              </Link>
            </div>
          ) : (
            <>
              <p className="mb-1 text-xs text-stone-600">
                {current.length} found{current.length >= 25 ? ' (showing first 25, type more to narrow down)' : ''}
              </p>
              <ul className="-mx-1 divide-y divide-stone-100 md:-mx-2">
                {current.map((p) => (
                  <PatientRow key={p.id} patient={p} />
                ))}
              </ul>
            </>
          )}
        </Card>
      ) : (
        <Card title="Recently registered">
          {recent === null ? (
            <p className="text-sm text-stone-600">Loading…</p>
          ) : recent.length === 0 ? (
            <div className="py-4 text-center">
              <p className="font-medium">No patients yet</p>
              <p className="mt-1 mb-4 text-sm text-stone-600">Register your first patient to start the digital register.</p>
              <Link
                to="/patients/new"
                className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
              >
                Register first patient
              </Link>
            </div>
          ) : (
            <ul className="-mx-1 divide-y divide-stone-100 md:-mx-2">
              {recent.map((p) => (
                <PatientRow key={p.id} patient={p} />
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  )
}
