import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { APP_NAME, SUPPORT_PHONE, supportWhatsAppLink } from '../../config/app'
import { Button } from '../../ui/Button'
import { useClinic } from '../auth/AuthContext'
import { BackupPage } from '../settings/BackupPage'
import { PlanComparison } from './PlanComparison'
import { usePlanAccess } from './usePlanAccess'

const LOCKED_TEXT = {
  trialEnded: { title: 'Your free trial has ended', body: 'Choose a plan to keep using the app. Your records are kept and will be here when you continue.' },
  unpaid: { title: 'Payment due', body: 'Your plan has ended. Renew to continue. Your records are kept and will be here when you continue.' },
  suspended: { title: 'Account paused', body: 'This clinic’s account has been paused. Contact us to turn it back on. Your records are kept.' },
}

/** Locks the app (not the data) when the trial ends or a plan lapses. */
export function PlanGate({ children }: { children: ReactNode }) {
  const { clinic, isOwner, signOut } = useClinic()
  const access = usePlanAccess()
  if (access.state !== 'locked') return <>{children}</>

  const text = LOCKED_TEXT[access.reason]
  return (
    <div className="min-h-full bg-stone-50 px-4 py-8">
      <div className="mx-auto max-w-4xl">
        <div className="mb-6 rounded-lg bg-white p-5 border border-stone-200" role="alert">
          <p className="text-sm text-stone-600">{clinic.name}</p>
          <h1 className="mt-1 text-xl font-semibold">{text.title}</h1>
          <p className="mt-2 text-sm text-stone-600">{isOwner ? text.body : 'Please ask the clinic owner to renew the plan.'}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {isOwner && SUPPORT_PHONE && (
              <a
                href={supportWhatsAppLink(`Hello, I want to renew ${APP_NAME} for ${clinic.name} (clinic ID ${clinic.id}).`)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-medium text-white hover:bg-brand-800"
              >
                Renew on WhatsApp
              </a>
            )}
            <Button variant="secondary" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
          {isOwner && <p className="mt-3 text-xs text-stone-600">Clinic ID: {clinic.id}</p>}
        </div>
        {isOwner && access.reason !== 'suspended' && (
          <div className="mb-6">
            <PlanComparison />
          </div>
        )}
        {isOwner && <BackupPage always />}
      </div>
    </div>
  )
}

/** A strip above every screen in the last week of a trial or plan, and during the grace week. */
export function PlanBanner() {
  const { isOwner } = useClinic()
  const access = usePlanAccess()
  if (access.state !== 'ending' && access.state !== 'grace') return null

  const urgent = access.state === 'grace'
  const days = access.state === 'grace' ? access.lockDaysLeft : access.daysLeft
  const dayWord = `${days} ${days === 1 ? 'day' : 'days'}`
  const text =
    access.state === 'grace'
      ? `Plan ended. The app will lock in ${dayWord} — your records stay safe.`
      : access.kind === 'trial'
        ? `Free trial ends in ${dayWord}.`
        : `Plan renews in ${dayWord}.`

  return (
    <div
      role="status"
      data-plan-banner={access.state}
      className={`flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-sm print:hidden md:px-8 ${urgent ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}
    >
      <span>{text}</span>
      {isOwner && (
        <Link to="/plans" className="font-medium underline">
          {access.kind === 'trial' ? 'See plans' : 'Renew'}
        </Link>
      )}
    </div>
  )
}
