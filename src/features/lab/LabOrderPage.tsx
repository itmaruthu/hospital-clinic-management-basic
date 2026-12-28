import { useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { formatPaise } from '../../domain/billing'
import {
  FLAG_LABEL,
  flagFor,
  isCritical,
  labReportText,
  rangeLabel,
  startingResults,
  STATUS_LABEL,
  validateResults,
  type LabOrder,
  type LabResults,
  type Results,
} from '../../domain/lab'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { TextField } from '../../ui/Field'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useClinic } from '../auth/AuthContext'
import { LabPage } from './LabPage'
import { useCanVerifyLab, useLabActions, useLabOn, useLabOrder, useLabResults } from './useLab'

/** /lab/:id: one order through its steps, and its report. */
export function LabOrderPage() {
  const labOn = useLabOn()
  const { id } = useParams()
  const order = useLabOrder(id)
  const canVerify = useCanVerifyLab()
  const canSee = !!order && (!order.confidential || canVerify)
  const results = useLabResults(id, canSee && order.status !== 'ordered' && order.status !== 'collected' && order.status !== 'cancelled')
  if (!labOn) return <LabPage />
  if (order === undefined) return <LoadingScreen />
  if (order === null) return <Notice tone="error">This lab order was not found.</Notice>
  // Stays mounted while results load, so its messages are kept.
  return <OrderView order={order} results={results} canSee={canSee} canVerify={canVerify} />
}

function OrderView({
  order,
  results,
  canSee,
  canVerify,
}: {
  order: LabOrder
  /** undefined while loading */
  results: LabResults | null | undefined
  canSee: boolean
  canVerify: boolean
}) {
  const { clinic } = useClinic()
  const location = useLocation()
  const [notice, setNotice] = useState((location.state as { saved?: string } | null)?.saved ?? '')
  const actions = useLabActions()
  const [editing, setEditing] = useState(false)
  const [outside, setOutside] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function run(fn: () => Promise<unknown>, done: string) {
    setBusy(true)
    setError('')
    try {
      await fn()
      setNotice(done)
    } catch (e) {
      setError(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const s = order.status
  const entering = canSee && (s === 'collected' || editing)
  const phone = order.patientPhone.replace(/\D/g, '').slice(-10)

  return (
    <div className="max-w-2xl space-y-4">
      <Link to="/lab" className="inline-flex min-h-11 items-center text-sm font-medium text-brand-700 print:hidden">
        ‹ Lab
      </Link>
      <div className="print:hidden">
        <h1 className="text-xl font-semibold tracking-tight md:text-2xl">Lab order {order.orderNo}</h1>
        <p className="mt-0.5 text-sm text-stone-600">
          <span className={s === 'cancelled' ? 'font-semibold text-red-700' : 'font-semibold text-stone-800'}>{STATUS_LABEL[s]}</span>
          {order.amendReason && s === 'ready' && ` · corrected: ${order.amendReason}`}
        </p>
      </div>
      {notice && (
        <div className="print:hidden">
          <Notice tone="success">{notice}</Notice>
        </div>
      )}
      {error && (
        <div className="print:hidden">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {s === 'cancelled' && <Notice tone="error">Cancelled: {order.cancelReason}</Notice>}

      <div className="print:hidden">
        <Card title={order.patientName}>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-stone-600">Patient</dt>
            <dd>
              <Link to={`/patients/${order.patientId}`} className="font-medium text-brand-700 underline">
                {order.patientCode}
              </Link>
              {[order.patientAge, sexLabel(order.patientSex)].filter(Boolean).map((x) => ` · ${x}`)}
            </dd>
            <dt className="text-stone-600">Referred by</dt>
            <dd>{order.doctorName || '—'}</dd>
            <dt className="text-stone-600">Tests</dt>
            <dd>{order.tests.map((t) => `${t.name} (${t.sample})`).join(', ')}</dd>
            <dt className="text-stone-600">Bill</dt>
            <dd>
              <Link to={`/bills/${order.id}`} className="font-medium text-brand-700 underline">
                {order.orderNo} · {formatPaise(order.total)}
              </Link>
            </dd>
            {order.collectedByName && (
              <>
                <dt className="text-stone-600">Sample</dt>
                <dd>
                  Collected by {order.collectedByName}
                  {order.outsideLab && `, sent to ${order.outsideLab}`}
                </dd>
              </>
            )}
          </dl>
        </Card>
      </div>

      {s === 'ordered' && (
        <div className="print:hidden">
          <Card title="Collect the sample">
            {outside === null ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  busy={busy}
                  onClick={() => run(() => actions.collect(order.id, ''), 'Sample collected. Enter the results when ready.')}
                >
                  Sample collected
                </Button>
                <Button variant="secondary" onClick={() => setOutside('')}>
                  Send to outside lab
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <TextField label="Outside lab name" value={outside} maxLength={80} onChange={(e) => setOutside(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <Button
                    busy={busy}
                    disabled={!outside.trim()}
                    onClick={() =>
                      run(() => actions.collect(order.id, outside), `Sample sent to ${outside.trim()}. Enter their results when they come.`)
                    }
                  >
                    Sample sent
                  </Button>
                  <Button variant="ghost" onClick={() => setOutside(null)}>
                    Back
                  </Button>
                </div>
              </div>
            )}
          </Card>
        </div>
      )}

      {!canSee && s !== 'cancelled' && (
        <Notice tone="info">This is a confidential test. Only the owner and doctors enter and see its result.</Notice>
      )}

      {entering && (
        <ResultsForm
          order={order}
          results={results ?? null}
          busy={busy}
          onCancel={editing ? () => setEditing(false) : undefined}
          onSave={(r, comment, reason) =>
            run(
              async () => {
                await actions.saveResults(order, r, comment, reason)
                setEditing(false)
              },
              canVerify ? 'Results saved. Check them and verify.' : 'Results saved. A doctor will check and verify them.',
            )
          }
        />
      )}

      {canSee && results && !editing && hasReport(s) && (
        <>
          <LabReport order={order} results={results} />
          <div className="flex flex-wrap gap-2 print:hidden">
            {s === 'ready' && canVerify && (
              <Button busy={busy} onClick={() => run(() => actions.verify(order.id), 'Verified. The report can be given.')}>
                Verify results
              </Button>
            )}
            {s === 'verified' && (
              <Button busy={busy} onClick={() => run(() => actions.give(order.id), 'Report given.')}>
                Report given
              </Button>
            )}
            {(s === 'verified' || s === 'given') && (
              <>
                <Button variant="secondary" onClick={() => window.print()}>
                  Print
                </Button>
                <a
                  href={`https://wa.me/${phone.length === 10 ? '91' + phone : ''}?text=${encodeURIComponent(labReportText(clinic.name, order, results.results, results.comment))}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
                >
                  Send on WhatsApp
                </a>
              </>
            )}
            <Button variant="ghost" onClick={() => setEditing(true)}>
              {s === 'ready' ? 'Change results' : 'Correct results'}
            </Button>
          </div>
          {s === 'ready' && !canVerify && (
            <p className="text-sm text-stone-600 print:hidden">A doctor or the owner checks and verifies the results.</p>
          )}
        </>
      )}
      {!canSee && s === 'verified' && (
        <Button busy={busy} onClick={() => run(() => actions.give(order.id), 'Report given.')}>
          Report given
        </Button>
      )}
    </div>
  )
}

const hasReport = (s: LabOrder['status']) => s === 'ready' || s === 'verified' || s === 'given'
const sexLabel = (s: LabOrder['patientSex']) => (s === 'male' ? 'Male' : s === 'female' ? 'Female' : s === 'other' ? 'Other' : '')

function ResultsForm({
  order,
  results,
  busy,
  onSave,
  onCancel,
}: {
  order: LabOrder
  results: LabResults | null
  busy: boolean
  onSave: (r: Results, comment: string, reason?: string) => void
  onCancel?: () => void
}) {
  const [values, setValues] = useState<Results>(() => startingResults(order.tests, results?.results ?? {}))
  const [comment, setComment] = useState(results?.comment ?? '')
  const [reason, setReason] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const correcting = order.status === 'verified' || order.status === 'given'

  function set(code: string, key: string, v: string) {
    setValues((r) => ({ ...r, [code]: { ...r[code], [key]: v } }))
    // A fixed field loses its error at once.
    setErrors(({ [`${code}.${key}`]: _gone, ...rest }) => {
      void _gone
      return rest
    })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    const errs = validateResults(order.tests, values)
    if (correcting && !reason.trim()) errs.reason = 'Write what was wrong'
    setErrors(errs)
    if (Object.keys(errs).length) return
    onSave(values, comment, correcting ? reason : undefined)
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-4 print:hidden">
      {order.tests.map((t) => (
        <Card key={t.code} title={t.name}>
          <div className="space-y-4">
            {t.params.map((p) => {
              const v = values[t.code]?.[p.key] ?? ''
              const flag = flagFor(p, v, order.patientSex)
              const critical = isCritical(p, v)
              const range = rangeLabel(p, order.patientSex)
              const err = errors[`${t.code}.${p.key}`]
              const label = t.params.length > 1 || p.name !== t.name ? p.name : 'Result'
              return (
                <div key={p.key}>
                  {p.kind === 'choice' ? (
                    <fieldset>
                      <legend className="mb-1 text-sm font-medium text-stone-700">{label}</legend>
                      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`${t.name}: ${p.name}`}>
                        {p.choices!.map((c) => (
                          <button
                            key={c}
                            type="button"
                            role="radio"
                            aria-checked={v === c}
                            onClick={() => set(t.code, p.key, c)}
                            className={`min-h-11 rounded-lg px-3 text-sm font-medium ring-1 ${
                              v === c
                                ? p.abnormal?.includes(c)
                                  ? 'bg-red-600 text-white ring-red-600'
                                  : 'bg-brand-600 text-white ring-brand-600'
                                : 'bg-white text-stone-800 ring-stone-300 hover:bg-stone-50'
                            }`}
                          >
                            {c}
                          </button>
                        ))}
                      </div>
                      {err && <p className="mt-1 text-sm text-red-700">{err}</p>}
                    </fieldset>
                  ) : (
                    <TextField
                      label={`${label}${p.unit ? ` (${p.unit})` : ''}`}
                      inputMode={p.kind === 'number' ? 'decimal' : 'text'}
                      value={v}
                      maxLength={200}
                      onChange={(e) => set(t.code, p.key, e.target.value)}
                      error={err}
                      hint={range ? `Normal: ${range}` : undefined}
                    />
                  )}
                  {flag && !err && (
                    <p
                      className={`mt-1 text-sm font-semibold ${critical ? 'text-red-800' : 'text-amber-800'}`}
                      role={critical ? 'alert' : undefined}
                    >
                      {critical ? `Critical ${FLAG_LABEL[flag].toLowerCase()}: tell the doctor now` : FLAG_LABEL[flag]}
                    </p>
                  )}
                  {p.kind === 'choice' && p.rangeText && <p className="mt-1 text-xs text-stone-600">{p.rangeText}</p>}
                </div>
              )
            })}
          </div>
        </Card>
      ))}
      <Card>
        <div className="space-y-4">
          <TextField label="Note on the report (optional)" value={comment} maxLength={500} onChange={(e) => setComment(e.target.value)} />
          {correcting && (
            <TextField
              label="Why are the results being corrected?"
              value={reason}
              maxLength={200}
              onChange={(e) => setReason(e.target.value)}
              error={errors.reason}
            />
          )}
        </div>
      </Card>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" busy={busy}>
          Save results
        </Button>
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            Back
          </Button>
        )}
      </div>
    </form>
  )
}

/** The report, on screen and on paper. */
function LabReport({ order, results }: { order: LabOrder; results: LabResults }) {
  const { clinic } = useClinic()
  const verified = order.status === 'verified' || order.status === 'given'
  return (
    <article aria-label="Lab report" className="rounded-lg border border-stone-200 bg-white p-5 print:border-0 print:p-0">
      <header className="border-b border-stone-200 pb-3">
        <p className="text-lg font-semibold">{clinic.name}</p>
        {clinic.address && <p className="text-sm text-stone-600">{clinic.address}</p>}
        {clinic.phone && <p className="text-sm text-stone-600">Phone {clinic.phone}</p>}
        <p className="mt-2 font-semibold">Laboratory report</p>
      </header>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
        <div>
          <dt className="inline text-stone-600">Patient: </dt>
          <dd className="inline font-medium">{order.patientName}</dd>
        </div>
        <div>
          <dt className="inline text-stone-600">Report no.: </dt>
          <dd className="inline">{order.orderNo}</dd>
        </div>
        <div>
          <dt className="inline text-stone-600">Age / sex: </dt>
          <dd className="inline">{[order.patientAge, sexLabel(order.patientSex)].filter(Boolean).join(' / ') || '—'}</dd>
        </div>
        <div>
          <dt className="inline text-stone-600">Date: </dt>
          <dd className="inline">{order.date.split('-').reverse().join('/')}</dd>
        </div>
        <div>
          <dt className="inline text-stone-600">Referred by: </dt>
          <dd className="inline">{order.doctorName || '—'}</dd>
        </div>
        <div>
          <dt className="inline text-stone-600">Patient ID: </dt>
          <dd className="inline">{order.patientCode}</dd>
        </div>
      </dl>
      {order.tests.map((t) => (
        <section key={t.code} className="mt-4">
          <h2 className="mb-1 font-semibold">
            {t.name} <span className="text-sm font-normal text-stone-600">· {t.sample}</span>
          </h2>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-left text-stone-600">
                <th scope="col" className="py-1 pr-2 font-medium">
                  Test
                </th>
                <th scope="col" className="py-1 pr-2 font-medium">
                  Result
                </th>
                <th scope="col" className="py-1 pr-2 font-medium">
                  Unit
                </th>
                <th scope="col" className="py-1 font-medium">
                  Normal range
                </th>
              </tr>
            </thead>
            <tbody>
              {t.params.map((p) => {
                const v = results.results[t.code]?.[p.key] ?? ''
                const flag = flagFor(p, v, order.patientSex)
                return (
                  <tr key={p.key} className="border-b border-stone-100">
                    <td className="py-1 pr-2">{p.name}</td>
                    <td className={`py-1 pr-2 tabular-nums ${flag ? 'font-semibold' : ''}`}>
                      {v || '—'}
                      {flag && <span className="ml-1 text-red-700">{flag === 'A' ? '*' : flag}</span>}
                      {flag && <span className="sr-only"> ({FLAG_LABEL[flag]})</span>}
                    </td>
                    <td className="py-1 pr-2 text-stone-600">{p.unit}</td>
                    <td className="py-1 text-stone-600">{rangeLabel(p, order.patientSex)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </section>
      ))}
      {results.comment && <p className="mt-4 text-sm">Note: {results.comment}</p>}
      <footer className="mt-4 text-sm text-stone-600">
        <p>H = high, L = low, * = abnormal. Please discuss the results with your doctor.</p>
        {order.outsideLab && <p>Test done at {order.outsideLab}.</p>}
        <p className="mt-2">
          Entered by {order.enteredByName}
          {verified ? ` · Verified by ${order.verifiedByName}` : ' · Not verified yet'}
        </p>
      </footer>
    </article>
  )
}
