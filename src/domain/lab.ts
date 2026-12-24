/**
 * Lab (Pro): the clinic's test list and prices, lab orders, results with
 * high/low flags, and the report.
 *
 * An order keeps a copy of each test's parameters and reference ranges as they
 * were when ordered, so a printed report never changes when the clinic edits
 * its ranges later.
 */
import type { Timestamp } from 'firebase/firestore'
import type { Paise } from './billing'
import { LAB_CATALOG, type LabParam, type LabTestDef, type RefRange, type ResultKind, type Sample } from './labCatalog'

export type { LabParam, LabTestDef, RefRange, ResultKind, Sample }

/** labTests/{code}: the clinic's price for a test, its own ranges, or a test of its own. */
export interface LabTestSetting {
  code: string
  /** In paise; a test with no price is not offered. */
  price: Paise
  active: boolean
  /** Own reference range per parameter (replaces the built-in ones). */
  ranges?: Record<string, { low?: number; high?: number }>
  /** A test the clinic added itself (one result). */
  custom?: { name: string; sample: Sample; kind: ResultKind; unit: string; low?: number; high?: number }
}

export interface OfferedTest extends LabTestDef {
  price: Paise
}

export const OWN_GROUP = 'Own tests'

function customDef(s: LabTestSetting): LabTestDef {
  const c = s.custom!
  const param: LabParam =
    c.kind === 'number'
      ? {
          key: 'result',
          name: c.name,
          unit: c.unit,
          kind: 'number',
          ranges: c.low !== undefined || c.high !== undefined ? [{ low: c.low, high: c.high }] : [],
        }
      : c.kind === 'choice'
        ? { key: 'result', name: c.name, kind: 'choice', choices: ['Negative', 'Positive'], abnormal: ['Positive'] }
        : { key: 'result', name: c.name, unit: c.unit, kind: 'text' }
  return { code: s.code, name: c.name, group: OWN_GROUP, sample: c.sample, params: [param] }
}

/** Applies the clinic's own ranges to a built-in test. */
function withRanges(def: LabTestDef, ranges: LabTestSetting['ranges']): LabTestDef {
  if (!ranges) return def
  return {
    ...def,
    params: def.params.map((p) =>
      ranges[p.key] && p.kind === 'number' ? { ...p, ranges: [{ low: ranges[p.key].low, high: ranges[p.key].high }] } : p,
    ),
  }
}

/** Every test the clinic can set up: the built-in list (with any own ranges) and its own tests. */
export function allTests(settings: LabTestSetting[]): { def: LabTestDef; setting?: LabTestSetting }[] {
  const byCode = new Map(settings.map((s) => [s.code, s]))
  return [
    ...LAB_CATALOG.map((def) => ({ def: withRanges(def, byCode.get(def.code)?.ranges), setting: byCode.get(def.code) })),
    ...settings.filter((s) => s.custom).map((s) => ({ def: customDef(s), setting: s })),
  ]
}

/** Tests offered at this clinic: active, with a price. */
export function offeredTests(settings: LabTestSetting[]): OfferedTest[] {
  return allTests(settings)
    .filter((t) => t.setting && t.setting.active && t.setting.price > 0)
    .map((t) => ({ ...t.def, price: t.setting!.price }))
}

// ---------- orders ----------

export type LabStatus = 'ordered' | 'collected' | 'ready' | 'verified' | 'given' | 'cancelled'

export const STATUS_LABEL: Record<LabStatus, string> = {
  ordered: 'To collect',
  collected: 'Sample collected',
  ready: 'Results entered',
  verified: 'Verified',
  given: 'Report given',
  cancelled: 'Cancelled',
}

export type Sex = 'male' | 'female' | 'other' | ''

export interface LabOrderTest {
  code: string
  name: string
  price: Paise
  sample: Sample
  params: LabParam[]
}

/** code → parameter key → what was entered. */
export type Results = Record<string, Record<string, string>>

/** labResults/{orderId}. */
export interface LabResults {
  results: Results
  comment: string
  updatedByName: string
}

export interface LabOrder {
  id: string
  orderNo: string
  patientId: string
  patientName: string
  patientCode: string
  patientPhone: string
  patientSex: Sex
  /** As printed, e.g. "45 y", or ''. */
  patientAge: string
  visitId: string | null
  /** Referring doctor, as printed. */
  doctorName: string
  date: string
  /** Test codes, in the same order as `tests`. */
  codes: string[]
  tests: LabOrderTest[]
  /** The lab bill's total; the bill has the same id and number (LB-0001). */
  total: Paise
  /** Sent to an outside lab (its name), or ''. */
  outsideLab: string
  status: LabStatus
  /** Has an HIV test: only the owner and doctors see the results. */
  confidential: boolean
  /** Informed consent recorded for confidential tests. */
  consent: boolean
  collectedAt?: Timestamp
  collectedByName?: string
  enteredAt?: Timestamp
  enteredByName?: string
  verifiedAt?: Timestamp
  verifiedByName?: string
  givenAt?: Timestamp
  /** Why results were changed after verifying. */
  amendReason?: string
  cancelReason?: string
  createdAt: Timestamp
  createdBy: string
  createdByName: string
  updatedAt: Timestamp
}

/** The range that applies to this patient: their sex's range first, then the general one. */
export function rangeFor(p: LabParam, sex: Sex): RefRange | undefined {
  if (p.kind !== 'number' || !p.ranges?.length) return undefined
  return p.ranges.find((r) => r.sex && r.sex === sex) ?? p.ranges.find((r) => !r.sex)
}

const fmt = (n: number) => n.toLocaleString('en-IN', { maximumFractionDigits: 3 })

/** "13 – 17", "< 200", "> 40", or the test's own wording. */
export function rangeLabel(p: LabParam, sex: Sex): string {
  if (p.rangeText && p.kind !== 'number') return p.rangeText
  const r = rangeFor(p, sex)
  if (!r) {
    if (p.kind === 'number' && p.ranges?.some((x) => x.sex)) {
      return p.ranges
        .filter((x) => x.sex)
        .map((x) => `${x.sex === 'male' ? 'M' : 'F'}: ${rangeOnly(x)}`)
        .join(' · ')
    }
    return p.rangeText ?? (p.kind === 'choice' && p.abnormal?.length ? p.choices!.filter((c) => !p.abnormal!.includes(c)).join(' / ') : '')
  }
  return rangeOnly(r)
}

function rangeOnly(r: RefRange): string {
  if (r.low !== undefined && r.high !== undefined) return `${fmt(r.low)} – ${fmt(r.high)}`
  if (r.high !== undefined) return `< ${fmt(r.high)}`
  if (r.low !== undefined) return `> ${fmt(r.low)}`
  return ''
}

/** "4,500", "4500", "12.5" → number; anything else → null. */
export function parseResult(v: string): number | null {
  const clean = v.replace(/,/g, '').trim()
  if (!/^-?\d+(\.\d+)?$/.test(clean)) return null
  return Number(clean)
}

export type Flag = 'H' | 'L' | 'A' | null

/** High, low or abnormal for this patient; null when normal, unknown or not entered. */
export function flagFor(p: LabParam, value: string | undefined, sex: Sex): Flag {
  if (!value) return null
  if (p.kind === 'choice') return p.abnormal?.includes(value) ? 'A' : null
  if (p.kind !== 'number') return null
  const n = parseResult(value)
  const r = rangeFor(p, sex)
  if (n === null || !r) return null
  if (r.low !== undefined && n < r.low) return 'L'
  if (r.high !== undefined && n > r.high) return 'H'
  return null
}

export function isCritical(p: LabParam, value: string | undefined): boolean {
  if (p.kind !== 'number' || !value) return false
  const n = parseResult(value)
  if (n === null) return false
  return (p.critLow !== undefined && n < p.critLow) || (p.critHigh !== undefined && n > p.critHigh)
}

export const FLAG_LABEL: Record<Exclude<Flag, null>, string> = { H: 'High', L: 'Low', A: 'Abnormal' }

const resultKey = (code: string, key: string) => `${code}.${key}`

/** Every parameter filled in correctly? Errors keyed "code.param". */
export function validateResults(tests: Pick<LabOrderTest, 'code' | 'params'>[], results: Results): Record<string, string> {
  const errors: Record<string, string> = {}
  for (const t of tests) {
    for (const p of t.params) {
      const v = (results[t.code]?.[p.key] ?? '').trim()
      const k = resultKey(t.code, p.key)
      if (!v) errors[k] = 'Enter the result'
      else if (p.kind === 'number' && parseResult(v) === null) errors[k] = 'Enter a number, like 12.5'
      else if (p.kind === 'number' && parseResult(v)! < 0) errors[k] = 'Cannot be below zero'
      else if (p.kind === 'choice' && !p.choices?.includes(v)) errors[k] = 'Choose one'
      else if (v.length > 200) errors[k] = 'Keep it under 200 letters'
    }
  }
  return errors
}

/** Results with the usual text values filled in, for a new entry. */
export function startingResults(tests: Pick<LabOrderTest, 'code' | 'params'>[], results: Results): Results {
  const out: Results = {}
  for (const t of tests) {
    out[t.code] = { ...Object.fromEntries(t.params.filter((p) => p.usual).map((p) => [p.key, p.usual!])), ...(results[t.code] ?? {}) }
  }
  return out
}

/** "2 of 3 ready" style progress for the doctor's screen. */
export function orderProgress(o: Pick<LabOrder, 'status'>): 'waiting' | 'ready' | 'done' | 'cancelled' {
  if (o.status === 'cancelled') return 'cancelled'
  if (o.status === 'verified' || o.status === 'given') return 'done'
  if (o.status === 'ready') return 'ready'
  return 'waiting'
}

/** The tests to order: offered tests by code, in the order picked. */
export function orderTests(offered: OfferedTest[], codes: string[]): LabOrderTest[] {
  return codes
    .map((c) => offered.find((t) => t.code === c))
    .filter((t): t is OfferedTest => !!t)
    .map((t) => ({ code: t.code, name: t.name, price: t.price, sample: t.sample, params: t.params }))
}

export function needsConsent(codes: string[]): boolean {
  return codes.some((c) => LAB_CATALOG.find((t) => t.code === c)?.confidential)
}

/** Plain-text report for WhatsApp. */
export function labReportText(
  clinicName: string,
  o: Pick<LabOrder, 'orderNo' | 'patientName' | 'patientAge' | 'patientSex' | 'date' | 'tests' | 'verifiedByName'>,
  results: Results,
  comment = '',
): string {
  const lines = [
    `*${clinicName}*`,
    `Lab report ${o.orderNo} · ${o.date}`,
    `${o.patientName}${o.patientAge ? ` · ${o.patientAge}` : ''}`,
    '',
  ]
  for (const t of o.tests) {
    lines.push(`*${t.name}*`)
    for (const p of t.params) {
      const v = results[t.code]?.[p.key] ?? ''
      const f = flagFor(p, v, o.patientSex)
      const range = rangeLabel(p, o.patientSex)
      lines.push(
        `${t.params.length > 1 ? p.name + ': ' : ''}${v}${p.unit ? ' ' + p.unit : ''}${f ? ` (${FLAG_LABEL[f]})` : ''}${range ? ` [${range}]` : ''}`,
      )
    }
    lines.push('')
  }
  if (comment) lines.push(`Note: ${comment}`)
  if (o.verifiedByName) lines.push(`Verified by ${o.verifiedByName}`)
  return lines.join('\n').trim()
}
