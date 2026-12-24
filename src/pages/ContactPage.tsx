import { ContactDetails, Copyright } from '../components/CompanyInfo'
import { PageHeader } from '../components/PageHeader'
import { COMPANY } from '../config/app'
import { Card } from '../ui/Card'

/** /contact (signed in only): how to reach the ClinicDesk team. */
export function ContactPage() {
  return (
    <div className="max-w-xl">
      <PageHeader
        title="Contact us"
        subtitle="Stuck, want someone to show your staff, or need help moving old records in? Call or write to us."
      />
      <Card className="mb-6">
        <ContactDetails />
        <p className="mt-2 text-sm text-stone-600">
          {COMPANY.name}, {COMPANY.place}
        </p>
      </Card>
      <Copyright />
    </div>
  )
}
