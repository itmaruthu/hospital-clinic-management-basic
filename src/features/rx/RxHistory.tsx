import { Link } from 'react-router-dom'
import { itemLine, type Prescription } from '../../domain/rx'
import { Card } from '../../ui/Card'

function longDate(date: string) {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Who wrote it, when that wasn't the doctor themself, and who changed it. */
function enteredBy(rx: Prescription): string {
  const parts: string[] = []
  if (rx.createdByName && rx.createdByName !== rx.doctorName) parts.push(`Entered by ${rx.createdByName}`)
  if (rx.updatedByName && rx.updatedByName !== rx.createdByName) parts.push(`changed by ${rx.updatedByName}`)
  const s = parts.join(', ')
  return s ? s[0].toUpperCase() + s.slice(1) : ''
}

/**
 * A patient's past prescriptions, newest first, so the doctor sees what was given
 * before and a lost paper doesn't mean starting again. The latest few are open.
 */
export function RxHistory({
  list,
  title = 'Prescriptions',
  open = 3,
  empty,
}: {
  list: Prescription[]
  title?: string
  open?: number
  empty?: string
}) {
  return (
    <Card title={title} className="mb-4">
      {list.length === 0 ? (
        <p className="text-sm text-stone-600">{empty ?? 'No prescriptions yet.'}</p>
      ) : (
        <ul className="-mx-2 divide-y divide-stone-100">
          {list.map((rx, n) => (
            <li key={rx.id}>
              <details open={n < open} className="group px-2 py-1">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span className="font-medium">{longDate(rx.date)}</span>
                    <span className="text-sm text-stone-600">
                      {' · '}
                      {rx.doctorName} · {rx.items.length} {rx.items.length === 1 ? 'medicine' : 'medicines'}
                    </span>
                  </span>
                  <span aria-hidden className="text-stone-400 transition-transform group-open:rotate-90">
                    ›
                  </span>
                </summary>
                <ol className="mb-2 space-y-1 text-sm">
                  {rx.items.map((i, k) => (
                    <li key={k} className="flex gap-2">
                      <span className="w-4 shrink-0 text-stone-600 tabular-nums">{k + 1}.</span>
                      <span className="min-w-0">
                        <span className="font-medium">{i.name}</span>
                        <span className="text-stone-700"> · {itemLine(i)}</span>
                        {i.qty > 0 && <span className="text-stone-600"> · × {i.qty}</span>}
                      </span>
                    </li>
                  ))}
                </ol>
                {rx.advice && <p className="text-sm text-stone-700">Advice: {rx.advice}</p>}
                {rx.followUp && <p className="text-sm text-stone-700">Review visit: {longDate(rx.followUp)}</p>}
                <p className="mt-1 mb-2 flex flex-wrap items-center gap-x-3 text-xs text-stone-600">
                  {enteredBy(rx) && <span>{enteredBy(rx)}</span>}
                  <Link
                    to={`/visits/${rx.visitId}/rx`}
                    className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline"
                  >
                    Open, print or send
                  </Link>
                </p>
              </details>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
