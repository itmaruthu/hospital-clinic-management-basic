import { useId, useState, type FormEvent } from 'react'
import {
  EMPTY_DOCTOR,
  isListedSpecialisation,
  SPECIALISATION_GROUPS,
  validateDoctor,
  type DoctorErrors,
  type DoctorInput,
  type DoctorValue,
} from '../../domain/doctors'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'

const OTHER = '__other'

interface Props {
  initial?: DoctorInput
  /** The other doctors' names, so the same doctor isn't added twice. */
  others: string[]
  submitLabel: string
  busy: boolean
  onSave: (value: DoctorValue) => Promise<boolean>
  onCancel?: () => void
}

/** A doctor's name and details: qualification, specialisation, registration number and room. */
export function DoctorForm({ initial = EMPTY_DOCTOR, others, submitLabel, busy, onSave, onCancel }: Props) {
  const id = useId()
  const [form, setForm] = useState<DoctorInput>(initial)
  const [errors, setErrors] = useState<DoctorErrors>({})
  const [submitted, setSubmitted] = useState(false)
  // A saved specialisation that isn't in the list (typed before, or "Other") opens the text box.
  const [otherSpec, setOtherSpec] = useState(() => !!initial.specialisation && !isListedSpecialisation(initial.specialisation))
  const specChoice = otherSpec ? OTHER : form.specialisation
  const set = (k: keyof DoctorInput) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: undefined }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    setSubmitted(true)
    const { value, errors } = validateDoctor(form, others)
    setErrors(errors)
    if (!value || (otherSpec && !form.specialisation.trim())) return
    void onSave(value).then((ok) => {
      if (ok && !onCancel) {
        setForm(EMPTY_DOCTOR)
        setOtherSpec(false)
        setSubmitted(false)
      }
    })
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
      <TextField
        label="Doctor's name"
        value={form.name}
        maxLength={80}
        onChange={set('name')}
        error={errors.name}
        placeholder="Dr. Arun Kumar"
      />
      <TextField
        label="Qualification (optional)"
        value={form.qualification}
        maxLength={80}
        onChange={set('qualification')}
        error={errors.qualification}
        placeholder="MBBS, MD"
      />
      <div>
        <label htmlFor={`${id}-spec`} className="mb-1 block text-sm font-medium text-stone-700">
          Specialisation (optional)
        </label>
        <select
          id={`${id}-spec`}
          value={specChoice}
          onChange={(e) => {
            const v = e.target.value
            setOtherSpec(v === OTHER)
            setForm((f) => ({ ...f, specialisation: v === OTHER || v === '' ? '' : v }))
          }}
          className="min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
        >
          <option value="">Not set</option>
          {SPECIALISATION_GROUPS.map((g) => (
            <optgroup key={g.group} label={g.group}>
              {g.items.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={OTHER}>Other (type it)</option>
        </select>
      </div>
      {specChoice === OTHER && (
        <TextField
          label="Other specialisation"
          value={form.specialisation}
          maxLength={60}
          autoFocus={otherSpec}
          onChange={set('specialisation')}
          error={
            errors.specialisation ?? (submitted && !form.specialisation.trim() ? 'Type the specialisation, or choose Not set' : undefined)
          }
          placeholder="e.g. Sexologist"
        />
      )}
      <TextField
        label="Registration no. (optional)"
        hint="Medical Council registration, printed on prescriptions"
        value={form.regNo}
        maxLength={40}
        onChange={set('regNo')}
        error={errors.regNo}
        placeholder="TNMC 123456"
      />
      <TextField label="Room (optional)" value={form.room} maxLength={30} onChange={set('room')} error={errors.room} placeholder="Room 2" />
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" busy={busy}>
          {submitLabel}
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
