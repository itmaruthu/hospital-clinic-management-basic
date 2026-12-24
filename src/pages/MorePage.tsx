import { Copyright } from '../components/CompanyInfo'
import { Link } from 'react-router-dom'
import { PageHeader } from '../components/PageHeader'
import { useClinic } from '../features/auth/AuthContext'
import { usePlanAccess } from '../features/plan/usePlanAccess'
import { planLabel } from '../domain/plan'
import { TIER_INFO } from '../domain/tiers'
import { useFeatures } from '../features/plan/useFeatures'
import { APP_NAME, APP_VERSION } from '../config/app'
import { formatPhone } from '../lib/format'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'

interface NavLinkItem {
  to: string
  label: string
  hint: string
}

const settingsLinks: NavLinkItem[] = [
  { to: '/settings/clinic', label: 'Clinic details', hint: 'Name, doctor, address, UPI ID, session time' },
  { to: '/settings/services', label: 'Services & fees', hint: 'Consultation, procedures and default prices' },
  { to: '/settings/staff', label: 'App logins', hint: 'Invite staff to use the app, turn access on or off' },
  { to: '/settings/doctors', label: 'Doctors', hint: 'Qualification, registration no., more doctors' },
  { to: '/self-token', label: 'Patient self-token', hint: 'Waiting-room QR: patients take their own token' },
  { to: '/activity', label: 'Activity log', hint: 'Who cancelled or changed what, and why' },
  { to: '/settings/backup', label: 'Backup', hint: 'Download all clinic data as a file' },
]

const moneyLinks: NavLinkItem[] = [
  { to: '/dues', label: 'Dues', hint: 'Patients who still owe money, OP and pharmacy' },
  { to: '/expenses', label: 'Expenses', hint: 'Rent, salary, medicine purchase, supplies' },
]

const staffLinks: NavLinkItem[] = [
  { to: '/staff', label: 'Staff & attendance', hint: 'Staff register, daily attendance, I’m here' },
]

const helpLinks: NavLinkItem[] = [
  { to: '/help', label: 'Help & feedback', hint: 'How-to guide, and tell us what to improve' },
  { to: '/contact', label: 'Contact us', hint: 'Call or email the ClinicDesk team' },
]

function LinkList({ items }: { items: NavLinkItem[] }) {
  return (
    <ul className="-mx-2 divide-y divide-stone-100">
      {items.map((l) => (
        <li key={l.to}>
          <Link to={l.to} className="flex min-h-14 items-center justify-between gap-3 rounded-md px-2 py-2.5 hover:bg-stone-50">
            <span>
              <span className="block font-medium">{l.label}</span>
              <span className="block text-sm text-stone-600">{l.hint}</span>
            </span>
            <span aria-hidden className="text-stone-400">
              ›
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export function MorePage() {
  const { clinic, member, isOwner, signOut } = useClinic()
  const access = usePlanAccess()
  const { tier } = useFeatures()

  return (
    <div className="max-w-2xl space-y-4">
      <PageHeader title="More" subtitle={clinic.name} />

      {isOwner && (
        <Card>
          <div className="flex items-center justify-between gap-3">
            <p className="font-medium" data-plan>
              {planLabel(access, tier === 'trial' ? undefined : TIER_INFO[tier].name)}
            </p>
            <Link to="/plans" className="inline-flex min-h-11 shrink-0 items-center text-sm font-semibold text-brand-700 underline">
              {tier === 'trial' ? 'See plans' : 'Change plan'}
            </Link>
          </div>
          <p className="mt-0.5 text-xs break-all text-stone-600">Clinic ID: {clinic.id}</p>
        </Card>
      )}

      {isOwner && (
        <Card title="Settings">
          <LinkList items={settingsLinks} />
        </Card>
      )}

      <Card title="Money">
        <LinkList items={moneyLinks} />
      </Card>

      <Card title="Staff">
        <LinkList items={staffLinks} />
      </Card>

      <Card>
        <LinkList items={helpLinks} />
      </Card>

      <Card title="Your account">
        <p className="text-sm">
          {member.name} · {member.role === 'owner' ? 'Owner' : 'Staff'}
        </p>
        <p className="mb-4 text-sm text-stone-600">{formatPhone(member.phone)}</p>
        <Button variant="secondary" onClick={() => void signOut()}>
          Sign out
        </Button>
      </Card>
      <Copyright />
      <p className="text-center text-xs text-stone-600">
        {APP_NAME} {APP_VERSION}
      </p>
    </div>
  )
}
