import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Bill } from '../../domain/billing'
import { patientSummary } from '../../domain/patients'
import type { Visit, VisitStatus } from '../../domain/visits'
import { hasVitals, validateVitals, vitalsParts, vitalsToForm, type Vitals, type VitalsForm } from '../../domain/vitals'
import { ageFromDob } from '../../domain/patients'
import { VisitDetailsFields } from './VisitDetailsFields'
import { formatLocalPhone } from '../../lib/format'
import { Button } from '../../ui/Button'
import { BillStateBadge } from '../billing/BillStateBadge'
import { NoChargePrompt } from './NoChargePrompt'

const TOKEN_STYLE: Record<VisitStatus, string> = {
  waiting: 'bg-brand-50 text-brand-800',
  with_doctor: 'bg-brand-700 text-white',
  done: 'bg-stone-100 text-stone-600',
  cancelled: 'bg-stone-100 text-stone-600 line-through',
}

interface Props {
  visit: Visit
  /** Show the prescription button (Plus). */
  rx?: boolean
  /** The visit's active bill, if one has been made. */
  bill?: Bill
  onStatus: (status: VisitStatus) => void
  onComplaint: (complaint: string) => void
  /** Save the desk readings; leave out to hide the readings editor. */
  onVitals?: (vitals: Vitals) => void
  /** Mark the visit free with a reason, or take the mark off (null). Leave out to hide. */
  onNoCharge?: (reason: string | null) => void
}

export function QueueCard({ visit, bill, rx, onStatus, onComplaint, onVitals, onNoCharge }: Props) {
  const [askNoCharge, setAskNoCharge] = useState(false)
  const unbilled = !bill && visit.status === 'done' && !visit.noCharge
  const [editing, setEditing] = useState(false)
  const [readings, setReadings] = useState<VitalsForm | null>(null)
  const [readingErrors, setReadingErrors] = useState<Partial<Record<keyof VitalsForm, string>>>({})
  const adult = !visit.patientDob || ageFromDob(visit.patientDob).years >= 18
  const vitalsLine = hasVitals(visit.vitals) ? vitalsParts(visit.vitals, adult).join(' · ') : ''

  function saveReadings() {
    if (!readings || !onVitals) return
    const checked = validateVitals(readings)
    setReadingErrors(checked.errors)
    if (!checked.value) return
    onVitals(checked.value)
    setReadings(null)
  }
  const [reason, setReason] = useState(visit.complaint)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const summary = patientSummary({ dob: visit.patientDob, gender: visit.patientGender })
  const muted = visit.status === 'done' || visit.status === 'cancelled'

  function saveReason() {
    setEditing(false)
    if (reason.trim() !== visit.complaint) onComplaint(reason)
  }

  return (
    <li data-kbd-item tabIndex={-1} className={`rounded-lg border border-stone-200 bg-white p-3 md:p-4 ${muted ? 'bg-stone-50' : ''}`}>
      <div className="flex items-start gap-3">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-xl font-semibold tabular-nums ${TOKEN_STYLE[visit.status]}`}
        >
          <span className="sr-only">Token </span>
          {visit.token}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link to={`/patients/${visit.patientId}`} className="-my-2.5 block min-w-0 truncate py-2.5 font-semibold hover:underline">
              {visit.patientName}
              {summary && <span className="ml-1.5 text-sm font-normal text-stone-600">{summary}</span>}
            </Link>
            {visit.status === 'waiting' && !confirmCancel && (
              <button
                type="button"
                onClick={() => setConfirmCancel(true)}
                className="-my-2.5 -mr-2 min-h-11 shrink-0 px-2 text-sm text-stone-600 hover:text-red-700"
              >
                Cancel
              </button>
            )}
          </div>
          <p className="truncate text-sm text-stone-600">
            {visit.patientCode}
            {visit.patientPhone && ` · ${formatLocalPhone(visit.patientPhone)}`}
            {visit.source === 'self' && (
              <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs font-medium text-sky-800">Self, by QR</span>
            )}
          </p>
          {bill && (
            <Link
              to={`/bills/${bill.id}`}
              className="mt-1 flex min-h-11 w-fit items-center gap-2 text-sm font-medium text-brand-700 hover:underline"
            >
              {bill.billNo} <BillStateBadge bill={bill} />
            </Link>
          )}
          {unbilled && <p className="mt-1 w-fit rounded bg-amber-100 px-2 py-0.5 text-sm font-semibold text-amber-900">Seen, not billed</p>}
          {!bill && visit.noCharge && (
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-sm text-stone-700">
              <span>
                <span className="font-semibold">No charge:</span> {visit.noCharge}
                {visit.noChargeByName && <span className="text-stone-600"> · by {visit.noChargeByName}</span>}
              </span>
              {onNoCharge && (
                <button type="button" className="min-h-11 text-sm font-medium text-brand-700 underline" onClick={() => onNoCharge(null)}>
                  Undo
                </button>
              )}
            </p>
          )}

          {editing ? (
            <div className="mt-2 flex gap-2">
              <label htmlFor={`reason-${visit.id}`} className="sr-only">
                Reason for visit
              </label>
              <input
                id={`reason-${visit.id}`}
                autoFocus
                maxLength={200}
                value={reason}
                placeholder="e.g. Fever for 3 days"
                onChange={(e) => setReason(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') saveReason()
                  if (e.key === 'Escape') {
                    setReason(visit.complaint)
                    setEditing(false)
                  }
                }}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-stone-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              />
              <Button variant="secondary" onClick={saveReason}>
                Save
              </Button>
            </div>
          ) : visit.complaint ? (
            <button type="button" onClick={() => setEditing(true)} className="mt-1 block text-left text-sm text-stone-700 hover:underline">
              {visit.complaint}
            </button>
          ) : (
            !muted && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="mt-1 min-h-11 text-sm font-medium text-brand-700 hover:underline"
              >
                + Add reason for visit
              </button>
            )
          )}

          {vitalsLine && !readings && (
            <p className="mt-1 text-sm text-stone-800" aria-label={`Readings: ${vitalsLine}`}>
              {vitalsLine}
            </p>
          )}
          {onVitals && !readings && visit.status !== 'cancelled' && (
            <button
              type="button"
              onClick={() => {
                setReadings(vitalsToForm(visit.vitals))
                setReadingErrors({})
              }}
              className="mt-1 block min-h-11 text-left text-sm font-medium text-brand-700 hover:underline"
              aria-label={`${vitalsLine ? 'Change' : 'Add'} readings for ${visit.patientName}`}
            >
              {vitalsLine ? 'Change readings' : '+ Add temperature, BP, sugar, height, weight'}
            </button>
          )}
          {readings && (
            <div className="mt-3 rounded-lg border border-stone-200 p-3">
              <VisitDetailsFields
                value={{ complaint: visit.complaint, vitals: readings }}
                errors={readingErrors}
                adult={adult}
                hideReason
                onChange={(next) => setReadings(next.vitals)}
              />
              <div className="mt-3 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setReadings(null)}>
                  Close
                </Button>
                <Button onClick={saveReadings}>Save readings</Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
        {confirmCancel ? (
          <>
            <span className="mr-auto text-sm text-stone-700">Cancel token {visit.token}?</span>
            <Button
              variant="secondary"
              autoFocus
              onKeyDown={(e) => e.key === 'Escape' && setConfirmCancel(false)}
              onClick={() => setConfirmCancel(false)}
            >
              Keep
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmCancel(false)
                onStatus('cancelled')
              }}
            >
              Cancel token
            </Button>
          </>
        ) : (
          <>
            {!bill && !visit.noCharge && visit.status !== 'cancelled' && (
              <Link
                to={`/bill/new?visit=${visit.id}`}
                data-kbd-action="b"
                aria-keyshortcuts="b"
                className={`mr-auto inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold ${
                  visit.status === 'done'
                    ? 'bg-brand-700 text-white hover:bg-brand-800'
                    : 'border border-stone-300 bg-white text-brand-700 hover:bg-stone-50'
                }`}
              >
                Bill
              </Link>
            )}
            {onNoCharge && !bill && !visit.noCharge && visit.status !== 'cancelled' && visit.status !== 'waiting' && !askNoCharge && (
              <Button variant="ghost" compact onClick={() => setAskNoCharge(true)}>
                No charge
              </Button>
            )}
            {rx && visit.status !== 'cancelled' && (
              <Link
                to={`/visits/${visit.id}/rx`}
                className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
              >
                Rx
              </Link>
            )}
            {visit.status === 'waiting' ? (
              <>
                <Button variant="secondary" compact data-kbd-action="d" aria-keyshortcuts="d" onClick={() => onStatus('done')}>
                  Mark done
                </Button>
                <Button compact data-kbd-action="c" aria-keyshortcuts="c" onClick={() => onStatus('with_doctor')}>
                  Call in
                </Button>
              </>
            ) : visit.status === 'with_doctor' ? (
              <>
                <Button variant="secondary" compact onClick={() => onStatus('waiting')}>
                  Back to waiting
                </Button>
                <Button compact data-kbd-action="d" aria-keyshortcuts="d" onClick={() => onStatus('done')}>
                  Mark done
                </Button>
              </>
            ) : (
              <Button variant="ghost" onClick={() => onStatus('waiting')}>
                {visit.status === 'done' ? 'Undo done' : 'Restore token'}
              </Button>
            )}
          </>
        )}
      </div>
      {askNoCharge && onNoCharge && (
        <NoChargePrompt
          patientName={visit.patientName}
          onCancel={() => setAskNoCharge(false)}
          onConfirm={(r) => {
            setAskNoCharge(false)
            onNoCharge(r)
          }}
        />
      )}
    </li>
  )
}
