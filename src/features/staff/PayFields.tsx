import type { PayForm } from '../../domain/staff'
import { SelectField, TextField } from '../../ui/Field'

/** Monthly salary or daily wage, and the free leave for a monthly salary. Owner only. */
export function PayFields({
  value,
  onChange,
  errors,
}: {
  value: PayForm
  onChange: (v: PayForm) => void
  errors: Partial<Record<keyof PayForm, string>>
}) {
  const monthly = value.payType === 'monthly'
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <SelectField
        label="Paid"
        value={value.payType}
        onChange={(e) => onChange({ ...value, payType: e.target.value as PayForm['payType'] })}
        options={[
          { value: 'monthly', label: 'Monthly salary' },
          { value: 'daily', label: 'Daily wage' },
        ]}
      />
      <TextField
        label={monthly ? 'Salary per month' : 'Wage per day'}
        prefix="₹"
        inputMode="numeric"
        value={value.amount}
        onChange={(e) => onChange({ ...value, amount: e.target.value })}
        error={errors.amount}
      />
      {monthly && (
        <TextField
          label="Leave days allowed per month, without a cut"
          inputMode="decimal"
          value={value.freeLeaves}
          onChange={(e) => onChange({ ...value, freeLeaves: e.target.value })}
          error={errors.freeLeaves}
          hint="Absences beyond this are cut from the salary. Weekly offs and holidays are always paid."
        />
      )}
    </div>
  )
}
