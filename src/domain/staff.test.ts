import { describe, expect, it } from 'vitest'
import {
  dayKey,
  dayStatus,
  daysInMonth,
  employedOn,
  EMPTY_EMPLOYEE,
  monthSummary,
  payFor,
  salaryDueDate,
  summaryText,
  validateEmployee,
  validatePay,
  advanceOutstanding,
  buildPayslip,
  payslipText,
  type DayCode,
} from './staff'

const TODAY = '2026-12-24'
// December 2026 starts on a Tuesday; Sundays are 6, 13, 20, 27.
const nurse = { weeklyOff: 0, joinedOn: '2025-04-01', leftOn: '' }

describe('validateEmployee', () => {
  it('accepts a staff member without a phone or joining date', () => {
    const r = validateEmployee({ ...EMPTY_EMPLOYEE, name: '  Selvi   R ', job: 'nurse' }, TODAY)
    expect(r.input).toMatchObject({ name: 'Selvi R', job: 'nurse', phone: '', joinedOn: '', weeklyOff: 0, jobNote: '' })
  })
  it('needs a name and a job, and the job written out for Other', () => {
    expect(validateEmployee(EMPTY_EMPLOYEE, TODAY).errors).toMatchObject({ name: 'Enter the name', job: 'Choose the job' })
    expect(validateEmployee({ ...EMPTY_EMPLOYEE, name: 'Ravi', job: 'other' }, TODAY).errors.jobNote).toBe('Write the job')
  })
  it('checks the phone and the joining date', () => {
    const f = { ...EMPTY_EMPLOYEE, name: 'Ravi', job: 'helper' as const }
    expect(validateEmployee({ ...f, phone: '12345' }, TODAY).errors.phone).toBeTruthy()
    expect(validateEmployee({ ...f, phone: '+91 98765 43210' }, TODAY).input?.phone).toBe('9876543210')
    expect(validateEmployee({ ...f, joinedOn: '2027-01-01' }, TODAY).errors.joinedOn).toBe('Joining date cannot be in the future')
    expect(validateEmployee({ ...f, joinedOn: '2026-02-30' }, TODAY).errors.joinedOn).toBe('Choose the joining date')
    expect(validateEmployee({ ...f, weeklyOff: '-1' }, TODAY).input?.weeklyOff).toBe(-1)
  })
})

describe('attendance', () => {
  it('day keys and month lengths', () => {
    expect(dayKey('2026-12-05')).toBe('d5')
    expect(daysInMonth('2026-02')).toBe(28)
    expect(daysInMonth('2028-02')).toBe(29)
  })
  it('counts unmarked days as present, the weekly off as off, and a mark wins', () => {
    expect(dayStatus(nurse, '2026-12-07', undefined, false)).toEqual({ code: 'P', marked: false, checkedIn: false })
    expect(dayStatus(nurse, '2026-12-06', undefined, false).code).toBe('O')
    expect(dayStatus(nurse, '2026-12-06', undefined, true).code).toBe('P') // came in on the weekly off
    expect(dayStatus(nurse, '2026-12-07', { d7: 'A' }, true)).toEqual({ code: 'A', marked: true, checkedIn: true })
  })
  it('only counts days the person worked here', () => {
    expect(employedOn({ joinedOn: '2026-12-10', leftOn: '' }, '2026-12-09')).toBe(false)
    expect(employedOn({ joinedOn: '', leftOn: '2026-12-15' }, '2026-12-16')).toBe(false)
    const s = monthSummary({ weeklyOff: 0, joinedOn: '2026-12-10', leftOn: '2026-12-15' }, '2026-12', undefined)
    expect(s.employedDays).toBe(6)
    expect(s.counts).toMatchObject({ P: 5, O: 1 }) // 13th is a Sunday
  })
  it('sums a month with marks, check-ins and unmarked days', () => {
    const marks: Record<string, DayCode> = { d1: 'A', d2: 'H', d3: 'L', d25: 'X' }
    const s = monthSummary(nurse, '2026-12', marks, new Set(['2026-12-04']))
    expect(s.employedDays).toBe(31)
    expect(s.counts).toEqual({ P: 23, A: 1, H: 1, L: 1, O: 4, X: 1 })
    expect(s.unmarked).toBe(22) // 23 present, one of them by check-in
    expect(summaryText(s)).toBe('Present 23 · Absent 1 · Half day 1 · Paid leave 1 · Weekly off 4 · Holiday 1')
  })
  it('stops at the given day', () => {
    expect(monthSummary(nurse, '2026-12', undefined, new Set(), '2026-12-07').employedDays).toBe(7)
  })
})

describe('pay', () => {
  const monthly = { payType: 'monthly' as const, amount: 15500_00, freeLeaves: 1 }
  const full = (counts: Partial<Record<DayCode, number>>) => ({
    employedDays: 31,
    unmarked: 0,
    counts: { P: 0, A: 0, H: 0, L: 0, O: 0, X: 0, ...counts },
  })

  it('pays the full salary when absences are within the free leave', () => {
    expect(payFor(monthly, '2026-12', full({ P: 26, A: 1, O: 4 }))).toEqual({
      payableDays: 31,
      unpaidDays: 0,
      base: 15500_00,
      cut: 0,
      gross: 15500_00,
    })
  })
  it('cuts absences beyond the free leave by calendar days (half day = ½)', () => {
    // 2 absences + 1 half day = 2.5 away, 1 free → 1.5 unpaid; 15500/31 = 500 a day → cut 750
    const w = payFor(monthly, '2026-12', full({ P: 24, A: 2, H: 1, O: 4 }))
    expect(w).toEqual({ payableDays: 29.5, unpaidDays: 1.5, base: 15500_00, cut: 750_00, gross: 14750_00 })
  })
  it('pays a part month to someone who joined mid-month', () => {
    const w = payFor({ ...monthly, freeLeaves: 0 }, '2026-12', {
      employedDays: 10,
      unmarked: 0,
      counts: { P: 9, A: 0, H: 0, L: 0, O: 1, X: 0 },
    })
    expect(w.gross).toBe(5000_00)
    expect(w.cut).toBe(0)
  })
  it('never goes below zero', () => {
    expect(payFor({ ...monthly, freeLeaves: 0 }, '2026-12', full({ A: 31 })).gross).toBe(0)
  })
  it('daily wage pays present, half, paid leave and holidays, not weekly offs or absences', () => {
    const w = payFor({ payType: 'daily', amount: 600_00, freeLeaves: 0 }, '2026-12', full({ P: 20, H: 2, L: 1, X: 1, O: 4, A: 3 }))
    expect(w.payableDays).toBe(23)
    expect(w.gross).toBe(13800_00)
  })
  it('rounds to whole rupees', () => {
    // 10000/31 × 30 = 9677.42 → 9677
    expect(payFor({ payType: 'monthly', amount: 10000_00, freeLeaves: 0 }, '2026-12', full({ P: 26, A: 1, O: 4 })).gross).toBe(9677_00)
  })
})

describe('validatePay', () => {
  it('accepts whole rupees and half-day free leave', () => {
    expect(validatePay({ payType: 'monthly', amount: '12,000', freeLeaves: '1.5' }).terms).toEqual({
      payType: 'monthly',
      amount: 12000_00,
      freeLeaves: 1.5,
    })
    expect(validatePay({ payType: 'daily', amount: '600', freeLeaves: '' }).terms).toEqual({
      payType: 'daily',
      amount: 600_00,
      freeLeaves: 0,
    })
  })
  it('refuses empty, paise, zero, huge amounts and odd leave', () => {
    expect(validatePay({ payType: 'monthly', amount: '', freeLeaves: '0' }).errors.amount).toBe('Enter the monthly salary')
    expect(validatePay({ payType: 'monthly', amount: '1200.50', freeLeaves: '0' }).errors.amount).toBeTruthy()
    expect(validatePay({ payType: 'monthly', amount: '0', freeLeaves: '0' }).errors.amount).toBeTruthy()
    expect(validatePay({ payType: 'daily', amount: '60000', freeLeaves: '0' }).errors.amount).toBe('Check the amount')
    expect(validatePay({ payType: 'monthly', amount: '9000', freeLeaves: '1.3' }).errors.freeLeaves).toBeTruthy()
    expect(validatePay({ payType: 'monthly', amount: '9000', freeLeaves: '11' }).errors.freeLeaves).toBeTruthy()
  })
})

it('salary for a month is due by the 7th of the next month', () => {
  expect(salaryDueDate('2026-12')).toBe('2027-01-07')
})

describe('payslips', () => {
  const e = { id: 'e1', name: 'Selvi', job: 'nurse' as const, jobNote: '', uid: '' }
  const terms = { payType: 'monthly' as const, amount: 15500_00, freeLeaves: 1 }
  const s = { employedDays: 31, unmarked: 3, counts: { P: 24, A: 2, H: 1, L: 0, O: 4, X: 0 } }
  const extras = { bonus: '', advanceRecovered: '', otherDeduction: '', deductionNote: '', mode: 'cash' as const, paidOn: '2027-01-05' }

  it('net = earned + bonus − advance − other deductions', () => {
    const { draft } = buildPayslip(
      e,
      terms,
      '2026-12',
      s,
      { ...extras, bonus: '500', advanceRecovered: '2000', otherDeduction: '135', deductionNote: 'Professional tax' },
      3000_00,
      '2027-01-05',
    )
    expect(draft).toMatchObject({
      gross: 14750_00,
      bonus: 500_00,
      advanceRecovered: 2000_00,
      otherDeduction: 135_00,
      net: 13115_00,
      job: 'Nurse',
      deductionNote: 'Professional tax',
    })
  })
  it('refuses recovering more advance than given, a deduction without a reason, odd dates and negative pay', () => {
    expect(
      buildPayslip(e, terms, '2026-12', s, { ...extras, advanceRecovered: '4000' }, 3000_00, '2027-01-05').errors.advanceRecovered,
    ).toBe('Only 3000 is outstanding')
    expect(buildPayslip(e, terms, '2026-12', s, { ...extras, otherDeduction: '135' }, 0, '2027-01-05').errors.deductionNote).toBeTruthy()
    expect(buildPayslip(e, terms, '2026-12', s, { ...extras, paidOn: '2027-01-09' }, 0, '2027-01-05').errors.paidOn).toBe(
      'The date paid cannot be in the future',
    )
    expect(buildPayslip(e, terms, '2026-12', s, { ...extras, paidOn: '2026-11-30' }, 0, '2027-01-05').errors.paidOn).toBeTruthy()
    expect(buildPayslip(e, terms, '2026-12', s, { ...extras, bonus: '10.5' }, 0, '2027-01-05').errors.bonus).toBe('Enter whole rupees')
    expect(
      buildPayslip(e, terms, '2026-12', s, { ...extras, otherDeduction: '20000', deductionNote: 'Loan' }, 0, '2027-01-05').errors
        .otherDeduction,
    ).toBe('Deductions are more than the pay')
  })
  it('outstanding advance counts only payslips that still stand', () => {
    expect(
      advanceOutstanding(
        [{ amount: 2000_00 }, { amount: 1000_00 }],
        [
          { advanceRecovered: 1500_00, status: 'paid' },
          { advanceRecovered: 1000_00, status: 'cancelled' },
        ],
      ),
    ).toBe(1500_00)
  })
  it('wage slip text for WhatsApp', () => {
    const { draft } = buildPayslip(e, terms, '2026-12', s, { ...extras, advanceRecovered: '2000' }, 2000_00, '2027-01-05')
    const text = payslipText({ ...draft!, id: 'x', expenseId: '', status: 'paid', createdByName: 'Dr. A' }, 'Sri Lakshmi Clinic')
    expect(text).toContain('Salary slip · December 2026')
    expect(text).toContain('Days paid: 29.5 of 31 (1.5 unpaid)')
    expect(text).toContain('Less advance: ₹2,000')
    expect(text).toContain('*Paid: ₹12,750* (CASH) on 2027-01-05')
  })
})
