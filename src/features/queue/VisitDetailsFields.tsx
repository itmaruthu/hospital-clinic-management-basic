import { bmiBand, bmiFromForm, SUGAR_LABEL, type SugarKind, type VitalsForm } from '../../domain/vitals'
import { SelectField, TextField } from '../../ui/Field'

export interface VisitDetailsForm {
  complaint: string
  vitals: VitalsForm
}

export type VisitDetailsErrors = Partial<Record<keyof VitalsForm | 'complaint', string>>

/**
 * Reason for visit and the optional desk readings (temperature, BP, sugar, height, weight),
 * with the BMI worked out as height and weight are typed. Used when registering a patient
 * with a token, and on the queue card.
 */
export function VisitDetailsFields({
  value,
  errors,
  adult = true,
  hideReason,
  onChange,
}: {
  value: VisitDetailsForm
  errors: VisitDetailsErrors
  /** Children: the BMI band is not shown (it depends on age). */
  adult?: boolean
  /** Only the readings (the reason is edited elsewhere). */
  hideReason?: boolean
  onChange: (next: VisitDetailsForm) => void
}) {
  const v = value.vitals
  const setV = (key: keyof VitalsForm, x: string) => onChange({ ...value, vitals: { ...v, [key]: x } })
  const dec = (s: string) => s.replace(/[^\d.]/g, '')
  const b = bmiFromForm(v)
  return (
    <div className="space-y-3">
      {!hideReason && (
        <TextField
          label="Reason for visit (optional)"
          maxLength={200}
          value={value.complaint}
          placeholder="e.g. Fever for 3 days"
          onChange={(e) => onChange({ ...value, complaint: e.target.value })}
          error={errors.complaint}
        />
      )}
      <fieldset>
        <legend className="mb-1 text-sm font-medium text-stone-700">Readings (optional)</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <TextField
            label="Temperature (°F)"
            inputMode="decimal"
            maxLength={5}
            placeholder="98.6"
            value={v.temp}
            onChange={(e) => setV('temp', dec(e.target.value))}
            error={errors.temp}
          />
          <TextField
            label="BP (mmHg)"
            inputMode="numeric"
            maxLength={7}
            placeholder="120/80"
            value={v.bp}
            onChange={(e) => setV('bp', e.target.value.replace(/[^\d/]/g, ''))}
            error={errors.bp}
          />
          <TextField
            label="Sugar (mg/dL)"
            inputMode="numeric"
            maxLength={3}
            placeholder="110"
            value={v.sugar}
            onChange={(e) => setV('sugar', e.target.value.replace(/\D/g, ''))}
            error={errors.sugar}
          />
          <SelectField
            label="Sugar taken"
            value={v.sugarKind}
            onChange={(e) => setV('sugarKind', e.target.value as SugarKind)}
            options={(Object.keys(SUGAR_LABEL) as SugarKind[]).map((k) => ({ value: k, label: SUGAR_LABEL[k] }))}
          />
          <TextField
            label="Height (cm)"
            inputMode="decimal"
            maxLength={5}
            placeholder="165"
            value={v.height}
            onChange={(e) => setV('height', dec(e.target.value))}
            error={errors.height}
          />
          <TextField
            label="Weight (kg)"
            inputMode="decimal"
            maxLength={5}
            placeholder="62.5"
            value={v.weight}
            onChange={(e) => setV('weight', dec(e.target.value))}
            error={errors.weight}
          />
        </div>
        <p className="mt-2 min-h-6 text-sm text-stone-700" aria-live="polite">
          {b !== null ? (
            <>
              BMI <span className="font-semibold">{b}</span>
              {adult && ` · ${bmiBand(b)}`}
            </>
          ) : (
            <span className="text-stone-600">BMI is worked out when height and weight are entered.</span>
          )}
        </p>
      </fieldset>
    </div>
  )
}
