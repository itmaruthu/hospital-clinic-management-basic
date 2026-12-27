import { Link } from 'react-router-dom'
import { SESSION_LABEL } from '../../lib/session'
import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { formatPaise, MODE_LABEL, modeBreakdown, PAYMENT_MODES } from '../../domain/billing'
import {
  dayRowsCsv,
  datesBetween,
  entryRowsCsv,
  longDate,
  MAX_DAYS,
  periodLabel,
  PRESET_LABEL,
  presetRange,
  shareText,
  toCsv,
  type Preset,
} from '../../domain/reports'
import { downloadText } from '../../lib/download'
import { sessionKeyFor } from '../../lib/session'
import { useNow } from '../../lib/useNow'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { Stat, Stats } from '../../ui/Stats'
import { useClinic } from '../auth/AuthContext'
import { DoctorsCard } from './DoctorsCard'
import { ProfitCard } from './ProfitCard'
import { useReport } from './useReport'
import { useFeatures } from '../plan/useFeatures'
import { ProUpsell } from '../plan/ProUpsell'

const PRESETS: Preset[] = ['today', 'yesterday', 'week', 'month', 'lastMonth']

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 py-1.5 ${strong ? 'font-semibold' : ''}`}>
      <dt className={strong ? '' : 'text-stone-600'}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  )
}

function shortDate(date: string) {
  return longDate(date).replace(/ \d{4}$/, '')
}

export function ReportsPage() {
  const { clinic, isOwner } = useClinic()
  const today = sessionKeyFor(useNow(), clinic.sessionSplitHour).date
  const online = useOnlineStatus()
  const { pro } = useFeatures()
  const [chosen, setPreset] = useState<Preset | 'custom'>('today')
  // Without Pro, only today's day close.
  const preset = pro ? chosen : 'today'
  const [custom, setCustom] = useState(() => presetRange('month', today))
  const [copied, setCopied] = useState(false)

  const { from, to } = preset === 'custom' ? custom : presetRange(preset, today)
  const rangeError =
    !from || !to
      ? 'Choose both dates'
      : from > to
        ? 'The start date is after the end date'
        : to > today
          ? 'The end date cannot be in the future'
          : datesBetween(from, to).length > MAX_DAYS
            ? `Choose up to ${MAX_DAYS} days at a time`
            : ''
  const data = useReport(from, to, isOwner && !rangeError)

  if (!isOwner) {
    return (
      <div className="max-w-2xl">
        <PageHeader title="Reports" />
        <Notice tone="info">
          Reports include salaries and other private figures, so only the clinic owner can see them. Today's collection is on the Today and
          Pharmacy screens.
        </Notice>
      </div>
    )
  }

  const single = from === to
  const title = single ? (from === today ? 'Day close' : 'Day report') : 'Summary'
  const text = data ? shareText(clinic.name, data.report, true) : ''
  const fileBase = `${clinic.name.replace(/[^\w]+/g, '-').replace(/^-|-$/g, '')}_${from}${single ? '' : `_to_${to}`}`

  async function copy() {
    await navigator.clipboard?.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <div className="max-w-3xl">
      <PageHeader title="Reports" subtitle={pro ? 'Day close, money in and out, for any period' : "Today's day close"} />

      {!pro && (
        <div className="mb-4 print:hidden">
          <ProUpsell title="Reports for any day, week or month">
            Past days, this week, this month or any dates you choose, with Excel downloads for your accountant.
          </ProUpsell>
        </div>
      )}

      <div className="mb-4 print:hidden" hidden={!pro}>
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Period">
          {[...PRESETS, 'custom' as const].map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={preset === p}
              onClick={() => setPreset(p)}
              className={`min-h-11 rounded-full px-4 text-sm font-medium ring-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 ${
                preset === p ? 'bg-brand-700 text-white ring-brand-700' : 'bg-white text-stone-700 ring-stone-300 hover:bg-stone-50'
              }`}
            >
              {p === 'custom' ? 'Choose dates' : PRESET_LABEL[p]}
            </button>
          ))}
        </div>
        {preset === 'custom' && (
          <div className="mt-3 grid max-w-md grid-cols-2 gap-3">
            <TextField
              label="From"
              type="date"
              max={today}
              value={custom.from}
              onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))}
            />
            <TextField
              label="To"
              type="date"
              max={today}
              value={custom.to}
              onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))}
            />
          </div>
        )}
      </div>

      {rangeError ? (
        <Notice tone="error">{rangeError}</Notice>
      ) : (
        <>
          <div className="mb-4">
            <h2 className="text-lg font-semibold">
              {title}: {periodLabel(from, to)}
            </h2>
            <p className="text-sm text-stone-600">
              {clinic.name}
              {!online && ' · Offline: showing what this device has; numbers may be incomplete until it reconnects.'}
            </p>
          </div>

          {!data ? (
            <p className="py-6 text-center text-sm text-stone-600" role="status">
              Working out the report…
            </p>
          ) : (
            <>
              <Stats count={4} className="mb-4">
                <Stat label="Total collected" value={formatPaise(data.report.totals.collected.total)}>
                  {modeBreakdown(data.report.totals.collected)}
                </Stat>
                <Stat label="Expenses" value={formatPaise(data.report.totals.expenses.total)}>
                  {modeBreakdown(data.report.totals.expenses)}
                </Stat>
                <Stat label="Net" value={formatPaise(data.report.totals.net)} tone={data.report.totals.net < 0 ? 'bad' : 'good'} />
                <Stat label="Cash in hand" value={formatPaise(data.report.totals.cashInHand)}>
                  Cash in − cash spent
                </Stat>
              </Stats>

              <div className="mb-4 grid gap-4 md:grid-cols-2">
                <Card title="OP (consultation)">
                  <dl className="text-sm">
                    <Row label="Patients (tokens)" value={String(data.report.totals.patients)} />
                    {single && (
                      <Row
                        label="Morning · Evening"
                        value={`${data.report.totals.patientsBySession.morning} · ${data.report.totals.patientsBySession.evening}`}
                      />
                    )}
                    <Row label="Billed" value={formatPaise(data.report.totals.opBilled)} />
                    {PAYMENT_MODES.filter((m) => data.report.totals.op[m] > 0).map((m) => (
                      <Row key={m} label={`Collected · ${MODE_LABEL[m]}`} value={formatPaise(data.report.totals.op[m])} />
                    ))}
                    <Row label="OP collected" value={formatPaise(data.report.totals.op.total)} strong />
                  </dl>
                </Card>
                <Card title="Pharmacy">
                  <dl className="text-sm">
                    <Row label="Sales value" value={formatPaise(data.report.totals.pharmacyBilled)} />
                    {PAYMENT_MODES.filter((m) => data.report.totals.pharmacy[m] > 0).map((m) => (
                      <Row key={m} label={`Collected · ${MODE_LABEL[m]}`} value={formatPaise(data.report.totals.pharmacy[m])} />
                    ))}
                    <Row label="Pharmacy collected" value={formatPaise(data.report.totals.pharmacy.total)} strong />
                  </dl>
                </Card>
                {(data.report.totals.labBilled > 0 || data.report.totals.lab.total > 0) && (
                  <Card title="Lab">
                    <dl className="text-sm">
                      <Row label="Tests billed" value={formatPaise(data.report.totals.labBilled)} />
                      {PAYMENT_MODES.filter((m) => data.report.totals.lab[m] > 0).map((m) => (
                        <Row key={m} label={`Collected · ${MODE_LABEL[m]}`} value={formatPaise(data.report.totals.lab[m])} />
                      ))}
                      <Row label="Lab collected" value={formatPaise(data.report.totals.lab.total)} strong />
                    </dl>
                  </Card>
                )}
              </div>

              {pro && <DoctorsCard visits={data.visits} bills={data.bills} payments={data.payments} from={from} to={to} />}

              {pro && !single && (
                <ProfitCard
                  clinicName={clinic.name}
                  report={data.report}
                  bills={data.bills}
                  payments={data.payments}
                  expenses={data.expenses}
                  fileBase={fileBase}
                />
              )}

              <Card className="mb-4">
                <dl className="text-sm">
                  <Row label="Old dues collected (included above)" value={formatPaise(data.report.totals.duesCollected)} />
                  <Row
                    label={`Still due on bills made ${single ? 'this day' : 'in this period'}`}
                    value={formatPaise(data.report.totals.stillDue)}
                  />
                  <Row label="Discounts given" value={formatPaise(data.report.totals.discounts)} />
                </dl>
              </Card>

              {data.report.notBilledLines.length > 0 && (
                <Card title={`Seen without a bill (${data.report.notBilledLines.length})`} className="mb-4 ring-1 ring-amber-300">
                  <p className="mb-2 text-sm text-stone-600">
                    The doctor saw these patients, but no bill was made and they were not marked “No charge”.
                  </p>
                  <ul className="divide-y divide-stone-100 text-sm">
                    {data.report.notBilledLines.map((v) => (
                      <li key={v.visitId} className="flex items-center justify-between gap-3 py-2">
                        <p className="min-w-0">
                          <span className="font-medium">{v.patientName}</span>
                          <span className="text-stone-600">
                            {' '}
                            · {v.patientCode} · Token {v.token}, {SESSION_LABEL[v.session].toLowerCase()}
                            {!single && ` · ${shortDate(v.date)}`}
                          </span>
                        </p>
                        <Link
                          to={`/bill/new?visit=${v.visitId}`}
                          className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-stone-300 bg-white px-3 font-semibold text-brand-700 hover:bg-stone-50"
                          aria-label={`Bill ${v.patientName}`}
                        >
                          Bill
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {data.report.noChargeLines.length > 0 && (
                <Card title={`No charge (${data.report.noChargeLines.length})`} className="mb-4">
                  <ul className="divide-y divide-stone-100 text-sm">
                    {data.report.noChargeLines.map((v) => (
                      <li key={v.visitId} className="py-2">
                        <p className="font-medium">
                          {v.patientName}
                          <span className="font-normal text-stone-600">
                            {' '}
                            · {v.patientCode}
                            {!single && ` · ${shortDate(v.date)}`}
                          </span>
                        </p>
                        <p className="text-stone-600">
                          {v.reason}
                          {v.byName && ` · by ${v.byName}`}
                        </p>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {data.report.discountLines.length > 0 && (
                <Card title={`Discounts (${data.report.discountLines.length})`} className="mb-4">
                  <ul className="divide-y divide-stone-100 text-sm">
                    {data.report.discountLines.map((d) => (
                      <li key={d.billNo} className="flex items-start justify-between gap-3 py-2">
                        <div className="min-w-0">
                          <p className="font-medium">
                            {d.billNo} · {d.patientName}
                            {!single && <span className="font-normal text-stone-600"> · {shortDate(d.date)}</span>}
                          </p>
                          <p className="text-stone-600">{d.reason || 'No reason recorded'}</p>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums">{formatPaise(d.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {!single && (
                <Card title="Day by day" className="mb-4">
                  <div className="-mx-4 overflow-x-auto px-4 md:-mx-5 md:px-5" tabIndex={0} role="region" aria-label="Day by day table">
                    <table className="w-full min-w-[34rem] text-sm tabular-nums">
                      <thead>
                        <tr className="border-b border-stone-200 text-left text-xs text-stone-600">
                          <th className="py-2 pr-2 font-medium">Date</th>
                          <th className="py-2 pr-2 text-right font-medium">Patients</th>
                          <th className="py-2 pr-2 text-right font-medium">OP</th>
                          <th className="py-2 pr-2 text-right font-medium">Pharmacy</th>
                          <th className="py-2 pr-2 text-right font-medium">Expenses</th>
                          <th className="py-2 text-right font-medium">Net</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-stone-100">
                        {data.report.days.map((d) => (
                          <tr
                            key={d.date}
                            className={d.patients === 0 && d.collected.total === 0 && d.expenses.total === 0 ? 'text-stone-600' : ''}
                          >
                            <td className="py-2 pr-2 whitespace-nowrap">{shortDate(d.date)}</td>
                            <td className="py-2 pr-2 text-right">{d.patients}</td>
                            <td className="py-2 pr-2 text-right">{formatPaise(d.op.total)}</td>
                            <td className="py-2 pr-2 text-right">{formatPaise(d.pharmacy.total)}</td>
                            <td className="py-2 pr-2 text-right">{formatPaise(d.expenses.total)}</td>
                            <td className={`py-2 text-right ${d.net < 0 ? 'text-red-700' : ''}`}>{formatPaise(d.net)}</td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-stone-300 font-semibold">
                          <td className="py-2 pr-2">Total</td>
                          <td className="py-2 pr-2 text-right">{data.report.totals.patients}</td>
                          <td className="py-2 pr-2 text-right">{formatPaise(data.report.totals.op.total)}</td>
                          <td className="py-2 pr-2 text-right">{formatPaise(data.report.totals.pharmacy.total)}</td>
                          <td className="py-2 pr-2 text-right">{formatPaise(data.report.totals.expenses.total)}</td>
                          <td className="py-2 text-right">{formatPaise(data.report.totals.net)}</td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </Card>
              )}

              <Card title="Share and export" className="print:hidden">
                <div className="grid gap-2 sm:grid-cols-2">
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(text)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#1f7a4d] px-4 text-sm font-semibold text-white hover:bg-[#186440]"
                  >
                    Share on WhatsApp
                  </a>
                  <Button variant="secondary" onClick={() => void copy()}>
                    {copied ? 'Copied' : 'Copy summary text'}
                  </Button>
                  {pro && (
                    <>
                      <Button variant="secondary" onClick={() => downloadText(`${fileBase}_summary.csv`, toCsv(dayRowsCsv(data.report)))}>
                        Download day-wise (Excel)
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => downloadText(`${fileBase}_entries.csv`, toCsv(entryRowsCsv(data.payments, data.expenses, from, to)))}
                      >
                        Download all entries (Excel)
                      </Button>
                    </>
                  )}
                  <Button variant="secondary" onClick={() => window.print()}>
                    Print / save as PDF
                  </Button>
                </div>
                <p className="mt-3 text-xs text-stone-600">
                  Files open in Excel or Google Sheets. “All entries” lists every payment and expense, including cancelled ones with their
                  reason.
                </p>
              </Card>
            </>
          )}
        </>
      )}
    </div>
  )
}
