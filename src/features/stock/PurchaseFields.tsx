import { useId } from 'react'
import { expiryRange, type PurchaseForm } from '../../domain/stock'
import { TextField } from '../../ui/Field'

/** Optional purchase details of a delivery: batch, expiry, supplier, price paid (Plus). */
export function PurchaseFields({
  value,
  errors,
  suppliers,
  today,
  onChange,
}: {
  value: PurchaseForm
  errors: Partial<Record<keyof PurchaseForm, string>>
  suppliers: string[]
  /** YYYY-MM-DD, for the range the calendar offers. */
  today: string
  onChange: (key: keyof PurchaseForm, v: string) => void
}) {
  const id = useId()
  const range = expiryRange(today)
  return (
    <fieldset className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-1 text-sm font-medium text-stone-700">Purchase details (optional)</legend>
      <TextField
        label="Batch no."
        value={value.batch}
        maxLength={30}
        onChange={(e) => onChange('batch', e.target.value.toUpperCase())}
        error={errors.batch}
        placeholder="B2417"
      />
      <TextField
        label="Expiry date"
        type="date"
        min={range.min}
        max={range.max}
        value={value.expiry}
        onChange={(e) => onChange('expiry', e.target.value)}
        error={errors.expiry}
        hint="As printed on the strip"
      />
      <TextField
        label="Supplier"
        list={`${id}-s`}
        value={value.supplier}
        maxLength={80}
        onChange={(e) => onChange('supplier', e.target.value)}
        error={errors.supplier}
        placeholder="Sri Balaji Pharma"
      />
      <datalist id={`${id}-s`}>
        {suppliers.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <TextField
        label="Price paid per unit"
        hint="For your profit on each medicine"
        prefix="₹"
        inputMode="decimal"
        value={value.cost}
        onChange={(e) => onChange('cost', e.target.value.replace(/[^\d.]/g, ''))}
        error={errors.cost}
        placeholder="1.20"
      />
    </fieldset>
  )
}
