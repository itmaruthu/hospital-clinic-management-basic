import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { PharmacyQueueEntry } from '../../domain/pharmacyQueue'
import { itemLine } from '../../domain/rx'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'

/**
 * Patients the doctor has finished with, in the order they finished. With a prescription
 * entered in the app, "Give medicines" fills the sale from it. Without one, the pharmacist
 * takes the paper prescription from the patient and enters it (Plus), or sells directly.
 */
export function PharmacyQueueCard({
  queue,
  rxOn,
  doctorName,
  onSkip,
}: {
  queue: PharmacyQueueEntry[]
  /** Prescriptions are in the plan (Plus and Pro). */
  rxOn: boolean
  doctorName: (doctorId: string | undefined) => string
  onSkip: (visitId: string) => void
}) {
  const [confirm, setConfirm] = useState<string | null>(null)
  return (
    <Card title={`Pharmacy queue (${queue.length})`} className="mb-4">
      <p className="-mt-1 mb-2 text-sm text-stone-600">
        {queue.length
          ? 'Patients the doctor has finished with today, first finished first.'
          : 'Nobody waiting. Patients show here when the doctor marks the consultation done.'}
      </p>
      {queue.length > 0 && (
        <ol className="divide-y divide-stone-100">
          {queue.map(({ visit, rx }, n) => {
            const sale = `/pharmacy/new?patient=${visit.patientId}&visit=${visit.id}`
            return (
              <li key={visit.id} data-kbd-item tabIndex={-1} className="py-3" aria-label={`${n + 1}. ${visit.patientName}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold">
                      <span className="mr-1.5 text-stone-500 tabular-nums">{n + 1}.</span>
                      {visit.patientName}{' '}
                      <span className="text-sm font-normal text-stone-600">
                        · {visit.patientCode} · Token {visit.token}
                      </span>
                    </p>
                    <p className="text-xs text-stone-600">{rx?.doctorName ?? doctorName(visit.doctorId)}</p>
                    {rx ? (
                      <ul className="mt-1 text-sm text-stone-700">
                        {rx.items.map((i, k) => (
                          <li key={k}>
                            {i.name} · {itemLine(i)}
                            {i.qty > 0 && ` · × ${i.qty}`}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 inline-block rounded bg-amber-50 px-1.5 py-0.5 text-sm text-amber-900 ring-1 ring-amber-200">
                        No prescription in the app. Ask for the paper prescription.
                      </p>
                    )}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
                  {confirm === visit.id ? (
                    <>
                      <span className="mr-auto text-sm text-stone-700">Remove {visit.patientName} from the queue?</span>
                      <Button
                        variant="secondary"
                        compact
                        autoFocus
                        onKeyDown={(e) => e.key === 'Escape' && setConfirm(null)}
                        onClick={() => setConfirm(null)}
                      >
                        Keep
                      </Button>
                      <Button
                        variant="danger"
                        compact
                        onClick={() => {
                          setConfirm(null)
                          onSkip(visit.id)
                        }}
                      >
                        Not buying
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="mr-auto">
                        <Button
                          variant="ghost"
                          compact
                          onClick={() => setConfirm(visit.id)}
                          aria-label={`${visit.patientName} is not buying medicines`}
                        >
                          Not buying
                        </Button>
                      </span>
                      {rx ? (
                        <Link
                          to={`/pharmacy/new?patient=${visit.patientId}&rx=${rx.visitId}`}
                          data-kbd-action="m"
                          aria-keyshortcuts="m"
                          className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
                          aria-label={`Give medicines to ${visit.patientName}`}
                        >
                          Give medicines
                        </Link>
                      ) : (
                        <>
                          {rxOn && (
                            <Link
                              to={`/visits/${visit.id}/rx?from=pharmacy`}
                              className="inline-flex min-h-11 items-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-800"
                              aria-label={`Enter paper prescription for ${visit.patientName}`}
                            >
                              Enter paper prescription
                            </Link>
                          )}
                          <Link
                            to={sale}
                            data-kbd-action={rxOn ? undefined : 'm'}
                            aria-keyshortcuts={rxOn ? undefined : 'm'}
                            className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
                            aria-label={`Sell medicines to ${visit.patientName} without a prescription`}
                          >
                            {rxOn ? 'Sell directly' : 'Give medicines'}
                          </Link>
                        </>
                      )}
                    </>
                  )}
                </div>
              </li>
            )
          })}
        </ol>
      )}
    </Card>
  )
}
