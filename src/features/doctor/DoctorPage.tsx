import { useState } from 'react'
import { Link } from 'react-router-dom'
import { setVisitStatus } from '../../data/visitRepo'
import { doctorIdOf } from '../../domain/doctors'
import { ageFromDob, patientSummary } from '../../domain/patients'
import type { Prescription } from '../../domain/rx'
import type { Visit, VisitStatus } from '../../domain/visits'
import { hasVitals, vitalsParts } from '../../domain/vitals'
import { db } from '../../lib/firebase'
import { SESSION_LABEL, sessionKeyFor, type OpSession } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { useDayBills } from '../billing/useBilling'
import { useFeatures } from '../plan/useFeatures'
import { useDoctorChoice } from '../queue/useDoctors'
import { useDayVisits } from '../queue/useVisits'
import { useDayRx } from '../rx/useRx'

/**
 * The doctor's own screen: today's patients for one doctor, with the reason for visit and
 * readings taken at the desk. The doctor calls a patient in, writes the prescription if they
 * want to (optional), and marks the consultation done; done patients go to the pharmacy queue.
 */
export function DoctorPage() {
  const { clinic, actor } = useClinic()
  const { plus } = useFeatures()
  const online = useOnlineStatus()
  const now = useNow()
  const current = sessionKeyFor(now, clinic.sessionSplitHour)
  const [picked, setPicked] = useState<OpSession | null>(null)
  const session = picked ?? current.session
  const [doctorId, setDoctorId, doctors] = useDoctorChoice()
  const dayVisits = useDayVisits(current.date)
  const dayRx = useDayRx(current.date, plus)
  const dayBills = useDayBills(current.date)
  const [error, setError] = useState('')

  const mine = (dayVisits ?? []).filter((v) => v.session === session && doctorIdOf(v) === doctorId && v.status !== 'cancelled')
  const withMe = mine.filter((v) => v.status === 'with_doctor').sort((a, b) => a.token - b.token)
  const waiting = mine.filter((v) => v.status === 'waiting').sort((a, b) => a.token - b.token)
  const done = mine
    .filter((v) => v.status === 'done')
    .sort((a, b) => (b.doneAt?.toMillis() ?? Infinity) - (a.doneAt?.toMillis() ?? Infinity) || b.token - a.token)
  const rxByVisit = new Map((dayRx ?? []).map((r) => [r.visitId, r]))
  const medsGiven = new Set(
    (dayBills ?? []).filter((b) => b.kind === 'pharmacy' && b.status === 'active' && b.visitId).map((b) => b.visitId),
  )
  const doctor = doctors.find((d) => d.id === doctorId)

  async function status(v: Visit, s: VisitStatus) {
    if (!db) return
    setError('')
    try {
      await runWrite(setVisitStatus(db, clinic.id, actor, v, s), online)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  const row = (v: Visit) => (
    <DoctorPatientCard
      key={v.id}
      visit={v}
      rx={rxByVisit.get(v.id)}
      rxOn={plus}
      medsGiven={medsGiven.has(v.id)}
      onStatus={(s) => void status(v, s)}
    />
  )

  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold md:text-2xl">{doctor ? doctor.name : 'Doctor'}</h1>
          <p className="mt-0.5 text-sm text-stone-600">
            Today's patients · {SESSION_LABEL[session]} session · {waiting.length} waiting
          </p>
        </div>
        <div className="inline-flex rounded-lg bg-stone-200 p-1" role="radiogroup" aria-label="Session">
          {(['morning', 'evening'] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="radio"
              aria-checked={session === s}
              onClick={() => setPicked(s === current.session ? null : s)}
              className={`min-h-10 rounded-md px-4 text-sm font-medium ${session === s ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'}`}
            >
              {SESSION_LABEL[s]}
            </button>
          ))}
        </div>
      </div>

      {doctors.length > 1 && (
        <div className="mb-4 flex gap-1 overflow-x-auto rounded-lg bg-stone-200 p-1" role="radiogroup" aria-label="Doctor">
          {doctors.map((d) => (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={doctorId === d.id}
              onClick={() => setDoctorId(d.id)}
              className={`min-h-11 shrink-0 rounded-md px-3 text-sm font-medium ${doctorId === d.id ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'}`}
            >
              {d.name}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {dayVisits === undefined ? (
        <p className="text-sm text-stone-600">Loading…</p>
      ) : mine.length === 0 ? (
        <div className="rounded-lg border border-stone-200 bg-white p-4 text-sm text-stone-700">
          No patients yet in the {SESSION_LABEL[session].toLowerCase()} session. Tokens given at the desk show here.
        </div>
      ) : (
        <div className="space-y-6">
          {withMe.length > 0 && <Group title="With you" list={withMe.map(row)} />}
          <Group title={`Waiting (${waiting.length})`} list={waiting.map(row)} empty="Nobody is waiting." />
          {done.length > 0 && <Group title={`Consultation done (${done.length})`} list={done.map(row)} />}
        </div>
      )}
    </div>
  )
}

function Group({ title, list, empty }: { title: string; list: React.ReactNode[]; empty?: string }) {
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold text-stone-700">{title}</h2>
      {list.length ? <ul className="space-y-2">{list}</ul> : <p className="text-sm text-stone-600">{empty}</p>}
    </section>
  )
}

function DoctorPatientCard({
  visit,
  rx,
  rxOn,
  medsGiven,
  onStatus,
}: {
  visit: Visit
  rx?: Prescription
  rxOn: boolean
  medsGiven: boolean
  onStatus: (s: VisitStatus) => void
}) {
  const summary = patientSummary({ dob: visit.patientDob, gender: visit.patientGender })
  const adult = !visit.patientDob || ageFromDob(visit.patientDob).years >= 18
  const done = visit.status === 'done'
  return (
    <li
      className={`rounded-lg border border-stone-200 p-3 md:p-4 ${done ? 'bg-stone-50' : 'bg-white'}`}
      aria-label={`Token ${visit.token}, ${visit.patientName}`}
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-xl font-bold tabular-nums ${
            visit.status === 'with_doctor' ? 'bg-brand-700 text-white' : done ? 'bg-stone-100 text-stone-600' : 'bg-brand-50 text-brand-800'
          }`}
        >
          <span className="sr-only">Token </span>
          {visit.token}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {visit.patientName}
            {summary && <span className="ml-1.5 text-sm font-normal text-stone-600">{summary}</span>}
          </p>
          <p className="text-sm text-stone-600">{visit.patientCode}</p>
          {visit.complaint && <p className="mt-1 text-sm text-stone-800">Reason: {visit.complaint}</p>}
          {hasVitals(visit.vitals) && (
            <p className="mt-1 rounded-md bg-stone-100 px-2 py-1 text-sm text-stone-800">{vitalsParts(visit.vitals, adult).join(' · ')}</p>
          )}
          {done && (
            <p className="mt-1 text-sm font-medium text-stone-700">
              {rx ? `Prescription: ${rx.items.length} medicine${rx.items.length === 1 ? '' : 's'}` : 'No prescription entered'}
              {' · '}
              {medsGiven ? 'Medicines given' : visit.pharmacy === 'skipped' ? 'Not buying medicines here' : 'Sent to pharmacy'}
            </p>
          )}
          <Link
            to={`/patients/${visit.patientId}`}
            className="mt-1 inline-flex min-h-8 items-center text-sm font-medium text-brand-700 hover:underline"
          >
            Details and history
          </Link>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {rxOn && (
          <Link
            to={`/visits/${visit.id}/rx?from=doctor`}
            className="mr-auto inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            aria-label={`${rx ? 'Prescription for' : 'Write prescription for'} ${visit.patientName}`}
          >
            {rx ? 'Prescription ✓' : 'Write prescription'}
          </Link>
        )}
        {visit.status === 'waiting' && (
          <Button variant="secondary" compact onClick={() => onStatus('with_doctor')}>
            Call in
          </Button>
        )}
        {visit.status === 'with_doctor' && (
          <Button variant="ghost" compact onClick={() => onStatus('waiting')}>
            Back to waiting
          </Button>
        )}
        {!done ? (
          <Button compact onClick={() => onStatus('done')} aria-label={`Consultation done for ${visit.patientName}`}>
            Consultation done
          </Button>
        ) : (
          !medsGiven && (
            <Button variant="ghost" compact onClick={() => onStatus('with_doctor')}>
              Undo done
            </Button>
          )
        )}
      </div>
    </li>
  )
}
