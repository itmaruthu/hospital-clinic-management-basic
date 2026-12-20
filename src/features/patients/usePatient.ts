import { useEffect, useState } from 'react'
import { watchPatient } from '../../data/patientRepo'
import type { Patient } from '../../domain/types'
import { db } from '../../lib/firebase'

/** Live patient record: undefined while loading, null if not found. */
export function usePatient(clinicId: string, id: string | undefined): Patient | null | undefined {
  const [state, setState] = useState<{ id: string; patient: Patient | null } | null>(null)
  useEffect(() => {
    if (!db || !id) return
    return watchPatient(db, clinicId, id, (patient) => setState({ id, patient }), () => setState({ id, patient: null }))
  }, [clinicId, id])
  if (!id) return null
  return state && state.id === id ? state.patient : undefined
}
