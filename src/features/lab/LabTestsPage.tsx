import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { PageHeader } from '../../components/PageHeader'
import { formatPaise, parseRupees, rupeesText } from '../../domain/billing'
import { allTests, OWN_GROUP, rangeLabel, type LabTestDef, type LabTestSetting, type ResultKind, type Sample } from '../../domain/lab'
import { LAB_GROUPS } from '../../domain/labCatalog'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { SelectField, TextField } from '../../ui/Field'
import { LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { useLabActions, useLabTests } from './useLab'

/** /lab/tests: every common test, with the clinic's price; owner only. */
export function LabTestsPage() {
  const settings = useLabTests()
  const [text, setText] = useState('')
  if (settings === undefined) return <LoadingScreen />
  const all = allTests(settings)
  const q = text.trim().toLowerCase()
  const shown = all.filter((t) => !q || t.def.name.toLowerCase().includes(q))
  const groups = [...LAB_GROUPS, OWN_GROUP]
  const offered = all.filter((t) => t.setting?.active && t.setting.price > 0).length

  return (
    <div className="max-w-2xl">
      <Link to="/lab" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        ‹ Lab
      </Link>
      <PageHeader
        title="Tests and prices"
        subtitle={`${offered} offered. Tap a test to set its price.`}
        action={
          <Link
            to="/lab/tests/new"
            className="inline-flex min-h-11 items-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-semibold text-stone-800 hover:bg-stone-50"
          >
            Add own test
          </Link>
        }
      />
      <p className="mb-3 text-sm text-stone-600">
        Normal ranges shown are typical adult values. Change them to the ranges of your own machine and kits.
      </p>
      <label htmlFor="test-search" className="mb-1 block text-sm font-medium text-stone-700">
        Find a test
      </label>
      <input
        id="test-search"
        type="search"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="CBC, sugar, thyroid…"
        className="mb-4 block min-h-12 w-full rounded-lg border border-stone-300 bg-white px-4 text-base outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
      />
      <div className="space-y-4">
        {groups.map((g) => {
          const list = shown.filter((t) => t.def.group === g)
          if (list.length === 0) return null
          return (
            <Card key={g} title={g}>
              <ul className="-my-2 divide-y divide-stone-100">
                {list.map(({ def, setting }) => {
                  const on = !!setting?.active && setting.price > 0
                  return (
                    <li key={def.code}>
                      <Link to={`/lab/tests/${def.code}`} className="flex items-center gap-3 py-2 hover:bg-stone-50">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium">{def.name}</p>
                          <p className="text-sm text-stone-600">
                            {def.sample}
                            {def.params.length > 1 && ` · ${def.params.length} results`}
                          </p>
                        </div>
                        <span className={`shrink-0 text-sm ${on ? 'font-semibold' : 'text-stone-600'}`}>
                          {on ? formatPaise(setting!.price) : 'Not offered'}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </Card>
          )
        })}
      </div>
    </div>
  )
}

const SAMPLES: Sample[] = ['Blood', 'Urine', 'Stool', 'Sputum', 'Swab', 'Other']
const KINDS: { value: ResultKind; label: string }[] = [
  { value: 'number', label: 'A number (with normal range)' },
  { value: 'choice', label: 'Negative / Positive' },
  { value: 'text', label: 'Written result' },
]

const numText = (n: number | undefined) => (n === undefined ? '' : String(n))
function parseNum(s: string): number | undefined | null {
  const t = s.trim()
  if (!t) return undefined
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : null
}

/** /lab/tests/:code (or /lab/tests/new): price, on/off, own normal ranges; or an own test. */
export function LabTestEditPage() {
  const { code } = useParams()
  const settings = useLabTests()
  if (settings === undefined) return <LoadingScreen />
  const isNew = code === 'new'
  const found = allTests(settings).find((t) => t.def.code === code)
  if (!isNew && !found) return <Notice tone="error">This test is not in the list.</Notice>
  return <LabTestForm key={code} def={found?.def} setting={found?.setting} />
}

function LabTestForm({ def, setting }: { def?: LabTestDef; setting?: LabTestSetting }) {
  const navigate = useNavigate()
  const actions = useLabActions()
  const own = !def || !!setting?.custom
  const builtIn = def && !setting?.custom ? def : undefined
  const [price, setPrice] = useState(setting?.price ? rupeesText(setting.price) : '')
  const [active, setActive] = useState(setting ? setting.active : true)
  const [ranges, setRanges] = useState<Record<string, { low: string; high: string }>>(() =>
    Object.fromEntries(Object.entries(setting?.ranges ?? {}).map(([k, r]) => [k, { low: numText(r.low), high: numText(r.high) }])),
  )
  const c = setting?.custom
  const [name, setName] = useState(c?.name ?? '')
  const [sample, setSample] = useState<Sample>(c?.sample ?? 'Blood')
  const [kind, setKind] = useState<ResultKind>(c?.kind ?? 'number')
  const [unit, setUnit] = useState(c?.unit ?? '')
  const [low, setLow] = useState(numText(c?.low))
  const [high, setHigh] = useState(numText(c?.high))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function submit(e: FormEvent) {
    e.preventDefault()
    const errs: Record<string, string> = {}
    const paise = price.trim() ? parseRupees(price) : 0
    if (paise === null) errs.price = 'Enter the price in rupees, like 250'
    else if (active && paise === 0) errs.price = 'Enter the price to offer this test'
    const ownRanges: NonNullable<LabTestSetting['ranges']> = {}
    for (const [k, r] of Object.entries(ranges)) {
      const lo = parseNum(r.low)
      const hi = parseNum(r.high)
      if (lo === null || hi === null) errs[`r-${k}`] = 'Enter numbers, like 4.5'
      else if (lo !== undefined && hi !== undefined && lo > hi) errs[`r-${k}`] = 'Low must be below high'
      else if (lo !== undefined || hi !== undefined) ownRanges[k] = { low: lo, high: hi }
    }
    let custom: LabTestSetting['custom']
    if (own) {
      const lo = parseNum(low)
      const hi = parseNum(high)
      if (!name.trim()) errs.name = 'Enter the test name'
      if (kind === 'number' && (lo === null || hi === null)) errs.range = 'Enter numbers, like 4.5'
      else if (lo != null && hi != null && lo > hi) errs.range = 'Low must be below high'
      custom = {
        name: name.trim(),
        sample,
        kind,
        unit: kind === 'choice' ? '' : unit.trim(),
        ...(kind === 'number' && lo != null ? { low: lo } : {}),
        ...(kind === 'number' && hi != null ? { high: hi } : {}),
      }
    }
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    setError('')
    try {
      const code = def?.code ?? `own-${Date.now().toString(36)}`
      await actions.saveTest({
        code,
        price: paise ?? 0,
        active,
        ...(Object.keys(ownRanges).length ? { ranges: ownRanges } : {}),
        ...(custom ? { custom } : {}),
      })
      navigate('/lab/tests', { replace: true })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(false)
    }
  }

  const numberParams = builtIn?.params.filter((p) => p.kind === 'number') ?? []

  return (
    <div className="max-w-xl">
      <Link to="/lab/tests" className="mb-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700">
        ‹ Tests and prices
      </Link>
      <PageHeader
        title={def ? def.name : 'Add own test'}
        subtitle={def ? `${def.group} · ${def.sample}` : 'A test not in the list, with one result'}
      />
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <form onSubmit={submit} noValidate className="space-y-4">
        <Card>
          <div className="space-y-4">
            {own && (
              <>
                <TextField label="Test name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} maxLength={80} />
                <SelectField
                  label="Sample"
                  value={sample}
                  onChange={(e) => setSample(e.target.value as Sample)}
                  options={SAMPLES.map((s) => ({ value: s, label: s }))}
                />
                <SelectField label="Result" value={kind} onChange={(e) => setKind(e.target.value as ResultKind)} options={KINDS} />
                {kind !== 'choice' && (
                  <TextField
                    label="Unit (optional)"
                    value={unit}
                    onChange={(e) => setUnit(e.target.value)}
                    maxLength={20}
                    placeholder="mg/dL"
                  />
                )}
                {kind === 'number' && (
                  <div className="grid grid-cols-2 gap-3">
                    <TextField
                      label="Normal from"
                      inputMode="decimal"
                      value={low}
                      onChange={(e) => setLow(e.target.value)}
                      error={errors.range}
                    />
                    <TextField label="Normal up to" inputMode="decimal" value={high} onChange={(e) => setHigh(e.target.value)} />
                  </div>
                )}
              </>
            )}
            <TextField
              label="Price"
              prefix="₹"
              inputMode="decimal"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              error={errors.price}
            />
            <label className="flex min-h-11 items-center gap-3 text-sm font-medium">
              <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} className="h-5 w-5 accent-brand-600" />
              Offer this test
            </label>
          </div>
        </Card>
        {builtIn && (
          <Card title="Results and normal ranges">
            <p className="mb-3 text-sm text-stone-600">Leave the boxes empty to use the ranges shown.</p>
            <ul className="space-y-4">
              {builtIn.params.map((p) => (
                <li key={p.key}>
                  <p className="font-medium">
                    {p.name} {p.unit && <span className="text-sm font-normal text-stone-600">({p.unit})</span>}
                  </p>
                  <p className="text-sm text-stone-600">
                    Shown as normal: {rangeLabel(p, '') || (p.kind === 'text' ? 'written result' : '—')}
                  </p>
                  {numberParams.includes(p) && (
                    <div className="mt-2 grid grid-cols-2 gap-3">
                      <TextField
                        label={`Own low for ${p.name}`}
                        inputMode="decimal"
                        value={ranges[p.key]?.low ?? ''}
                        onChange={(e) => setRanges((r) => ({ ...r, [p.key]: { low: e.target.value, high: r[p.key]?.high ?? '' } }))}
                        error={errors[`r-${p.key}`]}
                      />
                      <TextField
                        label={`Own high for ${p.name}`}
                        inputMode="decimal"
                        value={ranges[p.key]?.high ?? ''}
                        onChange={(e) => setRanges((r) => ({ ...r, [p.key]: { low: r[p.key]?.low ?? '', high: e.target.value } }))}
                      />
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </Card>
        )}
        <Button type="submit" full busy={busy}>
          Save test
        </Button>
      </form>
    </div>
  )
}
