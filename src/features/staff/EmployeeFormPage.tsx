import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import {
  EMPTY_EMPLOYEE,
  EMPTY_PAY,
  employeeToForm,
  JOB_LABEL,
  JOBS,
  validateEmployee,
  validatePay,
  WEEKDAYS,
  type Employee,
  type EmployeeForm,
  type PayForm,
} from '../../domain/staff'
import { localDateKey } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { SelectField, TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'
import { PayFields } from './PayFields'
import { useEmployees, useMembers, useStaffActions } from './useStaff'

/** Add a person to the staff register, or change their details (owner). */
export function EmployeeFormPage() {
  const { id } = useParams()
  const employees = useEmployees()
  const existing = id ? employees?.find((e) => e.id === id) : undefined
  if (!employees) return <p className="text-stone-600">Loading…</p>
  if (id && !existing) return <Notice tone="error">This person is not on the staff register.</Notice>
  return <EmployeeFormInner key={existing?.id ?? 'new'} existing={existing} employees={employees} />
}

function EmployeeFormInner({ existing, employees }: { existing?: Employee; employees: Employee[] }) {
  const navigate = useNavigate()
  const today = localDateKey(useNow())
  const online = useOnlineStatus()
  const { pro } = useFeatures()
  const members = useMembers() ?? []
  const existingId = existing?.id
  const actions = useStaffActions()
  const [form, setForm] = useState<EmployeeForm>(existing ? employeeToForm(existing) : EMPTY_EMPLOYEE)
  const [pay, setPay] = useState<PayForm>(EMPTY_PAY)
  const [errors, setErrors] = useState<Partial<Record<keyof EmployeeForm, string>>>({})
  const [payErrors, setPayErrors] = useState<Partial<Record<keyof PayForm, string>>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (!pro)
    return (
      <ProUpsell title="Staff, attendance and payroll">
        Keep a register of everyone who works here, mark attendance and work out salaries.
      </ProUpsell>
    )

  // Logins not already linked to someone else on the register.
  const linked = new Set(employees.filter((e) => e.uid && e.id !== existingId).map((e) => e.uid))
  const loginOptions = [
    { value: '', label: 'No app login' },
    ...members
      .filter((m) => m.active && !linked.has(m.uid))
      .map((m) => ({ value: m.uid, label: `${m.name} (${m.role === 'owner' ? 'Owner' : 'Staff'})` })),
  ]
  const set = <K extends keyof EmployeeForm>(k: K, v: EmployeeForm[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function save(e: FormEvent) {
    e.preventDefault()
    setError('')
    const r = validateEmployee(form, today)
    // Pay is optional when adding: leave the amount empty to add it later.
    const p = !existing && pay.amount.trim() ? validatePay(pay) : { errors: {}, terms: undefined }
    setErrors(r.errors)
    setPayErrors(p.errors)
    if (!r.input || Object.keys(p.errors).length) {
      document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    setBusy(true)
    try {
      if (existing) {
        await actions.update(existing, r.input)
        navigate(`/staff/${existing.id}`, { replace: true, state: { saved: 'Details saved.' } })
      } else {
        const write = actions.add(r.input, p.terms)
        // Offline: the add is kept on this device; go back to the list.
        if (!online) {
          write.catch((err: unknown) => console.error('Queued staff add failed', err))
          navigate('/staff', { replace: true, state: { saved: `${r.input.name} added. Will sync when online.` } })
          return
        }
        const newId = await write
        navigate(`/staff/${newId}`, { replace: true, state: { saved: `${r.input.name} added to the staff register.` } })
      }
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  return (
    <div className="max-w-2xl">
      <Link
        to={existing ? `/staff/${existing.id}` : '/staff'}
        className="mb-2 inline-flex min-h-11 items-center text-sm font-semibold text-brand-700"
      >
        ‹ {existing ? existing.name : 'Staff'}
      </Link>
      <PageHeader
        title={existing ? 'Change staff details' : 'Add staff'}
        subtitle="Everyone who works here, even if they never use the app."
      />
      <form onSubmit={(e) => void save(e)} noValidate className="space-y-4">
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Name"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              error={errors.name}
              autoComplete="off"
            />
            <SelectField
              label="Job"
              value={form.job}
              onChange={(e) => set('job', e.target.value as EmployeeForm['job'])}
              error={errors.job}
              aria-invalid={errors.job ? true : undefined}
              options={[{ value: '', label: 'Choose the job' }, ...JOBS.map((j) => ({ value: j, label: JOB_LABEL[j] }))]}
            />
            {form.job === 'other' && (
              <TextField label="Which job?" value={form.jobNote} onChange={(e) => set('jobNote', e.target.value)} error={errors.jobNote} />
            )}
            <TextField
              label="Mobile number (optional)"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => set('phone', e.target.value)}
              error={errors.phone}
            />
            <TextField
              label="Joined on (optional)"
              type="date"
              max={today}
              value={form.joinedOn}
              onChange={(e) => set('joinedOn', e.target.value)}
              error={errors.joinedOn}
              hint="Pay starts from this day"
            />
            <SelectField
              label="Weekly off"
              value={form.weeklyOff}
              onChange={(e) => set('weeklyOff', e.target.value)}
              error={errors.weeklyOff}
              options={[...WEEKDAYS.map((d, i) => ({ value: String(i), label: d })), { value: '-1', label: 'No fixed weekly off' }]}
            />
            <SelectField
              label="App login (optional)"
              value={form.uid}
              onChange={(e) => set('uid', e.target.value)}
              options={loginOptions}
              hint="Linked staff can tap “I'm here” and see their own payslips"
            />
          </div>
        </Card>
        {!existing && (
          <Card title="Pay (only you see this)">
            <PayFields value={pay} onChange={setPay} errors={payErrors} />
            <p className="mt-2 text-xs text-stone-600">Leave the amount empty to add it later.</p>
          </Card>
        )}
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" busy={busy} full>
          {existing ? 'Save details' : 'Add to staff'}
        </Button>
      </form>
    </div>
  )
}
