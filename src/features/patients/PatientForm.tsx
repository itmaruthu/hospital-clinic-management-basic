import { useState, type FormEvent, type ReactNode } from 'react'
import { GENDER_LABEL, validatePatient, type Gender, type PatientErrors, type PatientInput } from '../../domain/patients'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'

interface Props {
  initial: PatientInput
  submitLabel: string
  busy?: boolean
  /** Shown under the phone field, e.g. patients already registered on that number. */
  phoneExtra?: (phone: string) => ReactNode
  /** More fields shown above the button, e.g. today's visit details. */
  extra?: ReactNode
  /** Checks those fields when the form is sent; false stops the save. */
  extraValid?: () => boolean
  onSubmit: (input: PatientInput, ageChanged: boolean) => void
}

const GENDERS = Object.keys(GENDER_LABEL) as Gender[]

/**
 * Same fields as the paper register (name and phone required, address) plus optional age
 * and gender. Phone comes first so a returning family is spotted immediately.
 */
export function PatientForm({ initial, submitLabel, busy, phoneExtra, extra, extraValid, onSubmit }: Props) {
  const [form, setForm] = useState(initial)
  const [errors, setErrors] = useState<PatientErrors>({})
  const [touched, setTouched] = useState<Partial<Record<keyof PatientInput, boolean>>>({})

  function set<K extends keyof PatientInput>(key: K, value: PatientInput[K]) {
    const next = { ...form, [key]: value }
    setForm(next)
    if (errors[key] && !validatePatient(next)[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function blur(key: keyof PatientInput) {
    setTouched((t) => ({ ...t, [key]: true }))
    setErrors((e) => ({ ...e, [key]: validatePatient(form)[key] }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const found = validatePatient(form)
    setErrors(found)
    setTouched({ name: true, phone: true, address: true, ageYears: true, ageMonths: true })
    const extraOk = extraValid ? extraValid() : true
    if (Object.values(found).some(Boolean) || !extraOk) return
    onSubmit(form, form.ageYears !== initial.ageYears || form.ageMonths !== initial.ageMonths)
  }

  const err = (k: keyof PatientInput) => (touched[k] ? errors[k] : undefined)

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <div>
        <TextField
          label="Mobile number"
          prefix="+91"
          type="tel"
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          value={form.phone}
          onChange={(e) => set('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
          onBlur={() => blur('phone')}
          error={err('phone')}
          hint="Family members can share one number"
        />
        {phoneExtra?.(form.phone)}
      </div>

      <TextField
        label="Patient name"
        autoComplete="off"
        autoCapitalize="words"
        value={form.name}
        onChange={(e) => set('name', e.target.value)}
        onBlur={() => blur('name')}
        error={err('name')}
      />

      <fieldset>
        <legend className="mb-1 block text-sm font-medium text-stone-700">Age (optional)</legend>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="Years"
            inputMode="numeric"
            maxLength={3}
            value={form.ageYears}
            onChange={(e) => set('ageYears', e.target.value.replace(/\D/g, '').slice(0, 3))}
            onBlur={() => blur('ageYears')}
            error={err('ageYears')}
          />
          <TextField
            label="Months"
            inputMode="numeric"
            maxLength={2}
            value={form.ageMonths}
            onChange={(e) => set('ageMonths', e.target.value.replace(/\D/g, '').slice(0, 2))}
            onBlur={() => blur('ageMonths')}
            error={err('ageMonths')}
            hint="For small children"
          />
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 block text-sm font-medium text-stone-700">Gender (optional)</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {GENDERS.map((g) => {
            const selected = form.gender === g
            return (
              <button
                key={g}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => set('gender', selected ? null : g)}
                className={`min-h-11 rounded-lg text-sm font-medium ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                  selected ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'
                }`}
              >
                {GENDER_LABEL[g]}
              </button>
            )
          })}
        </div>
      </fieldset>

      <TextField
        label="Address / area (optional)"
        autoComplete="off"
        value={form.address}
        onChange={(e) => set('address', e.target.value)}
        onBlur={() => blur('address')}
        error={err('address')}
        placeholder="Street, village or area"
      />

      {extra}
      <Button type="submit" full busy={busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
