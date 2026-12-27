import { describe, expect, it } from 'vitest'
import { readyFlag, readySteps, setReadyFlag } from './setup'

const fresh = { upiId: '', feesChecked: false, staffCount: 0, hadToken: false }

describe('get your clinic ready', () => {
  it('a new clinic has every step to do, in order', () => {
    const steps = readySteps(fresh)
    expect(steps.map((s) => s.id)).toEqual(['upi', 'fees', 'doctor', 'staff', 'token'])
    expect(steps.every((s) => !s.done)).toBe(true)
  })
  it('ticks off what the clinic has done', () => {
    const steps = readySteps({ upiId: 'clinic@okaxis', doctorRegNo: 'TNMC 1', feesChecked: true, staffCount: 1, hadToken: true })
    expect(steps.every((s) => s.done)).toBe(true)
  })
  it('blank text does not count as done', () => {
    const steps = readySteps({ ...fresh, upiId: '  ', doctorRegNo: ' ' })
    expect(steps.find((s) => s.id === 'upi')!.done).toBe(false)
    expect(steps.find((s) => s.id === 'doctor')!.done).toBe(false)
  })
  it('remembers flags per clinic', () => {
    const m = new Map<string, string>()
    const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
    expect(readyFlag('c1', 'fees', store)).toBe(false)
    setReadyFlag('c1', 'fees', store)
    expect(readyFlag('c1', 'fees', store)).toBe(true)
    expect(readyFlag('c2', 'fees', store)).toBe(false)
  })
})
