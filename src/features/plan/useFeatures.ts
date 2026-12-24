import { featuresOf, type Features } from '../../domain/tiers'
import { useNow } from '../../lib/useNow'
import { useClinic } from '../auth/AuthContext'

/** What this clinic's plan includes now (the trial has everything). */
export function useFeatures(): Features & { stockOn: boolean } {
  const { clinic } = useClinic()
  const f = featuresOf(clinic.plan, useNow().getTime())
  // Stock is used only while the owner has it on and the plan includes it.
  return { ...f, stockOn: f.stock && !!clinic.stockTracking }
}
