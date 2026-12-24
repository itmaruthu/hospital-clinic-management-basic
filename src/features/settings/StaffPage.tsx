import { useEffect, useState, type FormEvent } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { cancelInvite, inviteStaff, updateMember, watchInvites, watchMembers } from '../../data/clinicRepo'
import { setStaffCanAddExpenses } from '../../data/expenseRepo'
import type { Invite, Member } from '../../domain/types'
import { toE164India } from '../../domain/validation'
import { db } from '../../lib/firebase'
import { formatPhone } from '../../lib/format'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { SelectField, TextField } from '../../ui/Field'
import { useDoctors } from '../queue/useDoctors'
import { doctorName } from '../../domain/doctors'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { Link } from 'react-router-dom'
import { TIER_INFO } from '../../domain/tiers'
import { useFeatures } from '../plan/useFeatures'

export function StaffPage() {
  const { clinic, user, actor } = useClinic()
  const online = useOnlineStatus()
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [formErrors, setFormErrors] = useState<{ name?: string; phone?: string }>({})
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  // Shown at once; the clinic record catches up when the server confirms.
  const [staffExpenses, setStaffExpenses] = useState<boolean | null>(null)
  const { staff: staffLimit, tier } = useFeatures()
  const doctors = useDoctors()

  useEffect(() => {
    if (!db) return
    const a = watchMembers(db, clinic.id, setMembers)
    const b = watchInvites(db, clinic.id, setInvites)
    return () => {
      a()
      b()
    }
  }, [clinic.id])

  async function write(p: Promise<unknown>, success?: string) {
    setMessage(null)
    try {
      const r = await runWrite(p, online)
      if (success) setMessage({ tone: 'success', text: r === 'synced' ? success : `${success} Will sync when online.` })
    } catch (err) {
      setMessage({ tone: 'error', text: friendlyError(err) })
    }
  }

  async function invite(e: FormEvent) {
    e.preventDefault()
    if (!db) return
    const e164 = toE164India(phone)
    const errs = {
      name: name.trim() ? undefined : 'Enter the staff member’s name',
      phone: e164 ? undefined : 'Enter a valid 10-digit mobile number',
    }
    if (e164 && members.some((m) => m.phone === e164)) errs.phone = 'This number is already on your staff list'
    setFormErrors(errs)
    if (errs.name || errs.phone || !e164 || full) return
    setBusy(true)
    await write(
      inviteStaff(db, clinic, actor, { name: name.trim(), phone: e164 }),
      `Invite sent. ${name.trim()} can now sign in with ${formatPhone(e164)}.`,
    )
    setBusy(false)
    setName('')
    setPhone('')
  }

  // Staff logins in use: active staff and invites not yet accepted.
  const staffUsed = members.filter((m) => m.role === 'staff' && m.active).length + invites.length
  const full = staffLimit !== null && staffUsed >= staffLimit
  const limitText =
    staffLimit === null || tier === 'trial'
      ? null
      : `${TIER_INFO[tier].name} includes ${staffLimit === 1 ? '1 staff login' : `${staffLimit} staff logins`}. ${staffUsed} in use.`

  const sorted = [...members].sort((a, b) => Number(b.role === 'owner') - Number(a.role === 'owner') || a.name.localeCompare(b.name))

  return (
    <div className="max-w-2xl">
      <PageHeader title="App logins" subtitle="People who can use this clinic's app" />
      {message && (
        <div className="mb-4">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}

      <Card className="mb-4">
        <ul className="divide-y divide-stone-100">
          {sorted.map((m) => {
            const isSelf = m.uid === user.uid
            return (
              <li key={m.uid} className={`flex flex-wrap items-center gap-3 py-3 ${m.active ? '' : 'opacity-60'}`}>
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    {m.name} {isSelf && <span className="text-sm font-normal text-stone-600">(you)</span>}
                  </p>
                  <p className="text-xs text-stone-600">
                    {formatPhone(m.phone)} · {m.role === 'owner' ? 'Owner' : 'Staff'}
                    {m.doctorId && doctors.some((d) => d.id === m.doctorId) && ` · Doctor login: ${doctorName(doctors, m.doctorId, '')}`}
                    {!m.active && ' · Access off'}
                  </p>
                </div>
                {!isSelf && m.active && (
                  <SelectField
                    label={`Who is ${m.name}?`}
                    className="!min-h-10 py-1 text-sm"
                    value={doctors.some((d) => d.id === m.doctorId) ? m.doctorId : ''}
                    options={[{ value: '', label: 'Reception / other staff' }, ...doctors.map((d) => ({ value: d.id, label: d.name }))]}
                    onChange={(e) => {
                      const id = e.target.value
                      const label = doctorName(doctors, id, '')
                      if (db)
                        void write(
                          updateMember(db, clinic.id, actor, m, { doctorId: id }, label),
                          id
                            ? `When ${m.name} signs in, the app opens on ${label === m.name ? 'their own' : `${label}'s`} queue.`
                            : `${m.name} is now reception / other staff.`,
                        )
                    }}
                  />
                )}
                {!isSelf && (
                  <Button
                    variant={m.active ? 'danger' : 'secondary'}
                    disabled={!m.active && full}
                    title={!m.active && full ? 'Your plan has no free staff login' : undefined}
                    onClick={() =>
                      db &&
                      void write(
                        updateMember(db, clinic.id, actor, m, { active: !m.active }),
                        m.active ? `${m.name} can no longer use the app.` : `${m.name} can use the app again.`,
                      )
                    }
                  >
                    {m.active ? 'Turn off access' : 'Turn on access'}
                  </Button>
                )}
              </li>
            )
          })}
          {invites.map((inv) => (
            <li key={inv.phone} className="flex flex-wrap items-center gap-3 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{inv.name}</p>
                <p className="text-xs text-stone-600">{formatPhone(inv.phone)} · Invited, not joined yet</p>
              </div>
              <Button variant="secondary" onClick={() => db && void write(cancelInvite(db, clinic.id, actor, inv), 'Invite cancelled.')}>
                Cancel invite
              </Button>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Invite staff">
        <p className="mb-3 text-sm text-stone-600">
          They sign in with this mobile number and join your clinic automatically. Staff can register patients and take payments, but cannot
          change settings. A doctor can have their own login too: invite them here, then choose their name under “Who is …?” so the app
          opens on their own queue.
        </p>
        {limitText && <p className="mb-3 text-sm text-stone-700">{limitText}</p>}
        {full && (
          <div className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900 ring-1 ring-amber-200" role="status">
            All staff logins in your plan are in use. Turn off someone&apos;s access, or{' '}
            <Link to="/plans" className="font-semibold underline">
              move to a bigger plan
            </Link>
            .
          </div>
        )}
        <form onSubmit={(e) => void invite(e)} className="grid gap-3 sm:grid-cols-2" noValidate>
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} error={formErrors.name} placeholder="Ravi" />
          <TextField
            label="Mobile number"
            prefix="+91"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
            error={formErrors.phone}
          />
          <Button type="submit" busy={busy} disabled={full} className="sm:col-span-2">
            Send invite
          </Button>
        </form>
      </Card>

      <Card title="What staff can do" className="mt-4">
        <label className="flex min-h-11 cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-5 w-5 accent-brand-700"
            checked={staffExpenses ?? clinic.staffCanAddExpenses !== false}
            onChange={(e) => {
              if (!db) return
              setStaffExpenses(e.target.checked)
              const saving = setStaffCanAddExpenses(db, clinic.id, actor, e.target.checked).catch((err: unknown) => {
                setStaffExpenses(null) // show the real setting again
                throw err
              })
              void write(saving, 'Saved.')
            }}
          />
          <span>
            <span className="block font-medium">Staff can record expenses</span>
            <span className="block text-sm text-stone-600">
              They see only the expenses they entered; salaries and rent stay private to you.
            </span>
          </span>
        </label>
      </Card>
    </div>
  )
}
