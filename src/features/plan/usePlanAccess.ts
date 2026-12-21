import { planAccess, type PlanAccess } from '../../domain/plan'
import { useNow } from '../../lib/useNow'
import { useClinic } from '../auth/AuthContext'

/** This clinic's plan state, re-checked every minute. */
export function usePlanAccess(): PlanAccess {
  const { clinic } = useClinic()
  return planAccess(clinic.plan, useNow().getTime())
}
