import { useState, type FormEvent } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { setDoctors } from '../../data/clinicRepo'
import { MAX_DOCTORS, newDoctorId, validateDoctor, type Doctor, type DoctorErrors } from '../../domain/doctors'
import { db } from '../../lib/firebase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'

/** /settings/doctors: other doctors seeing patients here, each with their own token numbers (Pro). */
export function DoctorsPage() {
  const { clinic } = useClinic()
  const { pro } = useFeatures()
  const online = useOnlineStatus()
  const [name, setName] = useState('')
  const [room, setRoom] = useState('')
  const [errors, setErrors] = useState<DoctorErrors>({})
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const list = clinic.doctors ?? []
  const active = list.filter((d) => d.active)

  async function save(next: Doctor[], success: string) {
    setBusy(true)
    setMessage(null)
    try {
      const r = await runWrite(setDoctors(db!, clinic.id, next), online)
      setMessage({ tone: 'success', text: success + (r === 'queued' ? ' Saved on this device, will sync.' : '') })
      return true
    } catch (e) {
      setMessage({ tone: 'error', text: friendlyError(e) })
      return false
    } finally {
      setBusy(false)
    }
  }

  function add(e: FormEvent) {
    e.preventDefault()
    const { value, errors } = validateDoctor(name, room, [clinic.doctorName, ...active.map((d) => d.name)])
    setErrors(errors)
    if (!value) return
    // Someone removed before comes back with the same id, so their old tokens stay theirs.
    const old = list.find((d) => !d.active && d.name.toLowerCase() === value.name.toLowerCase())
    const next = old ? list.map((d) => (d === old ? { ...d, ...value, active: true } : d)) : [...list, { id: newDoctorId(), ...value, active: true }]
    void save(next, `${value.name} added. Pick them on Today when giving a token.`).then((ok) => {
      if (ok) {
        setName('')
        setRoom('')
      }
    })
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="Doctors" subtitle="Each doctor gets their own queue and token numbers" />
      {message && (
        <div className="mb-4">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      <Card className="mb-4">
        <ul className="divide-y divide-stone-100">
          <li className="flex items-center justify-between gap-3 py-2.5">
            <span>
              <span className="font-medium">{clinic.doctorName}</span>
              <span className="block text-sm text-stone-600">Main doctor · change in Clinic details</span>
            </span>
          </li>
          {pro &&
            active.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium">{d.name}</span>
                  {d.room && <span className="block text-sm text-stone-600">{d.room}</span>}
                </span>
                <Button
                  variant="ghost"
                  compact
                  disabled={busy}
                  aria-label={`Remove ${d.name}`}
                  onClick={() => void save(list.map((x) => (x.id === d.id ? { ...x, active: false } : x)), `${d.name} removed. Their past tokens and bills are kept.`)}
                >
                  Remove
                </Button>
              </li>
            ))}
        </ul>
      </Card>

      {!pro ? (
        <ProUpsell title="More than one doctor">
          Add the other doctors who see patients here. Each gets their own queue and token numbers, and reports show each doctor’s patients and
          collection.
        </ProUpsell>
      ) : active.length + 1 >= MAX_DOCTORS ? (
        <Notice tone="info">Up to {MAX_DOCTORS} doctors.</Notice>
      ) : (
        <Card title="Add a doctor">
          <form onSubmit={add} noValidate className="grid gap-3 sm:grid-cols-2">
            <TextField label="Doctor's name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} error={errors.name} placeholder="Dr. Arun Kumar" />
            <TextField label="Room (optional)" value={room} maxLength={30} onChange={(e) => setRoom(e.target.value)} error={errors.room} placeholder="Room 2" />
            <div className="sm:col-span-2">
              <Button type="submit" busy={busy}>
                Add doctor
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  )
}
