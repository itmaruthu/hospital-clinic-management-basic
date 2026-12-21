import { useEffect, useMemo, useState } from 'react'
import { searchPatients } from '../../data/patientRepo'
import { parseSearch } from '../../domain/patients'
import type { Patient } from '../../domain/types'
import { db } from '../../lib/firebase'
import { useDebounced } from '../../lib/useDebounced'
import { useClinic } from '../auth/AuthContext'

/**
 * Patient search as the user types. Returns results only for exactly what is
 * typed now: while typing (before the debounce settles) older results never
 * show, or a quick tap could pick the wrong patient.
 *
 * `list` is null while searching or when nothing is typed.
 */
export function usePatientSearch(text: string) {
  const clinicId = useClinic().clinic.id
  const debounced = useDebounced(text.trim(), 250)
  const parsed = useMemo(() => parseSearch(debounced), [debounced])
  const [results, setResults] = useState<{ q: string; patients: Patient[] } | null>(null)

  useEffect(() => {
    if (!db || parsed.kind === 'none') return
    let stale = false
    searchPatients(db, clinicId, parsed)
      .then((patients) => !stale && setResults({ q: debounced, patients }))
      .catch(() => !stale && setResults({ q: debounced, patients: [] }))
    return () => {
      stale = true
    }
  }, [clinicId, debounced, parsed])

  const settled = debounced === text.trim()
  const list = settled && parsed.kind !== 'none' && results?.q === debounced ? results.patients : null
  const searching = text.trim() !== '' && list === null && parseSearch(text.trim()).kind !== 'none'
  return { list, searching }
}
