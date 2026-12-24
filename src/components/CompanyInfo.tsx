import { useState } from 'react'
import { APP_NAME, COMPANY, COPYRIGHT_YEAR } from '../config/app'
import { formatLocalPhone } from '../lib/format'

/** The company logo, hidden until public/brand/company-logo.png is added. */
function CompanyLogo({ className = 'h-8' }: { className?: string }) {
  const [missing, setMissing] = useState(false)
  if (missing) return null
  return <img src={COMPANY.logo} alt={COMPANY.name} className={`w-auto ${className}`} onError={() => setMissing(true)} />
}

/** "© 2026 M2P Nexus. All rights reserved." with the logo, for page footers. */
export function Copyright({ logo = true, className = '' }: { logo?: boolean; className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-2 text-center text-xs text-stone-600 ${className}`}>
      {logo && <CompanyLogo />}
      <p>
        {APP_NAME} is a product of {COMPANY.name}.
        <br />© {COPYRIGHT_YEAR} {COMPANY.name}. All rights reserved.
      </p>
    </div>
  )
}

/** Email and phone numbers, as tap-to-mail and tap-to-call links. */
export function ContactDetails({ className = '' }: { className?: string }) {
  const link = 'inline-flex min-h-11 items-center font-medium text-brand-700 hover:underline'
  return (
    <dl className={`grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr] ${className}`}>
      <dt className="text-stone-600 sm:self-center">Email</dt>
      <dd>
        <a href={`mailto:${COMPANY.email}`} className={link}>
          {COMPANY.email}
        </a>
      </dd>
      <dt className="text-stone-600 sm:self-center">Phone</dt>
      <dd className="flex flex-wrap gap-x-5">
        {COMPANY.phones.map((p) => (
          <a key={p} href={`tel:+91${p}`} className={`${link} tabular-nums`}>
            {formatLocalPhone(p)}
          </a>
        ))}
      </dd>
    </dl>
  )
}
