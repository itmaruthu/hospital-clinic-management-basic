import { useState } from 'react'
import { APP_NAME, SUPPORT_PHONE, supportWhatsAppLink } from '../../config/app'
import { COMPARISON, rupees, TIER_INFO, TIERS, type Tier } from '../../domain/tiers'
import { useClinic } from '../auth/AuthContext'
import { useFeatures } from './useFeatures'

type Period = 'monthly' | 'yearly'

function Tick({ value }: { value: boolean | string }) {
  if (typeof value === 'string') return <span className="font-medium">{value}</span>
  return value ? (
    <span className="font-semibold text-brand-700" aria-label="Included">
      ✓
    </span>
  ) : (
    <span className="text-stone-400" aria-label="Not included">
      —
    </span>
  )
}

/** Basic, Plus and Pro side by side, with how to pay. Owners only. */
export function PlanComparison() {
  const { clinic } = useClinic()
  const { tier: current } = useFeatures()
  const [period, setPeriod] = useState<Period>('yearly')

  const price = (t: Tier) => (period === 'monthly' ? TIER_INFO[t].monthly : TIER_INFO[t].yearly)
  const message = (t: Tier) =>
    `Hello, I want the ${TIER_INFO[t].name} plan of ${APP_NAME} (${period}, ${rupees(price(t))}) for ${clinic.name}. Clinic ID: ${clinic.id}`

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-stone-600">
          {current === 'trial' ? 'Your trial has every feature. Choose what you need after it.' : `You are on ${TIER_INFO[current].name}.`}
        </p>
        <div className="flex rounded-lg ring-1 ring-stone-300" role="group" aria-label="Pay">
          {(['monthly', 'yearly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`min-h-11 px-3 text-sm font-medium first:rounded-l-lg last:rounded-r-lg ${period === p ? 'bg-brand-700 text-white' : 'bg-white text-stone-700 hover:bg-stone-50'}`}
            >
              {p === 'monthly' ? 'Monthly' : 'Yearly · 2 months free'}
            </button>
          ))}
        </div>
      </div>

      <ul className="grid gap-3 md:grid-cols-3">
        {TIERS.map((t) => {
          const info = TIER_INFO[t]
          const mine = current === t
          return (
            <li key={t} className={`flex flex-col rounded-lg border bg-white p-4 ${mine ? 'border-brand-600 ring-1 ring-brand-600' : 'border-stone-200'}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">{info.name}</h2>
                {mine && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800 ring-1 ring-brand-100">Your plan</span>}
              </div>
              <p className="mt-1 text-sm text-stone-600">{info.tagline}</p>
              <p className="mt-3">
                <span className="text-2xl font-semibold tabular-nums">{rupees(price(t))}</span>
                <span className="text-sm text-stone-600"> / {period === 'monthly' ? 'month' : 'year'}</span>
              </p>
              <p className="text-xs text-stone-600">
                {period === 'yearly' ? `Works out to ${rupees(Math.round(info.yearly / 12))} a month` : `${rupees(info.yearly)} if paid yearly`}
              </p>
              <ul className="mt-3 flex-1 space-y-1 text-sm">
                <li>{info.staff === null ? 'Any number of staff logins' : `${info.staff === 1 ? '1 staff login' : `Up to ${info.staff} staff logins`} besides you`}</li>
                <li>{info.stock ? 'Medicine stock and low-stock alerts' : 'Pharmacy sales by amount (no stock counts)'}</li>
                {t === 'pro' && (
                  <>
                    <li>Prescriptions, printed or on WhatsApp</li>
                    <li>Reports for any period and full backups</li>
                    <li>We help move your notebook records in</li>
                  </>
                )}
              </ul>
              {SUPPORT_PHONE && (
                <a
                  href={supportWhatsAppLink(message(t))}
                  target="_blank"
                  rel="noreferrer"
                  className={`mt-4 inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold ${
                    mine ? 'border border-stone-300 bg-white text-stone-800 hover:bg-stone-50' : 'bg-brand-700 text-white hover:bg-brand-800'
                  }`}
                >
                  {mine ? `Renew ${info.name}` : `Choose ${info.name}`}
                </a>
              )}
            </li>
          )
        })}
      </ul>

      <div className="mt-6 overflow-x-auto rounded-lg border border-stone-200 bg-white" tabIndex={0} role="region" aria-label="Plan comparison table">
        <table className="w-full text-sm">
          <caption className="sr-only">What each plan includes</caption>
          <thead>
            <tr className="border-b border-stone-200 text-left">
              <th scope="col" className="p-2 font-medium text-stone-600 md:p-3">
                Feature
              </th>
              {TIERS.map((t) => (
                <th key={t} scope="col" className="w-16 p-2 text-center font-semibold md:w-24 md:p-3">
                  {TIER_INFO[t].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {COMPARISON.map((row) => (
              <tr key={row.label} className="border-b border-stone-100 last:border-0">
                <th scope="row" className="p-2 text-left font-normal md:p-3">
                  {row.label}
                </th>
                {TIERS.map((t) => (
                  <td key={t} className="p-2 text-center text-xs md:p-3 md:text-sm">
                    <Tick value={row.values[t]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 rounded-lg border border-stone-200 bg-white p-4 text-sm">
        <h2 className="font-semibold">How to pay</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5 text-stone-700">
          <li>Tap Choose on a plan. It opens WhatsApp with your clinic ID filled in.</li>
          <li>Pay by UPI to the number we send. Nothing is charged automatically.</li>
          <li>We turn the plan on, usually within a few hours. Your records stay as they are.</li>
        </ol>
        <p className="mt-3 text-xs text-stone-600">You can move up or down at renewal. Moving down never deletes records: medicine stock is kept and comes back if you move up again.</p>
        {!SUPPORT_PHONE && <p className="mt-2 text-xs text-stone-600">Clinic ID: {clinic.id}</p>}
      </div>
    </div>
  )
}
