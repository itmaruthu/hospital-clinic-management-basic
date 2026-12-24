import { useState, type FormEvent } from 'react'
import { SPECIALTIES } from '../../domain/specialties'
import type { ClinicProfile } from '../../domain/types'
import { cleanClinicProfile, validateClinicProfile, type FieldErrors } from '../../domain/validation'
import { Button } from '../../ui/Button'
import { SelectField, TextField } from '../../ui/Field'
import { UpiSetup } from './UpiSetup'

const SPLIT_HOURS = Array.from({ length: 9 }, (_, i) => 10 + i).map((h) => ({
  value: h,
  label: `${h > 12 ? h - 12 : h}:00 ${h >= 12 ? 'PM' : 'AM'}`,
}))

interface Props {
  initial: ClinicProfile
  submitLabel: string
  busy?: boolean
  /** On sign-up the specialty loads default services; later changes don't. */
  specialtyHint?: string
  /** Sign-up shows only the required fields first; the rest can wait (they are all in Settings). */
  foldOptional?: boolean
  onSubmit: (profile: ClinicProfile) => void
}

export function ClinicProfileForm({ initial, submitLabel, busy, specialtyHint, foldOptional, onSubmit }: Props) {
  const [form, setForm] = useState<ClinicProfile>(initial)
  const [errors, setErrors] = useState<FieldErrors<ClinicProfile>>({})
  const [touched, setTouched] = useState<Partial<Record<keyof ClinicProfile, boolean>>>({})

  function set<K extends keyof ClinicProfile>(key: K, value: ClinicProfile[K]) {
    const next = { ...form, [key]: value }
    setForm(next)
    // Clear an error as soon as the field becomes valid.
    if (errors[key] && !validateClinicProfile(next)[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function blur(key: keyof ClinicProfile) {
    setTouched((t) => ({ ...t, [key]: true }))
    setErrors((e) => ({ ...e, [key]: validateClinicProfile(form)[key] }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const found = validateClinicProfile(form)
    setErrors(found)
    setTouched({ name: true, doctorName: true, address: true, phone: true, upiId: true })
    if (Object.values(found).some(Boolean)) return
    onSubmit(cleanClinicProfile(form))
  }

  const err = (k: keyof ClinicProfile) => (touched[k] ? errors[k] : undefined)
  const optionalError = Boolean(err('address') || err('phone') || err('upiId'))

  const optionalFields = (
    <>
      <TextField
        label="Address (optional)"
        value={form.address}
        onChange={(e) => set('address', e.target.value)}
        onBlur={() => blur('address')}
        error={err('address')}
        autoComplete="street-address"
        placeholder="12, Main Road, Madurai"
      />
      <TextField
        label="Clinic phone (optional)"
        prefix="+91"
        type="tel"
        inputMode="numeric"
        maxLength={10}
        value={form.phone}
        onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
        onBlur={() => blur('phone')}
        error={err('phone')}
        hint="Printed on receipts and reports"
      />
      <TextField
        label="UPI ID (optional)"
        value={form.upiId}
        onChange={(e) => {
          // A UPI ID typed by hand replaces one read from a QR photo.
          const upiId = e.target.value.trim()
          setForm((f) => ({ ...f, upiId, upiUri: '' }))
          if (errors.upiId && !validateClinicProfile({ ...form, upiId }).upiId) setErrors((x) => ({ ...x, upiId: undefined }))
        }}
        onBlur={() => blur('upiId')}
        error={err('upiId')}
        autoCapitalize="none"
        autoCorrect="off"
        placeholder="clinicname@okaxis"
        hint="Bills paid by UPI show a QR with the amount for the patient to scan"
      />
      <UpiSetup
        clinicName={form.name}
        upiId={form.upiId}
        upiUri={form.upiUri ?? ''}
        onRead={(upiId, upiUri) => {
          setForm((f) => ({ ...f, upiId, upiUri }))
          setErrors((x) => ({ ...x, upiId: undefined }))
        }}
      />
      <SelectField
        label="Evening session starts at"
        value={form.sessionSplitHour}
        onChange={(e) => set('sessionSplitHour', Number(e.target.value))}
        options={SPLIT_HOURS}
        hint="Token numbers restart from 1 for the evening session"
      />
    </>
  )

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <TextField
        label="Clinic name"
        value={form.name}
        onChange={(e) => set('name', e.target.value)}
        onBlur={() => blur('name')}
        error={err('name')}
        autoComplete="organization"
        placeholder="Sri Lakshmi Clinic"
      />
      <TextField
        label="Doctor's name"
        value={form.doctorName}
        onChange={(e) => set('doctorName', e.target.value)}
        onBlur={() => blur('doctorName')}
        error={err('doctorName')}
        autoComplete="name"
        placeholder="Dr. Priya Raman"
      />
      <SelectField
        label="Specialty"
        value={form.specialty}
        onChange={(e) => set('specialty', e.target.value as ClinicProfile['specialty'])}
        options={SPECIALTIES.map((s) => ({ value: s.id, label: s.label }))}
        hint={specialtyHint}
      />
      {foldOptional ? (
        <details className="group rounded-lg border border-stone-200" open={optionalError || undefined}>
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium text-brand-700">
            <span aria-hidden className="transition-transform group-open:rotate-90">
              ›
            </span>
            Add address, UPI ID and session time (optional)
          </summary>
          <div className="space-y-4 px-3 pt-1 pb-4">{optionalFields}</div>
        </details>
      ) : (
        optionalFields
      )}
      <Button type="submit" full busy={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
