import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { saveMainDoctor, setDoctors } from '../../data/clinicRepo'
import {
  doctorCredentials,
  doctorInput,
  mainDoctor,
  MAIN_DOCTOR,
  MAX_DOCTORS,
  newDoctorId,
  regNoLine,
  type Doctor,
  type DoctorValue,
} from '../../domain/doctors'
import { db } from '../../lib/firebase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'
import { DoctorForm } from './DoctorForm'

/** Drops empty details, so a cleared field is removed rather than saved as ''. */
const withValue = (id: string, active: boolean, v: DoctorValue): Doctor => ({ id, active, ...v })

/**
 * /settings/doctors: the main doctor's details (every plan), and other doctors seeing
 * patients here, each with their own token numbers (Pro).
 */
export function DoctorsPage() {
  const { clinic, actor } = useClinic()
  const { pro } = useFeatures()
  const online = useOnlineStatus()
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const list = clinic.doctors ?? []
  const active = list.filter((d) => d.active)
  const main = mainDoctor(clinic)
  const shown = [main, ...(pro ? active : [])]
  const namesExcept = (id: string) => shown.filter((d) => d.id !== id).map((d) => d.name)

  async function run(write: Promise<void>, success: string) {
    setBusy(true)
    setMessage(null)
    try {
      const r = await runWrite(write, online)
      setMessage({ tone: 'success', text: success + (r === 'queued' ? ' Saved on this device, will sync.' : '') })
      return true
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) })
      return false
    } finally {
      setBusy(false)
    }
  }

  async function saveEdit(d: Doctor, v: DoctorValue) {
    const ok =
      d.id === MAIN_DOCTOR
        ? await run(saveMainDoctor(db!, clinic.id, actor, v), `${v.name}'s details saved.`)
        : await run(
            setDoctors(
              db!,
              clinic.id,
              list.map((x) => (x.id === d.id ? withValue(x.id, x.active, v) : x)),
            ),
            `${v.name}'s details saved.`,
          )
    if (ok) setEditing(null)
    return ok
  }

  function add(v: DoctorValue) {
    // Someone removed before comes back with the same id, so their old tokens stay theirs.
    const old = list.find((d) => !d.active && d.name.toLowerCase() === v.name.toLowerCase())
    const next = old ? list.map((d) => (d === old ? withValue(d.id, true, v) : d)) : [...list, withValue(newDoctorId(), true, v)]
    return run(setDoctors(db!, clinic.id, next), `${v.name} added. Pick them on Today when giving a token.`)
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="Doctors" subtitle="Details shown on prescriptions and the patient QR page" />
      {message && (
        <div className="mb-4">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      <Card className="mb-4">
        <ul className="divide-y divide-stone-100">
          {shown.map((d) => (
            <li key={d.id} className="py-3">
              {editing === d.id ? (
                <DoctorForm
                  initial={doctorInput(d)}
                  others={namesExcept(d.id)}
                  submitLabel="Save details"
                  busy={busy}
                  onSave={(v) => saveEdit(d, v)}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">
                      {d.name}
                      {d.id === MAIN_DOCTOR && <span className="ml-2 text-sm font-normal text-stone-600">Main doctor</span>}
                    </p>
                    {doctorCredentials(d) && <p className="text-sm text-stone-700">{doctorCredentials(d)}</p>}
                    <p className="text-sm text-stone-600">
                      {[regNoLine(d), d.room].filter(Boolean).join(' · ') || 'Add qualification and registration number'}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button variant="ghost" compact disabled={busy} aria-label={`Edit ${d.name}`} onClick={() => setEditing(d.id)}>
                      Edit
                    </Button>
                    {d.id !== MAIN_DOCTOR && (
                      <Button
                        variant="ghost"
                        compact
                        disabled={busy}
                        aria-label={`Remove ${d.name}`}
                        onClick={() =>
                          void run(
                            setDoctors(
                              db!,
                              clinic.id,
                              list.map((x) => (x.id === d.id ? { ...x, active: false } : x)),
                            ),
                            `${d.name} removed. Their past tokens and bills are kept.`,
                          )
                        }
                      >
                        Remove
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>

      {editing ? null : !pro ? (
        <ProUpsell title="More than one doctor">
          Add the other doctors who see patients here. Each gets their own queue and token numbers, and reports show each doctor’s patients
          and collection.
        </ProUpsell>
      ) : active.length + 1 >= MAX_DOCTORS ? (
        <Notice tone="info">Up to {MAX_DOCTORS} doctors.</Notice>
      ) : (
        <Card title="Add a doctor">
          <DoctorForm others={shown.map((d) => d.name)} submitLabel="Add doctor" busy={busy} onSave={add} />
        </Card>
      )}
    </div>
  )
}
