import { useState } from 'react'
import { Link } from 'react-router-dom'
import { STOCK_TIER, TIER_INFO, rupees } from '../../domain/tiers'
import { useFeatures } from '../plan/useFeatures'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { useStockActions } from './useStock'

/** Offer to turn on stock tracking (owner only; staff see a note). */
export function StockTrackingCard() {
  const { isOwner } = useClinic()
  const { setTracking } = useStockActions()
  const { stock: inPlan, tier } = useFeatures()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Card title="Track medicine stock (optional)" className="mb-4">
      <p className="text-sm text-stone-700">
        Enter your medicines and how many you have. Each sale takes them off, and you see what is running low.
      </p>
      {!inPlan ? (
        <div className="mt-3">
          <p className="text-sm text-stone-700">
            Medicine stock is in the <span className="font-semibold">Plus</span> and <span className="font-semibold">Pro</span> plans (from{' '}
            {rupees(TIER_INFO[STOCK_TIER].monthly)}/month). You are on {tier === 'trial' ? 'the trial' : TIER_INFO[tier].name}.
          </p>
          {isOwner ? (
            <Link
              to="/plans"
              className="mt-3 inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Compare plans
            </Link>
          ) : (
            <p className="mt-2 text-sm text-stone-600">The clinic owner can change the plan.</p>
          )}
        </div>
      ) : isOwner ? (
        <div className="mt-3">
          {error && (
            <div className="mb-2">
              <Notice tone="error">{error}</Notice>
            </div>
          )}
          <Button
            variant="secondary"
            busy={busy}
            onClick={() => {
              setBusy(true)
              setError('')
              setTracking(true)
                .catch((e: unknown) => setError(friendlyError(e)))
                .finally(() => setBusy(false))
            }}
          >
            Turn on stock tracking
          </Button>
          <p className="mt-2 text-xs text-stone-600">
            {tier === 'trial'
              ? `Free during your trial. After it, stock is in the Plus and Pro plans.`
              : 'You can turn it off any time. Sales without it work as they do now.'}
          </p>
        </div>
      ) : (
        <p className="mt-2 text-sm text-stone-600">The clinic owner can turn this on.</p>
      )}
    </Card>
  )
}
