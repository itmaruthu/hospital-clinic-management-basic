import { ComingSoon, PageHeader } from '../components/PageHeader'

export function ReportsPage() {
  return (
    <>
      <PageHeader title="Reports" subtitle="Session close, day close and monthly totals" />
      <ComingSoon step={8}>OP vs Pharmacy, Cash vs UPI, expenses, net, with Excel/PDF export and WhatsApp share.</ComingSoon>
    </>
  )
}
