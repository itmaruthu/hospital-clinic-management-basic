import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useClinic } from '../features/auth/AuthContext'
import { usePlanAccess } from '../features/plan/usePlanAccess'
import { planLabel } from '../domain/plan'
import { APP_NAME, APP_VERSION } from '../config/app'
import { formatPhone } from '../lib/format'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

const ownerLinks = [
  { to: '/settings/clinic', label: 'Clinic details', hint: 'Name, doctor, address, UPI ID, session time' },
  { to: '/settings/services', label: 'Services & fees', hint: 'Consultation, procedures and default prices' },
  { to: '/settings/staff', label: 'Staff', hint: 'Invite staff, turn access on or off' },
  { to: '/activity', label: 'Activity log', hint: 'Who cancelled or changed what, and why' },
  { to: '/settings/backup', label: 'Backup', hint: 'Download all clinic data as a file' },
]

export function MorePage() {
  const { clinic, member, isOwner, signOut } = useClinic()
  const access = usePlanAccess()

  return (
    <div className="max-w-2xl">
      <PageHeader title="More" subtitle={clinic.name} />

      {isOwner && (
        <Card className="mb-4">
          <p className="font-medium" data-plan>{planLabel(access)}</p>
          <p className="mt-0.5 text-xs text-slate-500">Clinic ID: {clinic.id}</p>
        </Card>
      )}

      {isOwner && (
        <Card title="Settings" className="mb-4">
          <ul className="-mx-2">
            {ownerLinks.map((l) => (
              <li key={l.to}>
                <Link to={l.to} className="flex items-center justify-between rounded-lg px-2 py-3 hover:bg-slate-50">
                  <span>
                    <span className="block font-medium">{l.label}</span>
                    <span className="block text-xs text-slate-500">{l.hint}</span>
                  </span>
                  <span aria-hidden className="text-slate-400">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Money" className="mb-4">
        <ul className="-mx-2">
          <li>
            <Link to="/dues" className="flex items-center justify-between rounded-lg px-2 py-3 hover:bg-slate-50">
              <span>
                <span className="block font-medium">Dues</span>
                <span className="block text-xs text-slate-500">Patients who still owe money, OP and pharmacy</span>
              </span>
              <span aria-hidden className="text-slate-400">›</span>
            </Link>
          </li>
          <li>
            <Link to="/expenses" className="flex items-center justify-between rounded-lg px-2 py-3 hover:bg-slate-50">
              <span>
                <span className="block font-medium">Expenses</span>
                <span className="block text-xs text-slate-500">Rent, salary, medicine purchase, supplies</span>
              </span>
              <span aria-hidden className="text-slate-400">›</span>
            </Link>
          </li>
        </ul>
      </Card>

      <Card className="mb-4">
        <Link to="/help" className="-mx-2 flex items-center justify-between rounded-lg px-2 py-1 hover:bg-slate-50">
          <span>
            <span className="block font-medium">Help & feedback</span>
            <span className="block text-xs text-slate-500">How-to guide, and tell us what to improve</span>
          </span>
          <span aria-hidden className="text-slate-400">›</span>
        </Link>
      </Card>

      <Card title="Your account">
        <p className="text-sm">
          {member.name} · {member.role === 'owner' ? 'Owner' : 'Staff'}
        </p>
        <p className="mb-4 text-sm text-slate-500">{formatPhone(member.phone)}</p>
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Card>
      <p className="mt-4 text-center text-xs text-slate-400">
        {APP_NAME} {APP_VERSION}
      </p>
    </div>
  )
}
