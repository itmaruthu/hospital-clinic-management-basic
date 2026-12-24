import { describe, expect, it } from 'vitest'
import { bmi, bmiBand, bmiFromForm, EMPTY_VITALS, validateVitals, vitalsParts, vitalsToForm } from './vitals'

const f = (x: Partial<typeof EMPTY_VITALS>) => ({ ...EMPTY_VITALS, ...x })

describe('vitals', () => {
  it('accepts all blank (every reading is optional)', () => {
    expect(validateVitals(EMPTY_VITALS)).toEqual({ value: {}, errors: {} })
  })

  it('accepts sensible readings and rounds to one decimal', () => {
    expect(
      validateVitals(f({ temp: '98.64', bp: ' 120 / 80 ', sugar: '110', sugarKind: 'fasting', height: '165', weight: '62.55' })).value,
    ).toEqual({
      temp: 98.6,
      bpSys: 120,
      bpDia: 80,
      sugar: 110,
      sugarKind: 'fasting',
      height: 165,
      weight: 62.6,
    })
  })

  it('refuses wrong temperatures, and points out Celsius', () => {
    expect(validateVitals(f({ temp: 'hot' })).errors.temp).toBe('Enter a number, e.g. 98.6')
    expect(validateVitals(f({ temp: '37' })).errors.temp).toMatch(/°F/)
    expect(validateVitals(f({ temp: '89.9' })).errors.temp).toMatch(/Check/)
    expect(validateVitals(f({ temp: '110.1' })).errors.temp).toMatch(/Check/)
    expect(validateVitals(f({ temp: '-98' })).errors.temp).toBeDefined()
    // Edges are allowed.
    expect(validateVitals(f({ temp: '90' })).errors).toEqual({})
    expect(validateVitals(f({ temp: '110' })).errors).toEqual({})
  })

  it('refuses wrong BP', () => {
    expect(validateVitals(f({ bp: '120' })).errors.bp).toMatch(/top\/bottom/)
    expect(validateVitals(f({ bp: '120-80' })).errors.bp).toMatch(/top\/bottom/)
    expect(validateVitals(f({ bp: '80/120' })).errors.bp).toMatch(/bigger/)
    expect(validateVitals(f({ bp: '300/80' })).errors.bp).toBe('Check the BP')
    expect(validateVitals(f({ bp: '120/20' })).errors.bp).toBe('Check the BP')
  })

  it('refuses wrong sugar, height and weight', () => {
    expect(validateVitals(f({ sugar: '110.5' })).errors.sugar).toMatch(/whole number/)
    expect(validateVitals(f({ sugar: '900' })).errors.sugar).toMatch(/Check/)
    expect(validateVitals(f({ height: '5.6' })).errors.height).toMatch(/Check/)
    expect(validateVitals(f({ height: 'abc' })).errors.height).toMatch(/centimetres/)
    expect(validateVitals(f({ weight: '0' })).errors.weight).toMatch(/Check/)
    expect(validateVitals(f({ weight: '62,5' })).errors.weight).toMatch(/kilograms/)
  })

  it('keeps the sugar kind only with a sugar reading', () => {
    expect(validateVitals(f({ sugarKind: 'pp' })).value).toEqual({})
  })

  it('works out BMI and its adult band', () => {
    expect(bmi({ height: 165, weight: 70 })).toBe(25.7)
    expect(bmi({ height: 165 })).toBeNull()
    expect(bmiBand(18.4)).toBe('Underweight')
    expect(bmiBand(18.5)).toBe('Normal')
    expect(bmiBand(24.9)).toBe('Normal')
    expect(bmiBand(25)).toBe('Overweight')
    expect(bmiBand(30)).toBe('Obese')
    expect(bmiFromForm({ height: '170', weight: '' })).toBeNull()
    expect(bmiFromForm({ height: '5', weight: '60' })).toBeNull()
    expect(bmiFromForm({ height: '170', weight: '65' })).toBe(22.5)
  })

  it('writes a short line for the doctor, without the band for a child', () => {
    const v = { temp: 101.2, bpSys: 130, bpDia: 85, sugar: 140, sugarKind: 'random' as const, height: 165, weight: 70 }
    expect(vitalsParts(v)).toEqual([
      'Temp 101.2 °F',
      'BP 130/85',
      'Sugar 140 mg/dL (Random)',
      'Ht 165 cm',
      'Wt 70 kg',
      'BMI 25.7 (Overweight)',
    ])
    expect(vitalsParts({ height: 110, weight: 18 }, false)).toEqual(['Ht 110 cm', 'Wt 18 kg', 'BMI 14.9'])
    expect(validateVitals(vitalsToForm(v)).value).toEqual(v)
  })
})
