import { Link } from 'react-router-dom'
import { rupees, TIER_INFO } from '../../domain/tiers'
import { useClinic } from '../auth/AuthContext'

/** "This is in Pro" (or Plus) card, with a link to the plans for owners. */
export function ProUpsell({ title, children, tier = 'pro' }: { title: string; children?: React.ReactNode; tier?: 'plus' | 'pro' }) {
  const { isOwner } = useClinic()
  const name = TIER_INFO[tier].name
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4" data-upsell>
      <p className="font-semibold">
        {title} <span className="ml-1 rounded-full bg-brand-50 px-2 py-0.5 align-middle text-xs font-semibold text-brand-800 ring-1 ring-brand-100">{name}</span>
      </p>
      {children && <div className="mt-1 text-sm text-stone-700">{children}</div>}
      {isOwner ? (
        <Link
          to="/plans"
          className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
        >
          See {name} ({rupees(TIER_INFO[tier].monthly)}/month)
        </Link>
      ) : (
        <p className="mt-2 text-sm text-stone-600">The clinic owner can move to {name}.</p>
      )}
    </div>
  )
}
