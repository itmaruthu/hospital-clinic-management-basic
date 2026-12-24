import { useState } from 'react'
import { formatPaise, type Bill, type Payment } from '../../domain/billing'
import type { Expense } from '../../domain/expenses'
import { billsRegisterCsv, buildProfit, change, medicineProfit, previousPeriod, profitCsv } from '../../domain/profit'
import { useMedicines } from '../stock/useStock'
import { periodLabel, toCsv, type Report } from '../../domain/reports'
import { downloadText } from '../../lib/download'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { usePeriodNet } from './useReport'

function Line({ label, value, strong, sub }: { label: string; value: string; strong?: boolean; sub?: string }) {
  return (
    <div className={`flex justify-between gap-3 py-1.5 ${strong ? 'border-t border-stone-200 font-semibold' : ''}`}>
      <dt className={strong ? '' : 'text-stone-600'}>{label}</dt>
      <dd className="text-right tabular-nums">
        {value}
        {sub && <span className="block text-xs font-normal text-stone-600">{sub}</span>}
      </dd>
    </div>
  )
}

/** Profit and loss for the period, with the period before and exports for the accountant (Pro). */
export function ProfitCard({
  clinicName,
  report,
  bills,
  payments,
  expenses,
  fileBase,
}: {
  clinicName: string
  report: Report
  bills: Bill[]
  payments: Payment[]
  expenses: Expense[]
  fileBase: string
}) {
  const p = buildProfit(report, bills, expenses)
  const prev = previousPeriod(report.from, report.to)
  const before = usePeriodNet(prev.from, prev.to, true)
  const [allEarners, setAllEarners] = useState(false)
  const [allMeds, setAllMeds] = useState(false)
  const medicines = useMedicines()
  const meds = medicines ? medicineProfit(bills, medicines, report.from, report.to) : null
  const pct = (v: number) => (p.income.total > 0 ? `${Math.round((v / p.income.total) * 100)}%` : '')
  const vsPrev = before ? change(p.profit, before.profit) : null

  return (
    <Card title="Profit" className="mb-4">
      <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg bg-stone-50 p-3 ring-1 ring-stone-200">
        <div>
          <p className="text-xs text-stone-600">Profit · {periodLabel(report.from, report.to)}</p>
          <p className={`text-2xl font-semibold tabular-nums ${p.profit < 0 ? 'text-red-700' : 'text-stone-900'}`}>
            {formatPaise(p.profit)}
          </p>
          {p.margin !== null && <p className="text-sm text-stone-600">{p.margin}% of money in</p>}
        </div>
        <div className="text-right text-sm">
          <p className="text-stone-600">Before ({periodLabel(prev.from, prev.to)})</p>
          <p className="font-medium tabular-nums">
            {before ? formatPaise(before.profit) : '…'}
            {vsPrev && vsPrev !== 'same' && (
              <span className={`ml-2 ${vsPrev.startsWith('+') ? 'text-emerald-800' : 'text-red-700'}`}>{vsPrev}</span>
            )}
          </p>
        </div>
      </div>

      <div className="mt-3 grid gap-x-8 md:grid-cols-2">
        <div className="text-sm">
          <p className="pt-2 pb-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">Money in</p>
          <dl>
            <Line label="OP (consultation)" value={formatPaise(p.income.op)} sub={pct(p.income.op)} />
            <Line label="Pharmacy" value={formatPaise(p.income.pharmacy)} sub={pct(p.income.pharmacy)} />
            <Line label="Total in" value={formatPaise(p.income.total)} strong />
          </dl>
        </div>
        <div className="text-sm">
          <p className="pt-2 pb-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">Money out</p>
          <dl>
            {p.expenses.length === 0 && <Line label="No expenses recorded" value="—" />}
            {p.expenses.map((e) => (
              <Line key={e.category} label={e.label} value={formatPaise(e.amount)} sub={pct(e.amount)} />
            ))}
            <Line label="Total out" value={formatPaise(p.expenseTotal)} strong />
          </dl>
        </div>
      </div>

      {p.earners.length > 0 && (
        <div className="mt-4">
          <p className="pb-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">What earned the most (billed)</p>
          <ol className="divide-y divide-stone-100 text-sm">
            {(allEarners ? p.earners : p.earners.slice(0, 5)).map((e) => (
              <li key={`${e.kind}${e.name}`} className="flex justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  {e.name}{' '}
                  <span className="text-stone-600">
                    · {e.kind === 'op' ? 'OP' : 'Pharmacy'} · {e.qty}
                  </span>
                </span>
                <span className="tabular-nums">{formatPaise(e.amount)}</span>
              </li>
            ))}
          </ol>
          {p.earners.length > 5 && (
            <Button variant="ghost" compact className="-ml-2" onClick={() => setAllEarners((v) => !v)}>
              {allEarners ? 'Show top 5' : `Show all ${p.earners.length}`}
            </Button>
          )}
        </div>
      )}

      {meds && meds.lines.length > 0 && (
        <div className="mt-4">
          <p className="pb-1 text-xs font-semibold tracking-wide text-stone-600 uppercase">Profit on medicines (at price paid)</p>
          <dl className="text-sm">
            <Line label="Sold for" value={formatPaise(meds.sales)} />
            <Line label="Bought for" value={formatPaise(meds.cost)} />
            <Line label="Medicine profit" value={formatPaise(meds.profit)} sub={meds.sales > 0 ? `${Math.round((meds.profit / meds.sales) * 100)}% of sales` : undefined} strong />
          </dl>
          <ol className="mt-1 divide-y divide-stone-100 text-sm">
            {(allMeds ? meds.lines : meds.lines.slice(0, 5)).map((l) => (
              <li key={l.medicineId} className="flex justify-between gap-3 py-1.5">
                <span className="min-w-0">
                  {l.name} <span className="text-stone-600">· {l.units} sold</span>
                </span>
                <span className={`tabular-nums ${l.profit < 0 ? 'text-red-700' : ''}`}>{formatPaise(l.profit)}</span>
              </li>
            ))}
          </ol>
          {meds.lines.length > 5 && (
            <Button variant="ghost" compact className="-ml-2" onClick={() => setAllMeds((v) => !v)}>
              {allMeds ? 'Show top 5' : `Show all ${meds.lines.length}`}
            </Button>
          )}
          {meds.unpricedSales > 0 && (
            <p className="mt-1 text-xs text-stone-600">
              {formatPaise(meds.unpricedSales)} of medicine sales are left out: add the price paid when you next add their stock.
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 print:hidden">
        <Button
          variant="secondary"
          onClick={() => downloadText(`${fileBase}_profit.csv`, toCsv(profitCsv(clinicName, p, report.from, report.to)))}
        >
          Download profit and loss (Excel)
        </Button>
        <Button
          variant="secondary"
          onClick={() => downloadText(`${fileBase}_bills.csv`, toCsv(billsRegisterCsv(bills, payments, report.from, report.to)))}
        >
          Download all bills (Excel)
        </Button>
      </div>
    </Card>
  )
}
