import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Patient } from '../../domain/types'
import { openVisitFor, STATUS_LABEL } from '../../domain/visits'
import { SESSION_LABEL, sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { hasVitals, vitalsParts } from '../../domain/vitals'
import { useFeatures } from '../plan/useFeatures'
import { doctorIdOf } from '../../domain/doctors'
import { SelectField } from '../../ui/Field'
import { useDoctorChoice } from './useDoctors'
import { useDayVisits, useGiveToken, usePatientVisits, type TokenResult } from './useVisits'

function formatDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** On the patient profile: give today's token, and list past visits. */
export function PatientVisits({ patient }: { patient: Patient }) {
  const { clinic } = useClinic()
  const now = useNow()
  const key = sessionKeyFor(now, clinic.sessionSplitHour)
  const today = useDayVisits(key.date)
  const history = usePatientVisits(patient.id)
  const giveToken = useGiveToken()
  const { plus } = useFeatures()
  const [doctorId, setDoctorId, doctors] = useDoctorChoice()
  const [busy, setBusy] = useState(false)
  const [given, setGiven] = useState<TokenResult | null>(null)
  const [error, setError] = useState('')

  const open = today
    ? openVisitFor(
        today.filter((v) => v.session === key.session && doctorIdOf(v) === doctorId),
        patient.id,
      )
    : undefined

  async function give() {
    setBusy(true)
    setError('')
    try {
      setGiven(await giveToken(patient, key, doctorId))
    } catch (err) {
      setError(friendlyError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Card className="mb-4">
        {doctors.length > 1 && (
          <div className="mb-3">
            <SelectField
              label="Doctor"
              value={doctorId}
              onChange={(e) => {
                setDoctorId(e.target.value)
                setGiven(null)
              }}
              options={doctors.map((d) => ({ value: d.id, label: d.room ? `${d.name} · ${d.room}` : d.name }))}
            />
          </div>
        )}
        {error && (
          <div className="mb-3">
            <Notice tone="error">{error}</Notice>
          </div>
        )}
        {open ? (
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0">
              <span className="block text-2xl font-semibold tabular-nums">Token {open.token}</span>
              <span className="block text-sm text-stone-600">
                {SESSION_LABEL[open.session]} · {STATUS_LABEL[open.status]}
                {given?.queued ? ' · saved on this device' : ''}
              </span>
            </p>
            <Link to="/" className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-brand-700 hover:underline">
              Open queue ›
            </Link>
          </div>
        ) : (
          <Button full busy={busy} disabled={today === undefined} onClick={() => void give()}>
            Give token · {SESSION_LABEL[key.session]} session
          </Button>
        )}
      </Card>

      <Card title="Visits">
        {history === undefined ? (
          <p className="text-sm text-stone-600">Loading…</p>
        ) : history.length === 0 ? (
          <p className="text-sm text-stone-600">No visits yet.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {history.map((v) => (
              <li key={v.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">
                    {formatDate(v.date)} · {SESSION_LABEL[v.session]}
                  </p>
                  {v.complaint && <p className="text-stone-600">{v.complaint}</p>}
                  {hasVitals(v.vitals) && <p className="text-stone-600">{vitalsParts(v.vitals).join(' · ')}</p>}
                </div>
                <p className="shrink-0 text-right text-stone-600">
                  {plus && v.status !== 'cancelled' && (
                    <>
                      <Link to={`/visits/${v.id}/rx`} className="font-semibold text-brand-700 underline">
                        Rx
                      </Link>
                      {' · '}
                    </>
                  )}
                  Token {v.token}
                  <br />
                  {STATUS_LABEL[v.status]}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  )
}
