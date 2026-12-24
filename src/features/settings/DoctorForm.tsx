import { useId, useState, type FormEvent } from 'react'
import { EMPTY_DOCTOR, SPECIALISATIONS, validateDoctor, type DoctorErrors, type DoctorInput, type DoctorValue } from '../../domain/doctors'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'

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
  const set = (k: keyof DoctorInput) => (e: { target: { value: string } }) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors((x) => ({ ...x, [k]: undefined }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const { value, errors } = validateDoctor(form, others)
    setErrors(errors)
    if (!value) return
    void onSave(value).then((ok) => ok && !onCancel && setForm(EMPTY_DOCTOR))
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
      <TextField
        label="Specialisation (optional)"
        value={form.specialisation}
        maxLength={60}
        list={`${id}-spec`}
        onChange={set('specialisation')}
        error={errors.specialisation}
        placeholder="General physician"
      />
      <datalist id={`${id}-spec`}>
        {SPECIALISATIONS.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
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
