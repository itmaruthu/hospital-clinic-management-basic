import { useEffect, useState, type FormEvent } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { addService, updateService, watchServices } from '../../data/clinicRepo'
import type { Service } from '../../domain/types'
import { db } from '../../lib/firebase'
import { formatINR } from '../../lib/format'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError, runWrite } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { setReadyFlag } from '../../domain/setup'

function parsePrice(value: string): number | null {
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(value.trim())) return null
  return Number(value)
}

export function ServicesPage() {
  const { clinic, actor } = useClinic()
  const online = useOnlineStatus()
  const [services, setServices] = useState<Service[] | null>(null)
  const [error, setError] = useState('')
  const [newName, setNewName] = useState('')
  const [newPrice, setNewPrice] = useState('')
  const [addError, setAddError] = useState<{ name?: string; price?: string }>({})
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    if (!db) return
    return watchServices(db, clinic.id, setServices, (e) => setError(friendlyError(e)))
  }, [clinic.id])

  // Opening this page ticks "Check your fees" in the owner's Get ready list.
  useEffect(() => setReadyFlag(clinic.id, 'fees'), [clinic.id])

  async function write(p: Promise<unknown>) {
    setError('')
    try {
      await runWrite(p, online)
    } catch (err) {
      setError(friendlyError(err))
    }
  }

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!db) return
    const price = parsePrice(newPrice)
    const errs = {
      name: newName.trim() ? undefined : 'Enter a service name',
      price: price === null ? 'Enter a price in rupees, e.g. 250' : undefined,
    }
    setAddError(errs)
    if (errs.name || errs.price || price === null) return
    const sortOrder = Math.max(-1, ...(services ?? []).map((s) => s.sortOrder)) + 1
    setAdding(true)
    await write(addService(db, clinic.id, actor, { name: newName.trim(), price, active: true, sortOrder }))
    setAdding(false)
    setNewName('')
    setNewPrice('')
  }

  return (
    <div className="max-w-2xl">
      <PageHeader title="Services & fees" subtitle="Default prices used when billing. Staff can still change the amount on a bill." />
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      <Card className="mb-4">
        {services === null ? (
          <p className="text-sm text-stone-600">Loading…</p>
        ) : services.length === 0 ? (
          <p className="text-sm text-stone-600">No services yet. Add your first one below.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {services.map((s) => (
              <ServiceRow
                key={s.id}
                service={s}
                onChange={(changes) => db && void write(updateService(db, clinic.id, actor, s, changes))}
              />
            ))}
          </ul>
        )}
      </Card>

      <Card title="Add a service">
        <form onSubmit={(e) => void add(e)} className="grid gap-3 sm:grid-cols-[1fr_9rem_auto] sm:items-start" noValidate>
          <TextField
            label="Service name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            error={addError.name}
            placeholder="ECG"
          />
          <TextField
            label="Price"
            prefix="₹"
            inputMode="decimal"
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value.replace(/[^\d.]/g, ''))}
            error={addError.price}
            placeholder="250"
          />
          <Button type="submit" busy={adding} className="sm:mt-6">
            Add service
          </Button>
        </form>
      </Card>
    </div>
  )
}

function ServiceRow({ service, onChange }: { service: Service; onChange: (c: Partial<Service>) => void }) {
  const [price, setPrice] = useState(String(service.price))
  const [error, setError] = useState('')

  function commitPrice() {
    const value = parsePrice(price)
    if (value === null) {
      setError('Enter a valid amount')
      return
    }
    setError('')
    if (value !== service.price) onChange({ price: value })
  }

  return (
    <li className={`flex flex-wrap items-center gap-3 py-3 ${service.active ? '' : 'opacity-60'}`}>
      <div className="min-w-0 flex-1">
        <p className="font-medium">{service.name}</p>
        <p className="text-xs text-stone-600">{service.active ? formatINR(service.price) : 'Hidden from billing'}</p>
      </div>
      <div className="w-28">
        <label className="sr-only" htmlFor={`price-${service.id}`}>
          Price for {service.name}
        </label>
        <div className="flex">
          <span className="inline-flex items-center rounded-l-lg border border-r-0 border-stone-300 bg-stone-50 px-2 text-sm text-stone-600">
            ₹
          </span>
          <input
            id={`price-${service.id}`}
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value.replace(/[^\d.]/g, ''))}
            onBlur={commitPrice}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            aria-invalid={error ? true : undefined}
            className={`min-h-11 w-full rounded-r-lg border px-2 text-right tabular-nums outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100 ${error ? 'border-red-400' : 'border-stone-300'}`}
          />
        </div>
        {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
      </div>
      <Button variant={service.active ? 'secondary' : 'ghost'} onClick={() => onChange({ active: !service.active })}>
        {service.active ? 'Hide' : 'Show'}
      </Button>
    </li>
  )
}
