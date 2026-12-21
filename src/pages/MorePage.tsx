import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useClinic } from '../features/auth/AuthContext'
import { formatPhone } from '../lib/format'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

function daysLeft(ms: number) {
  return Math.max(0, Math.ceil((ms - Date.now()) / 86_400_000))
}

const ownerLinks = [
  { to: '/settings/clinic', label: 'Clinic details', hint: 'Name, doctor, address, UPI ID, session time' },
  { to: '/settings/services', label: 'Services & fees', hint: 'Consultation, procedures and default prices' },
  { to: '/settings/staff', label: 'Staff', hint: 'Invite staff, turn access on or off' },
]

export function MorePage() {
  const { clinic, member, isOwner, signOut } = useClinic()
  const { plan } = clinic

  return (
    <div className="max-w-2xl">
      <PageHeader title="More" subtitle={clinic.name} />

      {plan.status === 'trial' && (
        <Card className="mb-4">
          <p className="font-medium">Free trial</p>
          <p className="mt-0.5 text-sm text-slate-600">{daysLeft(plan.trialEndsAt.toMillis())} days left</p>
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

      <Card title="Your account">
        <p className="text-sm">
          {member.name} · {member.role === 'owner' ? 'Owner' : 'Staff'}
        </p>
        <p className="mb-4 text-sm text-slate-500">{formatPhone(member.phone)}</p>
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Card>
    </div>
  )
}
