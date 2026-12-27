import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { findPatientsByPhone } from '../../data/patientRepo'
import type { Patient } from '../../domain/types'
import { db } from '../../lib/firebase'
import { patientSummary } from '../../domain/patients'

interface Props {
  clinicId: string
  phone: string
  excludeId?: string
  /** Told who is registered on the number once it is complete (an empty list otherwise). */
  onFound?: (patients: Patient[]) => void
  /** A button next to each patient, e.g. "Give token". */
  action?: (p: Patient) => ReactNode
}

/**
 * While registering, shows who is already registered on the typed number,
 * so reception can use the existing record instead of creating a duplicate.
 */
export function FamilyOnNumber({ clinicId, phone, excludeId, onFound, action }: Props) {
  const [found, setFound] = useState<{ phone: string; patients: Patient[] } | null>(null)
  const complete = /^[6-9]\d{9}$/.test(phone)

  useEffect(() => {
    if (!db || !complete) return
    let stale = false
    findPatientsByPhone(db, clinicId, phone)
      .then((patients) => !stale && setFound({ phone, patients }))
      .catch(() => {})
    return () => {
      stale = true
    }
  }, [clinicId, phone, complete])

  const list = complete && found?.phone === phone ? found.patients.filter((p) => p.id !== excludeId) : []
  const key = list.map((p) => p.id).join(',')
  useEffect(() => {
    onFound?.(list)
    // Only when who is on the number changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (list.length === 0) return null

  return (
    <div className="mt-2 rounded-lg bg-amber-50 p-3 text-sm ring-1 ring-amber-200" role="status">
      <p className="font-medium text-amber-900">Already registered on this number:</p>
      <ul className="mt-1 space-y-1">
        {list.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3">
            <span>
              <Link to={`/patients/${p.id}`} className="font-medium text-brand-700 underline">
                {p.name}
              </Link>{' '}
              <span className="text-amber-900">
                ({p.code}
                {patientSummary(p) ? `, ${patientSummary(p)}` : ''})
              </span>
            </span>
            {action?.(p)}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-amber-900">
        {action ? 'Same person? Use the button above. ' : ''}If this is a different family member, continue below.
      </p>
    </div>
  )
}
