import { describe, expect, it } from 'vitest'
import {
  allTests,
  flagFor,
  isCritical,
  labReportText,
  needsConsent,
  offeredTests,
  orderTests,
  rangeLabel,
  startingResults,
  validateResults,
  type LabTestSetting,
} from './lab'
import { catalogTest, LAB_CATALOG } from './labCatalog'

const cbc = catalogTest('cbc')!
const hb = cbc.params.find((p) => p.key === 'hb')!
const rbc = cbc.params.find((p) => p.key === 'rbc')!
const tc = catalogTest('lipid')!.params[0]
const hdl = catalogTest('lipid')!.params[2]
const ns1 = catalogTest('dengue')!.params[0]

describe('catalogue', () => {
  it('has unique test codes and parameter keys, and choices for every choice result', () => {
    expect(new Set(LAB_CATALOG.map((t) => t.code)).size).toBe(LAB_CATALOG.length)
    for (const t of LAB_CATALOG) {
      expect(new Set(t.params.map((p) => p.key)).size).toBe(t.params.length)
      for (const p of t.params) if (p.kind === 'choice') expect(p.choices?.length).toBeGreaterThan(1)
      for (const p of t.params) for (const a of p.abnormal ?? []) expect(p.choices).toContain(a)
    }
  })
  it('marks HIV as confidential (consent needed)', () => {
    expect(needsConsent(['cbc', 'hiv'])).toBe(true)
    expect(needsConsent(['cbc'])).toBe(false)
  })
})

describe('flags and ranges', () => {
  it('uses the range for the patient’s sex, else the general one', () => {
    expect(flagFor(hb, '12.5', 'male')).toBe('L')
    expect(flagFor(hb, '12.5', 'female')).toBe(null)
    expect(flagFor(hb, '10.5', '')).toBe('L') // general 11–16
    expect(rangeLabel(hb, 'male')).toBe('13 – 17')
  })
  it('shows both ranges when the sex is not known and there is no general range', () => {
    expect(rangeLabel(rbc, '')).toBe('M: 4.5 – 5.5 · F: 3.8 – 4.8')
    expect(flagFor(rbc, '3', '')).toBe(null)
  })
  it('handles upper-only and lower-only limits', () => {
    expect(rangeLabel(tc, 'male')).toBe('< 200')
    expect(flagFor(tc, '240', 'male')).toBe('H')
    expect(flagFor(hdl, '45', 'female')).toBe('L')
    expect(rangeLabel(hdl, 'female')).toBe('> 50')
  })
  it('flags abnormal choices and critical values; numbers may have commas', () => {
    expect(flagFor(ns1, 'Positive', '')).toBe('A')
    expect(flagFor(ns1, 'Negative', '')).toBe(null)
    const plt = cbc.params.find((p) => p.key === 'plt')!
    expect(flagFor(plt, '1,20,000', '')).toBe('L')
    expect(isCritical(plt, '40000')).toBe(true)
    expect(isCritical(plt, '120000')).toBe(false)
    expect(flagFor(hb, 'abc', 'male')).toBe(null)
  })
})

describe('clinic test list', () => {
  const settings: LabTestSetting[] = [
    { code: 'cbc', price: 300_00, active: true, ranges: { hb: { low: 12, high: 16 } } },
    { code: 'esr', price: 0, active: true },
    { code: 'tsh', price: 400_00, active: false },
    {
      code: 'own-1',
      price: 150_00,
      active: true,
      custom: { name: 'Serum iron', sample: 'Blood', kind: 'number', unit: 'µg/dL', low: 60, high: 170 },
    },
  ]
  it('offers only active tests with a price, with the clinic’s own ranges', () => {
    const offered = offeredTests(settings)
    expect(offered.map((t) => t.code)).toEqual(['cbc', 'own-1'])
    const ownHb = offered[0].params.find((p) => p.key === 'hb')!
    expect(rangeLabel(ownHb, 'male')).toBe('12 – 16')
    expect(flagFor(offered[1].params[0], '50', '')).toBe('L')
  })
  it('lists every built-in test for setting up, plus own tests', () => {
    expect(allTests(settings).length).toBe(LAB_CATALOG.length + 1)
  })
})

describe('results', () => {
  const tests = orderTests(
    offeredTests([
      { code: 'dengue', price: 600_00, active: true },
      { code: 'urine', price: 100_00, active: true },
    ]),
    ['dengue', 'urine'],
  )
  it('needs every result, numbers as numbers, and a listed choice', () => {
    const errors = validateResults(tests, { dengue: { ns1: 'Positive', igm: 'Maybe' }, urine: { ph: 'six' } })
    expect(errors['dengue.igm']).toBe('Choose one')
    expect(errors['dengue.igg']).toBe('Enter the result')
    expect(errors['urine.ph']).toBe('Enter a number, like 12.5')
    expect(errors['dengue.ns1']).toBeUndefined()
  })
  it('fills the usual text values to start with', () => {
    const start = startingResults(tests, {})
    expect(start.urine.colour).toBe('Pale yellow')
    expect(start.urine.rbc).toBe('Nil')
    expect(start.dengue).toEqual({})
  })
  it('report text marks flags and ranges', () => {
    const text = labReportText(
      'Sri Lakshmi Clinic',
      {
        orderNo: 'LAB-0001',
        patientName: 'Ravi',
        patientAge: '45 y',
        patientSex: 'male',
        date: '2026-12-24',
        tests: tests.slice(0, 1),
        verifiedByName: 'Dr. Priya',
      },
      { dengue: { ns1: 'Positive', igm: 'Negative', igg: 'Negative' } },
    )
    expect(text).toContain('NS1 antigen: Positive (Abnormal) [Negative]')
    expect(text).toContain('Verified by Dr. Priya')
  })
})
