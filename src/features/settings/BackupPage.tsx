import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { BACKUP_COLLECTIONS, exportClinic, type BackupCollection } from '../../data/backupRepo'
import { toCsv } from '../../domain/reports'
import { db } from '../../lib/firebase'
import { downloadText } from '../../lib/download'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'

const LABEL: Record<BackupCollection, string> = {
  patients: 'Patients',
  visits: 'OP tokens',
  bills: 'Bills & pharmacy sales',
  payments: 'Payments',
  expenses: 'Expenses',
  services: 'Services & fees',
  members: 'Staff',
  invites: 'Pending invites',
  counters: 'Number counters',
  audit: 'Activity log',
  medicines: 'Medicine stock',
  stockMoves: 'Stock history',
  prescriptions: 'Prescriptions',
}

const stamp = () => new Date().toISOString().slice(0, 10)
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'clinic'

/** Owner downloads everything the clinic has stored, to keep a copy of their own. */
export function BackupPage({ always }: { always?: boolean }) {
  const { clinic } = useClinic()
  const { pro } = useFeatures()
  const online = useOnlineStatus()
  const [busy, setBusy] = useState(false)
  const [counts, setCounts] = useState<Partial<Record<BackupCollection, number>>>({})
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function run(kind: 'json' | 'patients') {
    if (!db) return
    setBusy(true)
    setMessage(null)
    setCounts({})
    try {
      const backup = await exportClinic(db, clinic.id, (name, n) => setCounts((c) => ({ ...c, [name]: n })))
      const base = `${slug(clinic.name)}-${stamp()}`
      if (kind === 'json') {
        downloadText(`${base}-backup.json`, JSON.stringify(backup, null, 1), 'application/json')
      } else {
        const rows = [['Patient no.', 'Name', 'Phone', 'Gender', 'Date of birth (approx.)', 'Address', 'Registered on']]
        for (const p of backup.collections.patients) {
          rows.push([p.code, p.name, p.phone, p.gender ?? '', p.dob ?? '', p.address, String(p.createdAt ?? '').slice(0, 10)].map((v) => String(v ?? '')))
        }
        downloadText(`${base}-patients.csv`, toCsv(rows))
      }
      setMessage({ tone: 'success', text: 'Downloaded. Keep the file somewhere safe, such as Google Drive or a pen drive.' })
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err) })
    } finally {
      setBusy(false)
    }
  }

  // Backups are a Pro feature, but a clinic whose plan has ended can always take its records (`always`).
  if (!pro && !always) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Backup" subtitle="Download a copy of all your clinic's records" />
        <ProUpsell title="Full backup download">
          Your records are stored safely online on every plan. Pro lets you download your own copy any time, as a file for your accountant or
          a pen drive. If you ever stop using the app, you can still download everything.
        </ProUpsell>
      </div>
    )
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Backup" subtitle="Download a copy of all your clinic's records" />

      <Card className="mb-4">
        <p className="text-sm text-stone-700">
          Your records are already stored safely online. This gives you your own copy as a file — useful for your accountant,
          or if you ever move to another system.
        </p>
        {!online && (
          <div className="mt-3">
            <Notice tone="warning">Connect to the internet to download a backup.</Notice>
          </div>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          <Button onClick={() => void run('json')} disabled={busy || !online}>
            {busy ? 'Preparing…' : 'Download full backup'}
          </Button>
          <Button variant="secondary" onClick={() => void run('patients')} disabled={busy || !online}>
            Patient list (Excel / CSV)
          </Button>
        </div>
        {message && (
          <div className="mt-3" aria-live="polite">
            <Notice tone={message.tone}>{message.text}</Notice>
          </div>
        )}
      </Card>

      {Object.keys(counts).length > 0 && (
        <Card title="Included">
          <ul className="divide-y divide-stone-100 text-sm">
            {BACKUP_COLLECTIONS.filter((c) => counts[c] !== undefined).map((c) => (
              <li key={c} className="flex justify-between py-2" data-count={c}>
                <span>{LABEL[c]}</span>
                <span className="tabular-nums">{counts[c]}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  )
}
