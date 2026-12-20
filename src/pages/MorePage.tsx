import { ComingSoon, PageHeader } from '../components/PageHeader'
import { isFirebaseConfigured } from '../lib/firebase'

export function MorePage() {
  return (
    <>
      <PageHeader title="More" subtitle="Expenses, dues, clinic settings and staff" />
      <div className="mb-4 rounded-xl bg-white p-4 text-sm shadow-sm ring-1 ring-slate-200">
        <p className="font-medium">Cloud sync</p>
        <p className="mt-1 text-slate-500">
          {isFirebaseConfigured ? 'Connected to Firebase.' : 'Not configured yet. Add Firebase keys to .env.local (see .env.example).'}
        </p>
      </div>
      <ComingSoon step={2}>Clinic profile, specialty, staff accounts and roles. Expenses and dues follow in steps 6–7.</ComingSoon>
    </>
  )
}
