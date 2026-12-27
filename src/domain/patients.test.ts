import {
  sameName,
  sameNameOnNumber,
  ageFromDob,
  dobFromAge,
  formatAge,
  formatPatientCode,
  parseSearch,
  patientKeywords,
  validatePatient,
  EMPTY_PATIENT,
} from './patients'

const today = new Date(2026, 11, 20) // 20 Dec 2026

describe('age', () => {
  it('stores age as an approximate date of birth', () => {
    expect(dobFromAge('34', '', today)).toBe('1992-12-01')
    expect(dobFromAge('1', '3', today)).toBe('2025-09-01')
    expect(dobFromAge('', '8', today)).toBe('2026-04-01')
    expect(dobFromAge('', '', today)).toBeNull()
  })

  it('round-trips and keeps counting as time passes', () => {
    const dob = dobFromAge('34', '', today)!
    expect(ageFromDob(dob, today)).toEqual({ years: 34, months: 0 })
    expect(ageFromDob(dob, new Date(2027, 11, 20))).toEqual({ years: 35, months: 0 })
  })

  it('formats ages for adults, toddlers and infants', () => {
    expect(formatAge('1992-12-01', today)).toBe('34 y')
    expect(formatAge('2025-09-01', today)).toBe('1 y 3 m')
    expect(formatAge('2026-04-01', today)).toBe('8 m')
    expect(formatAge(null, today)).toBe('')
  })
})

describe('validatePatient', () => {
  it('needs a name and a mobile number', () => {
    expect(validatePatient({ ...EMPTY_PATIENT, name: 'Ravi', phone: '9876543210' })).toEqual({})
    const e = validatePatient(EMPTY_PATIENT)
    expect(e.name).toBeTruthy()
    expect(e.phone).toMatch(/Enter the mobile number/)
    expect(validatePatient({ ...EMPTY_PATIENT, name: 'Ravi', phone: '98765' }).phone).toBe('Enter a 10-digit mobile number')
  })

  it('checks phone, age and months when given', () => {
    const e = validatePatient({ ...EMPTY_PATIENT, name: 'A', phone: '123', ageYears: '200', ageMonths: '14' })
    expect(e.phone).toBeTruthy()
    expect(e.ageYears).toBeTruthy()
    expect(e.ageMonths).toBeTruthy()
  })
})

describe('search keywords', () => {
  const kw = patientKeywords('Lakshmi Devi', '9876543210', 'P-0042')

  it('covers name-word prefixes, phone prefixes, last 4 digits and code', () => {
    expect(kw).toEqual(expect.arrayContaining(['l', 'lak', 'lakshmi', 'd', 'devi', '987', '9876543210', '#3210', 'p-0042']))
  })

  it('stays small enough to store on every patient', () => {
    expect(kw.length).toBeLessThan(40)
  })
})

describe('parseSearch', () => {
  it('searches names by their longest word and checks the rest', () => {
    expect(parseSearch('lak devi')).toEqual({ kind: 'keyword', keyword: 'devi', mustMatch: ['lak'] })
    expect(parseSearch('Ravi')).toEqual({ kind: 'keyword', keyword: 'ravi', mustMatch: [] })
  })

  it('searches phone prefixes, full numbers with +91, and last 4 digits', () => {
    expect(parseSearch('98765')).toEqual({ kind: 'keyword', keyword: '98765', mustMatch: [] })
    expect(parseSearch('+91 98765 43210')).toEqual({ kind: 'keyword', keyword: '9876543210', mustMatch: [] })
    expect(parseSearch('3210')).toEqual({ kind: 'keyword', keyword: '#3210', mustMatch: [] })
  })

  it('searches patient codes', () => {
    expect(parseSearch('p42')).toEqual({ kind: 'keyword', keyword: 'p-0042', mustMatch: [] })
    expect(parseSearch('P-0042')).toEqual({ kind: 'keyword', keyword: 'p-0042', mustMatch: [] })
  })

  it('ignores empty or too-short input', () => {
    expect(parseSearch('  ')).toEqual({ kind: 'none' })
    expect(parseSearch('98')).toEqual({ kind: 'none' })
  })
})

describe('formatPatientCode', () => {
  it('pads to 4 digits and grows beyond', () => {
    expect(formatPatientCode(7)).toBe('P-0007')
    expect(formatPatientCode(12345)).toBe('P-12345')
  })
})

describe('sameName', () => {
  it('ignores case, dots, spaces and word order', () => {
    expect(sameName('Lakshmi Devi', 'lakshmi  devi')).toBe(true)
    expect(sameName('R. Lakshmi', 'Lakshmi R')).toBe(true)
    expect(sameName('Lakshmi Devi.', 'LAKSHMI DEVI')).toBe(true)
  })
  it('tells different people apart', () => {
    expect(sameName('Lakshmi Devi', 'Lakshmi')).toBe(false)
    expect(sameName('Ravi Kumar', 'Ravi Kumaran')).toBe(false)
    expect(sameName('', '')).toBe(false)
  })
  it('finds the matching family member', () => {
    const family = [
      { id: 'a', name: 'Ravi Kumar' },
      { id: 'b', name: 'Lakshmi Devi' },
    ]
    expect(sameNameOnNumber(family, 'lakshmi devi')?.id).toBe('b')
    expect(sameNameOnNumber(family, 'Meena')).toBeUndefined()
  })
})
