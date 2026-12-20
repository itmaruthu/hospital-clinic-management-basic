import { ComingSoon, PageHeader } from '../components/PageHeader'

export function PatientsPage() {
  return (
    <>
      <PageHeader title="Patients" subtitle="Search by phone number or name" />
      <ComingSoon step={3}>Register patients (name, phone, address), search, and view visit history.</ComingSoon>
    </>
  )
}
