import { createRx, updateRx, watchFollowUps, watchPatientRx, watchRx, type RxInput } from '../../data/rxRepo'
import { watchVisit } from '../../data/visitRepo'
import type { Prescription } from '../../domain/rx'
import type { Visit } from '../../domain/visits'
import { db } from '../../lib/firebase'
import { useLive } from '../../lib/useLive'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { runWrite } from '../../lib/writes'
import { useClinic } from '../auth/AuthContext'
import { doctorName } from '../../domain/doctors'

export function useVisit(id: string | undefined) {
  const { clinic } = useClinic()
  return useLive<Visit | null>(db && id ? `${clinic.id}/visit/${id}` : null, (set) => watchVisit(db!, clinic.id, id!, set))
}

export function useRx(visitId: string | undefined, enabled = true) {
  const { clinic } = useClinic()
  return useLive<Prescription | null>(db && visitId && enabled ? `${clinic.id}/rx/${visitId}` : null, (set) => watchRx(db!, clinic.id, visitId!, set))
}

export function usePatientRx(patientId: string | undefined, enabled = true) {
  const { clinic } = useClinic()
  return useLive<Prescription[]>(db && patientId && enabled ? `${clinic.id}/patientRx/${patientId}` : null, (set) => watchPatientRx(db!, clinic.id, patientId!, 20, set))
}

export function useFollowUps(from: string, to: string, enabled: boolean) {
  const { clinic } = useClinic()
  return useLive<Prescription[]>(db && enabled ? `${clinic.id}/followUps/${from}/${to}` : null, (set) => watchFollowUps(db!, clinic.id, from, to, set))
}

export function useSaveRx() {
  const { clinic, user } = useClinic()
  const online = useOnlineStatus()
  return (visit: Visit, existing: boolean, input: RxInput) =>
    runWrite(existing ? updateRx(db!, clinic.id, visit.id, input) : createRx(db!, clinic.id, user.uid, doctorName(clinic.doctors ?? [], visit.doctorId, clinic.doctorName), visit, input), online)
}
