import { Timestamp } from 'firebase/firestore'
import type { Bill, Payment } from './billing'
import type { Expense } from './expenses'
import { buildReport, dayRowsCsv, entryRowsCsv, periodLabel, presetRange, shareText, toCsv } from './reports'
import type { Visit } from './visits'

const visit = (date: string, session: Visit['session'], status: Visit['status'] = 'done') => ({ date, session, status }) as Visit
const bill = (id: string, date: string, kind: Bill['kind'], total: number, paid: number, status: Bill['status'] = 'active') =>
  ({ id, date, kind, total, paid, status, discount: 0, billNo: `B-${id}`, patientName: 'Ravi' }) as Bill
const pay = (billId: string, date: string, kind: Payment['billKind'], amount: number, mode: Payment['mode'], status: Payment['status'] = 'active') =>
  ({ billId, date, billKind: kind, amount, mode, status, session: 'morning', billNo: 'B-0001', patientName: 'Ravi', createdAt: Timestamp.fromMillis(Date.UTC(2026, 11, 21, 5, 0)) }) as Payment
const exp = (date: string, amount: number, mode: Expense['mode'], status: Expense['status'] = 'active') =>
  ({ date, amount, mode, status, category: 'supplies', paidTo: 'Medplus', note: '', createdAt: Timestamp.fromMillis(Date.UTC(2026, 11, 21, 6, 0)) }) as Expense

const input = {
  from: '2026-12-20',
  to: '2026-12-21',
  visits: [visit('2026-12-20', 'morning'), visit('2026-12-21', 'morning'), visit('2026-12-21', 'evening'), visit('2026-12-21', 'evening', 'cancelled')],
  bills: [
    bill('b1', '2026-12-20', 'op', 30000, 10000), // part paid on the 20th, rest on the 21st
    bill('b2', '2026-12-21', 'pharmacy', 48000, 48000),
    bill('b3', '2026-12-21', 'op', 20000, 0), // pay later
    bill('b4', '2026-12-21', 'op', 9900, 0, 'cancelled'),
  ],
  payments: [
    pay('b1', '2026-12-20', 'op', 10000, 'cash'),
    pay('b1', '2026-12-21', 'op', 20000, 'upi'),
    pay('b2', '2026-12-21', 'pharmacy', 48000, 'cash'),
    pay('old', '2026-12-21', 'op', 5000, 'cash'), // a bill from before the period
    pay('b2', '2026-12-21', 'pharmacy', 999, 'cash', 'cancelled'),
  ],
  expenses: [exp('2026-12-21', 45000, 'cash'), exp('2026-12-21', 100000, 'upi'), exp('2026-12-21', 777, 'cash', 'cancelled')],
}

describe('buildReport', () => {
  const r = buildReport(input)

  it('totals the period', () => {
    const t = r.totals
    expect(t.patients).toBe(3)
    expect(t.opBilled).toBe(50000)
    expect(t.pharmacyBilled).toBe(48000)
    expect(t.op.total).toBe(35000)
    expect(t.pharmacy).toEqual({ cash: 48000, upi: 0, card: 0, other: 0, total: 48000 })
    expect(t.collected.total).toBe(83000)
    expect(t.duesCollected).toBe(25000) // ₹200 on b1 a day later + ₹50 on an older bill
    expect(t.expenses.total).toBe(145000)
    expect(t.net).toBe(83000 - 145000)
    expect(t.cashInHand).toBe(10000 + 48000 + 5000 - 45000)
    expect(t.stillDue).toBe(20000 + 20000) // b1 (as stored) + b3
  })

  it('splits by day and session', () => {
    expect(r.days.map((d) => d.date)).toEqual(['2026-12-20', '2026-12-21'])
    const [d20, d21] = r.days
    expect(d20.collected.total).toBe(10000)
    expect(d20.duesCollected).toBe(0)
    expect(d21.patientsBySession).toEqual({ morning: 1, evening: 1 })
    expect(d21.duesCollected).toBe(25000)
  })

  it('includes quiet days', () => {
    expect(buildReport({ ...input, from: '2026-12-19', to: '2026-12-21' }).days[0]).toMatchObject({ date: '2026-12-19', patients: 0, net: 0 })
  })
})

describe('sharing and export', () => {
  const day = buildReport({ ...input, from: '2026-12-21', to: '2026-12-21' })

  it('writes a WhatsApp day close', () => {
    const text = shareText('Sri Lakshmi Clinic', day, true)
    expect(text).toContain('*Sri Lakshmi Clinic*')
    expect(text).toContain('Day close: Mon, 21 Dec 2026')
    expect(text).toContain('Patients: 2 (Morning 1 · Evening 1)')
    expect(text).toContain('OP collected: ₹250 (Cash ₹50 · UPI ₹200)')
    expect(text).toContain('Pharmacy collected: ₹480 (Cash)')
    expect(text).toContain('*Total collected: ₹730*')
    expect(text).toContain('*Net: -₹720*')
    expect(shareText('X', day, false)).not.toContain('Expenses')
  })

  it('builds spreadsheet rows', () => {
    const rows = dayRowsCsv(day)
    expect(rows[0][0]).toBe('Date')
    expect(rows.at(-1)!.slice(0, 2)).toEqual(['Total', '2'])
    const entries = entryRowsCsv(input.payments, input.expenses, '2026-12-21', '2026-12-21')
    expect(entries).toHaveLength(1 + 4 + 3)
    expect(entries.find((e) => e[3] === 'Expense: Supplies (gloves, syringes, cotton)')![7]).toBe('-450.00')
  })

  it('makes CSV that Excel reads safely', () => {
    const csv = toCsv([['Name', 'Amount'], ['Ravi, Jr', '-450.00'], ['=HYPERLINK("x")', '1']])
    expect(csv.startsWith('\uFEFF')).toBe(true)
    expect(csv).toContain('"Ravi, Jr",-450.00')
    expect(csv).toContain(`"'=HYPERLINK(""x"")",1`)
  })
})

describe('periodLabel', () => {
  it('keeps period titles short', () => {
    expect(periodLabel('2026-12-21', '2026-12-21')).toBe('Mon, 21 Dec 2026')
    expect(periodLabel('2026-12-01', '2026-12-21')).toBe('1 – 21 Dec 2026')
    expect(periodLabel('2026-11-25', '2026-12-21')).toBe('25 Nov – 21 Dec 2026')
    expect(periodLabel('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 – 3 Jan 2027')
  })
})

describe('presetRange', () => {
  it('works out common periods', () => {
    expect(presetRange('week', '2026-12-23')).toEqual({ from: '2026-12-21', to: '2026-12-23' }) // Wed → Mon
    expect(presetRange('week', '2026-12-21')).toEqual({ from: '2026-12-21', to: '2026-12-21' })
    expect(presetRange('month', '2026-12-21')).toEqual({ from: '2026-12-01', to: '2026-12-21' })
    expect(presetRange('lastMonth', '2027-01-05')).toEqual({ from: '2026-12-01', to: '2026-12-31' })
    expect(presetRange('yesterday', '2027-01-01')).toEqual({ from: '2026-12-31', to: '2026-12-31' })
  })

  it('lists discounts with their reasons for the owner', () => {
    const r = buildReport({
      ...input,
      bills: [
        ...input.bills,
        { ...bill('b5', '2026-12-21', 'op', 15000, 15000), discount: 5000, discountReason: 'Staff family' },
        { ...bill('b6', '2026-12-21', 'op', 0, 0, 'cancelled'), discount: 20000, discountReason: 'Cancelled' },
      ],
    })
    expect(r.totals.discounts).toBe(5000)
    expect(r.discountLines).toEqual([{ billNo: 'B-b5', date: '2026-12-21', patientName: 'Ravi', amount: 5000, reason: 'Staff family' }])
    expect(shareText('Clinic', r, true)).toContain('Discounts given: ₹50')
  })
})

describe('patients seen without a bill', () => {
  const v = (id: string, token: number, status: Visit['status'], extra: Partial<Visit> = {}) =>
    ({ id, token, status, date: '2026-12-21', session: 'morning', patientName: `P${token}`, patientCode: `P-000${token}`, ...extra }) as Visit
  const opBill = (visitId: string, status: Bill['status'] = 'active') =>
    ({ id: `b-${visitId}`, visitId, kind: 'op', status, date: '2026-12-21', total: 20000, paid: 20000, discount: 0 }) as Bill
  const r = buildReport({
    from: '2026-12-21',
    to: '2026-12-21',
    visits: [
      v('v1', 1, 'done'), // billed
      v('v2', 2, 'done'), // seen, not billed
      v('v3', 3, 'done', { noCharge: 'Free review visit', noChargeByName: 'Anitha' }),
      v('v4', 4, 'waiting'), // not seen yet
      v('v5', 5, 'done'), // its bill was cancelled
      v('v6', 6, 'cancelled'),
    ],
    bills: [opBill('v1'), opBill('v5', 'cancelled')],
    payments: [],
    expenses: [],
  })
  it('counts and lists them, leaving out billed, free, waiting and cancelled tokens', () => {
    expect(r.totals.notBilled).toBe(2)
    expect(r.notBilledLines.map((l) => l.token)).toEqual([2, 5])
    expect(r.days[0].notBilled).toBe(2)
  })
  it('lists free visits with the reason and who', () => {
    expect(r.noChargeLines).toEqual([expect.objectContaining({ token: 3, reason: 'Free review visit', byName: 'Anitha' })])
  })
  it('says so in the WhatsApp day close', () => {
    const t = shareText('Clinic', r, true)
    expect(t).toContain('Seen without a bill: 2')
    expect(t).toContain('No charge: 1')
  })
})
