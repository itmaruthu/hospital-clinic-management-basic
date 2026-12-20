import { ComingSoon, PageHeader } from '../components/PageHeader'

export function PharmacyPage() {
  return (
    <>
      <PageHeader title="Pharmacy" subtitle="Medicine sales, tracked separately from OP" />
      <ComingSoon step={6}>Quick pharmacy sale entry with amount and payment mode, plus dues.</ComingSoon>
    </>
  )
}
