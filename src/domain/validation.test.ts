import { SPECIALTIES, getSpecialty } from './specialties'
import type { ClinicProfile } from './types'
import { cleanClinicProfile, isValidUpiId, toE164India, validateClinicProfile } from './validation'

const valid: ClinicProfile = {
  name: 'Clinic',
  doctorName: 'Dr. A',
  specialty: 'dental',
  address: '',
  phone: '',
  upiId: '',
  sessionSplitHour: 14,
}

describe('validateClinicProfile', () => {
  it('accepts a minimal valid profile', () => {
    expect(validateClinicProfile(valid)).toEqual({})
  })

  it('requires clinic and doctor names', () => {
    const e = validateClinicProfile({ ...valid, name: '  ', doctorName: '' })
    expect(e.name).toBeTruthy()
    expect(e.doctorName).toBeTruthy()
  })

  it('checks optional phone and UPI ID only when filled', () => {
    const e = validateClinicProfile({ ...valid, phone: '12345', upiId: 'not-a-upi' })
    expect(e.phone).toBeTruthy()
    expect(e.upiId).toBeTruthy()
  })

  it('limits the session split hour to 10 AM – 6 PM', () => {
    expect(validateClinicProfile({ ...valid, sessionSplitHour: 9 }).sessionSplitHour).toBeTruthy()
    expect(validateClinicProfile({ ...valid, sessionSplitHour: 18 }).sessionSplitHour).toBeUndefined()
  })
})

describe('helpers', () => {
  it('validates UPI IDs', () => {
    expect(isValidUpiId('clinic.name@okaxis')).toBe(true)
    expect(isValidUpiId('9876543210@ybl')).toBe(true)
    expect(isValidUpiId('clinic@')).toBe(false)
  })

  it('converts Indian mobiles to +91 format', () => {
    expect(toE164India('98765 43210')).toBe('+919876543210')
    expect(toE164India('12345')).toBeNull()
  })

  it('trims fields and normalises the clinic phone', () => {
    const c = cleanClinicProfile({ ...valid, name: '  Clinic  ', phone: '+91 98765-43210' })
    expect(c.name).toBe('Clinic')
    expect(c.phone).toBe('9876543210')
  })
})

describe('specialties', () => {
  it('every specialty has a consultation fee and unique service names', () => {
    for (const s of SPECIALTIES) {
      const names = s.services.map((x) => x.name)
      expect(names).toContain('Consultation')
      expect(new Set(names).size).toBe(names.length)
    }
  })

  it('falls back to "Other" for unknown ids', () => {
    expect(getSpecialty('nope').id).toBe('other')
  })
})
