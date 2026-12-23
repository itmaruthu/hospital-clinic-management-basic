import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { updateClinicProfile } from '../../data/clinicRepo'
import type { ClinicProfile } from '../../domain/types'
import { db } from '../../lib/firebase'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ClinicProfileForm } from './ClinicProfileForm'

export function ClinicSettingsPage() {
  const { clinic, actor } = useClinic()
  const online = useOnlineStatus()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  const initial: ClinicProfile = {
    name: clinic.name,
    doctorName: clinic.doctorName,
    specialty: clinic.specialty,
    address: clinic.address ?? '',
    phone: clinic.phone ?? '',
    upiId: clinic.upiId ?? '',
    upiUri: clinic.upiUri ?? '',
    sessionSplitHour: clinic.sessionSplitHour,
  }

  async function save(profile: ClinicProfile) {
    if (!db) return
    setBusy(true)
    setMessage(null)
    try {
      const result = await runWrite(updateClinicProfile(db, clinic.id, actor, clinic, profile), online)
      setMessage({ tone: 'success', text: result === 'synced' ? 'Clinic details saved.' : 'Saved on this device. Will sync when online.' })
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="max-w-xl">
      <PageHeader title="Clinic details" subtitle="Shown on receipts and reports" />
      {message && (
        <div className="mb-4">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      <Card>
        <ClinicProfileForm
          initial={initial}
          submitLabel="Save clinic details"
          busy={busy}
          specialtyHint="Changing this does not change your services. Edit them in Services & fees."
          onSubmit={(p) => void save(p)}
        />
      </Card>
    </div>
  )
}
