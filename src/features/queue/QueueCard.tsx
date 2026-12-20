import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { Bill } from '../../domain/billing'
import { patientSummary } from '../../domain/patients'
import { STATUS_LABEL, type Visit, type VisitStatus } from '../../domain/visits'
import { formatLocalPhone } from '../../lib/format'
import { Button } from '../../ui/Button'
import { BillStateBadge } from '../billing/BillStateBadge'

const STATUS_STYLE: Record<VisitStatus, string> = {
  waiting: 'bg-amber-50 text-amber-800 ring-amber-200',
  with_doctor: 'bg-sky-50 text-sky-800 ring-sky-200',
  done: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
}

const TOKEN_STYLE: Record<VisitStatus, string> = {
  waiting: 'bg-brand-50 text-brand-800',
  with_doctor: 'bg-sky-600 text-white',
  done: 'bg-slate-100 text-slate-500',
  cancelled: 'bg-slate-100 text-slate-400 line-through',
}

interface Props {
  visit: Visit
  /** The visit's active bill, if one has been made. */
  bill?: Bill
  onStatus: (status: VisitStatus) => void
  onComplaint: (complaint: string) => void
}

export function QueueCard({ visit, bill, onStatus, onComplaint }: Props) {
  const [editing, setEditing] = useState(false)
  const [reason, setReason] = useState(visit.complaint)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const summary = patientSummary({ dob: visit.patientDob, gender: visit.patientGender })
  const muted = visit.status === 'done' || visit.status === 'cancelled'

  function saveReason() {
    setEditing(false)
    if (reason.trim() !== visit.complaint) onComplaint(reason)
  }

  return (
    <li className={`rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-200 md:p-4 ${muted ? 'opacity-75' : ''}`}>
      <div className="flex items-start gap-3">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg text-xl font-bold tabular-nums ${TOKEN_STYLE[visit.status]}`}
          aria-label={`Token ${visit.token}`}
        >
          {visit.token}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link to={`/patients/${visit.patientId}`} className="min-w-0 truncate font-semibold hover:underline">
              {visit.patientName}
              {summary && (
                <>
                  {' '}
                  <span className="ml-1 text-sm font-normal text-slate-500">{summary}</span>
                </>
              )}
            </Link>
            <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${STATUS_STYLE[visit.status]}`}>
              {STATUS_LABEL[visit.status]}
            </span>
          </div>
          <p className="truncate text-sm text-slate-500">
            {visit.patientCode}
            {visit.patientPhone && ` · ${formatLocalPhone(visit.patientPhone)}`}
          </p>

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
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
              />
              <Button variant="secondary" onClick={saveReason}>
                Save
              </Button>
            </div>
          ) : visit.complaint ? (
            <button type="button" onClick={() => setEditing(true)} className="mt-1 block text-left text-sm text-slate-700 hover:underline">
              {visit.complaint}
            </button>
          ) : (
            !muted && (
              <button type="button" onClick={() => setEditing(true)} className="mt-1 min-h-8 text-sm font-medium text-brand-700 hover:underline">
                + Add reason for visit
              </button>
            )
          )}
        </div>
      </div>

      {visit.status !== 'cancelled' && (
        <div className="mt-2 flex items-center justify-end gap-2">
          {bill ? (
            <Link to={`/bills/${bill.id}`} className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-700" aria-label={`Open bill ${bill.billNo}`}>
              {bill.billNo} <BillStateBadge bill={bill} />
            </Link>
          ) : (
            <Link
              to={`/bill/new?visit=${visit.id}`}
              className={`inline-flex min-h-11 items-center rounded-lg px-4 text-sm font-semibold ${
                visit.status === 'done' ? 'bg-brand-700 text-white hover:bg-brand-800' : 'bg-white text-brand-700 ring-1 ring-slate-300 hover:bg-slate-50'
              }`}
            >
              Bill
            </Link>
          )}
        </div>
      )}

      <div className="mt-2 flex flex-wrap justify-end gap-2">
        {confirmCancel ? (
          <>
            <span className="mr-auto self-center text-sm text-slate-700">Cancel token {visit.token}?</span>
            <Button variant="secondary" onClick={() => setConfirmCancel(false)}>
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
        ) : visit.status === 'waiting' ? (
          <>
            <Button variant="ghost" className="mr-auto" onClick={() => setConfirmCancel(true)}>
              Cancel
            </Button>
            <Button variant="secondary" onClick={() => onStatus('done')}>
              Mark done
            </Button>
            <Button onClick={() => onStatus('with_doctor')}>Call in</Button>
          </>
        ) : visit.status === 'with_doctor' ? (
          <>
            <Button variant="secondary" onClick={() => onStatus('waiting')}>
              Back to waiting
            </Button>
            <Button onClick={() => onStatus('done')}>Mark done</Button>
          </>
        ) : (
          <Button variant="ghost" onClick={() => onStatus('waiting')}>
            {visit.status === 'done' ? 'Undo done' : 'Restore token'}
          </Button>
        )}
      </div>
    </li>
  )
}
