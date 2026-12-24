import { useState } from 'react'
import { patientSummary } from '../../domain/patients'
import type { Visit } from '../../domain/visits'
import { formatLocalPhone } from '../../lib/format'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { usePatientSearch } from '../patients/usePatientSearch'
import { recentFromVisits, WALK_IN_CUSTOMER, type Customer } from './customer'

/** Choose who is buying: one of today's OP patients, any patient by search, or a walk-in. */
export function CustomerPicker({
  todayVisits,
  onPick,
  title = 'Who is buying?',
  walkIn = true,
}: {
  todayVisits: Visit[]
  onPick: (c: Customer) => void
  title?: string
  /** Offer a walk-in customer without a patient record. */
  walkIn?: boolean
}) {
  const online = useOnlineStatus()
  const [text, setText] = useState('')
  const { list, searching } = usePatientSearch(text)
  const recent = recentFromVisits(todayVisits)

  return (
    <Card title={title}>
      {recent.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-sm text-stone-600">Today's OP patients</p>
          <div className="flex flex-wrap gap-2">
            {recent.map((c) => (
              <button
                key={c.patientId}
                type="button"
                onClick={() => onPick(c)}
                className="min-h-11 rounded-full bg-brand-50 px-3 text-sm font-medium text-brand-800 ring-1 ring-brand-100 hover:bg-brand-100"
              >
                <span className="text-brand-600 tabular-nums">{c.token}</span> · {c.patientName}
              </button>
            ))}
          </div>
        </div>
      )}

      <label htmlFor="customer-search" className="mb-1 block text-sm font-medium text-stone-700">
        Find patient
      </label>
      <input
        id="customer-search"
        type="search"
        autoComplete="off"
        enterKeyHint="search"
        placeholder="Name, mobile or P-no."
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="block min-h-12 w-full rounded-lg border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
      />
      {searching && (
        <p className="mt-2 text-sm text-stone-600" role="status">
          Searching…
        </p>
      )}
      {list && list.length === 0 && (
        <p className="mt-2 text-sm text-stone-600">
          No patient found.{!online && ' You are offline, so only patients already opened on this device can be found.'}
        </p>
      )}
      {list && list.length > 0 && (
        <ul className="mt-2 divide-y divide-stone-100 rounded-lg border border-stone-200">
          {list.map((p) => (
            <li key={p.id} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {p.name} <span className="ml-1 text-sm font-normal text-stone-600">{patientSummary(p)}</span>
                </p>
                <p className="truncate text-sm text-stone-600">
                  {p.code}
                  {p.phone && ` · ${formatLocalPhone(p.phone)}`}
                </p>
              </div>
              <Button variant="secondary" onClick={() => onPick({ patientId: p.id, patientName: p.name, patientCode: p.code })}>
                Choose
              </Button>
            </li>
          ))}
        </ul>
      )}

      {walkIn && (
        <div className="mt-4 border-t border-stone-100 pt-4">
          <Button variant="secondary" full onClick={() => onPick(WALK_IN_CUSTOMER)}>
            Walk-in customer (pays in full)
          </Button>
        </div>
      )}
    </Card>
  )
}
