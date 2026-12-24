import { useState, type FormEvent } from 'react'
import { rupeesText } from '../../domain/billing'
import {
  EMPTY_PURCHASE,
  validateMedicine,
  validatePurchase,
  type Medicine,
  type MedicineErrors,
  type MedicineForm as Form,
  type MedicineValues,
  type Purchase,
  type PurchaseForm,
} from '../../domain/stock'
import { Button } from '../../ui/Button'
import { TextField } from '../../ui/Field'
import { PurchaseFields } from './PurchaseFields'

/** Add a medicine (with opening stock), or edit one's name, price and alert level. */
export function MedicineForm({
  medicine,
  otherNames,
  busy,
  purchase,
  onSave,
  onCancel,
}: {
  medicine?: Medicine
  /** New medicine: ask for the opening stock's batch, expiry, supplier and price paid (Plus). */
  purchase?: { today: string; suppliers: string[] }
  otherNames: string[]
  busy?: boolean
  onSave: (v: MedicineValues, purchase: Purchase) => void
  onCancel: () => void
}) {
  const [form, setForm] = useState<Form>({
    name: medicine?.name ?? '',
    price: medicine ? rupeesText(medicine.price) : '',
    stock: '',
    lowAt: medicine ? String(medicine.lowAt) : '',
  })
  const [errors, setErrors] = useState<MedicineErrors>({})
  const [buy, setBuy] = useState<PurchaseForm>(EMPTY_PURCHASE)
  const [buyErrors, setBuyErrors] = useState<Partial<Record<keyof PurchaseForm, string>>>({})
  const isNew = !medicine

  function set(key: keyof Form, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const { values, errors } = validateMedicine(form, otherNames, isNew)
    setErrors(errors)
    const asked = purchase && !medicine
    const checked = asked ? validatePurchase(buy, purchase.today) : { value: {}, errors: {} }
    setBuyErrors(checked.errors)
    if (values && checked.value) onSave(values, checked.value)
  }

  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 6)
  return (
    <form onSubmit={submit} noValidate className="grid gap-3 sm:grid-cols-2">
      <div className="sm:col-span-2">
        <TextField
          label="Medicine name"
          value={form.name}
          maxLength={80}
          autoFocus={isNew}
          onChange={(e) => set('name', e.target.value)}
          error={errors.name}
          placeholder="Paracetamol 500 mg"
        />
      </div>
      <TextField
        label="Selling price per unit"
        hint="Per tablet, strip or bottle: however you sell it"
        prefix="₹"
        inputMode="decimal"
        value={form.price}
        onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))}
        error={errors.price}
        placeholder="2"
      />
      {isNew && (
        <TextField
          label="Units in stock now"
          inputMode="numeric"
          value={form.stock}
          onChange={(e) => set('stock', digits(e.target.value))}
          error={errors.stock}
          placeholder="0"
        />
      )}
      <TextField
        label="Warn when it falls to (optional)"
        hint="Shown as “running low” at or below this many units"
        inputMode="numeric"
        value={form.lowAt}
        onChange={(e) => set('lowAt', digits(e.target.value))}
        error={errors.lowAt}
        placeholder="10"
      />
      {purchase && isNew && (
        <div className="sm:col-span-2">
          <PurchaseFields
            value={buy}
            errors={buyErrors}
            suppliers={purchase.suppliers}
            today={purchase.today}
            onChange={(k, v) => {
              setBuy((b) => ({ ...b, [k]: v }))
              setBuyErrors((e) => ({ ...e, [k]: undefined }))
            }}
          />
        </div>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" busy={busy}>
          {isNew ? 'Add medicine' : 'Save changes'}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
