import { useCallback, useEffect, useState } from 'react'
import { giveToken, watchDayVisits, watchPatientVisits } from '../../data/visitRepo'
import type { TokenPatient } from '../../data/patientRepo'
import type { Visit } from '../../domain/visits'
import type { Vitals } from '../../domain/vitals'
import { db } from '../../lib/firebase'
import type { SessionKey } from '../../lib/session'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { runWrite } from '../../lib/writes'
import { useClinic } from '../auth/AuthContext'

/** Live visits for one date (both sessions); undefined while loading. */
export function useDayVisits(date: string): Visit[] | undefined {
  const { clinic } = useClinic()
  const [state, setState] = useState<{ key: string; visits: Visit[] } | null>(null)
  const key = `${clinic.id}/${date}`
  useEffect(() => {
    if (!db) return
    return watchDayVisits(db, clinic.id, date, (visits) => setState({ key: `${clinic.id}/${date}`, visits }))
  }, [clinic.id, date])
  return state?.key === key ? state.visits : undefined
}

export function usePatientVisits(patientId: string): Visit[] | undefined {
  const { clinic } = useClinic()
  const [state, setState] = useState<{ id: string; visits: Visit[] } | null>(null)
  useEffect(() => {
    if (!db) return
    return watchPatientVisits(db, clinic.id, patientId, (visits) => setState({ id: patientId, visits }))
  }, [clinic.id, patientId])
  return state?.id === patientId ? state.visits : undefined
}

export interface TokenResult {
  token: number
  patientName: string
  queued: boolean
}

/** Gives the next token in a session, online or offline. */
export function useGiveToken() {
  const { clinic, user } = useClinic()
  const online = useOnlineStatus()
  return useCallback(
    async (patient: TokenPatient, key: SessionKey, doctorId?: string, complaint = '', vitals?: Vitals): Promise<TokenResult> => {
      if (!db) throw new Error('Not connected')
      const given = await giveToken(db, clinic.id, user.uid, patient, key, online, complaint, doctorId, vitals)
      const result = await runWrite(given.committed, online)
      return { token: given.token, patientName: patient.name, queued: result === 'queued' }
    },
    [clinic.id, user.uid, online],
  )
}
