import { PageHeader } from '../../components/PageHeader'
import { PlanComparison } from './PlanComparison'

/** /plans: compare Basic, Plus and Pro. */
export function PlansPage() {
  return (
    <div className="max-w-4xl">
      <PageHeader title="Plans" subtitle="Every plan keeps your records safe and works offline." />
      <PlanComparison />
    </div>
  )
}
