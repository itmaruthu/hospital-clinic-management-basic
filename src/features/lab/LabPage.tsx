import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { formatPaise } from '../../domain/billing'
import { offeredTests, STATUS_LABEL, type LabOrder, type LabStatus } from '../../domain/lab'
import { localDateKey } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { ProUpsell } from '../plan/ProUpsell'
import { useFeatures } from '../plan/useFeatures'
import { useDayLabOrders, useLabActions, useLabTests, useOpenLabOrders } from './useLab'

export function LabPage() {
  const { pro } = useFeatures()
  if (!pro) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Lab" />
        <ProUpsell title="Lab">
          Order tests from the doctor’s screen or the desk, bill them, enter results with high and low marked, and give the report on paper
          or WhatsApp.
        </ProUpsell>
      </div>
    )
  }
  return <LabHome />
}

const STEPS: { status: LabStatus; title: string; empty: string }[] = [
  { status: 'ordered', title: 'To collect', empty: 'No samples waiting.' },
  { status: 'collected', title: 'Results to enter', empty: 'No results waiting.' },
  { status: 'ready', title: 'To verify', empty: 'Nothing waiting for a doctor to check.' },
  { status: 'verified', title: 'Report ready to give', empty: 'No reports waiting.' },
]

function LabHome() {
  const { clinic, isOwner } = useClinic()
  const today = localDateKey(useNow())
  const location = useLocation()
  const saved = (location.state as { saved?: string } | null)?.saved
  const tests = useLabTests()
  const open = useOpenLabOrders()
  const todays = useDayLabOrders(today)
  const actions = useLabActions()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (tests === undefined || open === undefined) return <LoadingScreen />
  const offered = offeredTests(tests)

  if (!clinic.labOn) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Lab" />
        {isOwner ? (
          <Card title="Set up the lab">
            <ol className="list-decimal space-y-3 pl-5 text-sm text-stone-700">
              <li>
                Choose the tests you do and set your prices.{' '}
                <Link to="/lab/tests" className="font-semibold text-brand-700 underline">
                  Tests and prices
                </Link>{' '}
                {offered.length > 0 && <span className="text-stone-600">({offered.length} set)</span>}
              </li>
              <li>Turn on the lab. Lab then shows in the menu; on phones, Reports moves into More.</li>
            </ol>
            {error && (
              <div className="mt-3">
                <Notice tone="error">{error}</Notice>
              </div>
            )}
            <div className="mt-4">
              <Button
                busy={busy}
                disabled={offered.length === 0}
                onClick={async () => {
                  setBusy(true)
                  setError('')
                  try {
                    await actions.setOn(true)
                  } catch (e) {
                    setError(friendlyError(e))
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                Turn on the lab
              </Button>
              {offered.length === 0 && <p className="mt-2 text-sm text-stone-600">Set a price for at least one test first.</p>}
            </div>
          </Card>
        ) : (
          <Notice tone="info">The clinic owner has not turned on the lab yet.</Notice>
        )}
      </div>
    )
  }

  const doneToday = (todays ?? []).filter((o) => o.status === 'given' || o.status === 'cancelled')

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Lab"
        subtitle={`${open.length} in the lab`}
        action={
          <Link
            to="/lab/new"
            className="inline-flex min-h-11 items-center rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"
          >
            New lab order
          </Link>
        }
      />
      {saved && (
        <div className="mb-4">
          <Notice tone="success">{saved}</Notice>
        </div>
      )}
      {offered.length === 0 && (
        <div className="mb-4">
          <Notice tone="warning">
            No tests have a price yet. {isOwner ? 'Set them in Tests and prices.' : 'Ask the owner to set them.'}
          </Notice>
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 [&>*]:min-w-0">
        {STEPS.map((step) => {
          const list = open.filter((o) => o.status === step.status)
          return (
            <Card key={step.status} title={`${step.title} (${list.length})`}>
              {list.length === 0 ? <p className="text-sm text-stone-600">{step.empty}</p> : <OrderList orders={list} today={today} />}
            </Card>
          )
        })}
      </div>
      {doneToday.length > 0 && (
        <div className="mt-4">
          <Card title="Done today">
            <OrderList orders={doneToday} today={today} />
          </Card>
        </div>
      )}
      {isOwner && (
        <p className="mt-4 text-sm">
          <Link to="/lab/tests" className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline">
            Tests and prices
          </Link>
        </p>
      )}
    </div>
  )
}

function OrderList({ orders, today }: { orders: LabOrder[]; today: string }) {
  return (
    <ul className="-my-2 divide-y divide-stone-100">
      {orders.map((o) => (
        <li key={o.id} data-kbd-item tabIndex={-1}>
          <Link
            to={`/lab/${o.id}`}
            className="flex items-center gap-3 py-2 hover:bg-stone-50"
            aria-label={`${o.orderNo}, ${o.patientName}, ${STATUS_LABEL[o.status]}`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">
                {o.patientName} <span className="text-sm font-normal text-stone-600">{o.orderNo}</span>
              </p>
              <p className="truncate text-sm text-stone-600">
                {o.confidential ? 'Confidential test' : o.tests.map((t) => t.name).join(', ')}
                {o.outsideLab && ` · sent to ${o.outsideLab}`}
              </p>
            </div>
            <span className="shrink-0 text-right text-sm text-stone-600">
              {o.date !== today ? o.date.slice(8) + '/' + o.date.slice(5, 7) : formatPaise(o.total)}
              {o.status === 'cancelled' && <span className="block text-red-700">Cancelled</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  )
}
