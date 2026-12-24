import type { Bill, Payment } from './billing'
import type { Expense } from './expenses'
import { billsRegisterCsv, buildProfit, change, medicineProfit, periodNet, previousPeriod } from './profit'
import { buildReport } from './reports'

const bill = (o: Partial<Bill>): Bill =>
  ({ id: 'b1', billNo: 'B-0001', kind: 'op', visitId: null, patientId: 'p', patientName: 'Asha', patientCode: 'P-0001', date: '2026-12-02', session: 'morning',
    items: [], subtotal: 0, discount: 0, total: 0, paid: 0, open: false, lastPaymentId: null, status: 'active', ...o }) as Bill
const pay = (o: Partial<Payment>): Payment =>
  ({ id: 'x', billId: 'b1', billNo: 'B-0001', billKind: 'op', patientName: 'Asha', amount: 0, mode: 'cash', date: '2026-12-02', session: 'morning', status: 'active', ...o }) as Payment
const exp = (o: Partial<Expense>): Expense =>
  ({ id: 'e', date: '2026-12-03', category: 'rent', amount: 0, mode: 'cash', paidTo: '', note: '', status: 'active', ...o }) as Expense

describe('profit report', () => {
  const bills = [
    bill({ id: 'b1', items: [{ serviceId: null, name: 'Consultation', qty: 1, price: 30000, amount: 30000 }], subtotal: 30000, total: 30000, paid: 30000 }),
    bill({ id: 'b2', billNo: 'B-0002', items: [{ serviceId: null, name: 'consultation', qty: 1, price: 30000, amount: 30000 }, { serviceId: null, name: 'Injection', qty: 2, price: 5000, amount: 10000 }], subtotal: 40000, total: 40000, paid: 20000 }),
    bill({ id: 'b3', billNo: 'PH-0001', kind: 'pharmacy', items: [{ serviceId: null, name: 'Medicines', qty: 1, price: 25000, amount: 25000 }], subtotal: 25000, total: 25000, paid: 25000 }),
    bill({ id: 'b4', billNo: 'B-0003', status: 'cancelled', items: [{ serviceId: null, name: 'Dressing', qty: 1, price: 9000, amount: 9000 }], cancelReason: 'Wrong patient' }),
  ]
  const payments = [
    pay({ id: 'p1', billId: 'b1', amount: 30000 }),
    pay({ id: 'p2', billId: 'b2', amount: 20000, mode: 'upi' }),
    pay({ id: 'p3', billId: 'b3', billKind: 'pharmacy', amount: 25000 }),
  ]
  const expenses = [exp({ id: 'e1', category: 'rent', amount: 40000 }), exp({ id: 'e2', category: 'salary', amount: 20000 }), exp({ id: 'e3', category: 'rent', amount: 99999, status: 'cancelled' })]
  const report = buildReport({ from: '2026-12-01', to: '2026-12-31', visits: [], bills, payments, expenses })

  it('splits money in and out and finds what earned the most', () => {
    const p = buildProfit(report, bills, expenses)
    expect(p.income).toEqual({ op: 50000, pharmacy: 25000, total: 75000 })
    expect(p.expenses.map((e) => [e.label, e.amount])).toEqual([
      ['Rent', 40000],
      ['Salary', 20000],
    ])
    expect(p.profit).toBe(15000)
    expect(p.margin).toBe(20)
    expect(p.earners[0]).toEqual({ name: 'Consultation', kind: 'op', qty: 2, amount: 60000 })
    expect(p.earners.find((e) => e.name === 'Dressing')).toBeUndefined()
  })

  it('compares with the period before', () => {
    expect(previousPeriod('2026-12-01', '2026-12-31')).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(previousPeriod('2026-12-01', '2026-12-24')).toEqual({ from: '2026-11-01', to: '2026-11-24' })
    expect(previousPeriod('2027-03-01', '2027-03-31')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
    expect(previousPeriod('2026-12-18', '2026-12-24')).toEqual({ from: '2026-12-11', to: '2026-12-17' })
    expect(previousPeriod('2026-12-24', '2026-12-24')).toEqual({ from: '2026-12-23', to: '2026-12-23' })
    expect(periodNet(payments, expenses, '2026-12-01', '2026-12-31')).toEqual({ income: 75000, expenses: 60000, profit: 15000 })
    expect(change(15000, 10000)).toBe('+50%')
    expect(change(5000, 10000)).toBe('−50%')
    expect(change(5000, 0)).toBeNull()
  })

  it('lists every bill for the accountant, cancelled ones marked', () => {
    const rows = billsRegisterCsv(bills, payments, '2026-12-01', '2026-12-31')
    expect(rows).toHaveLength(5)
    expect(rows[2]).toEqual(['2026-12-02', 'B-0002', 'OP', 'P-0001', 'Asha', 'consultation; Injection × 2', '400.00', '0.00', '400.00', '200.00', '200.00', 'UPI', 'Active', ''])
    expect(rows[3].slice(10)).toEqual(['0.00', '', 'Cancelled', 'Wrong patient'])
  })
})

describe('medicine profit', () => {
  it('uses the price paid, shares the bill discount, and leaves out unpriced medicines', () => {
    const bills = [
      bill({ id: 's1', kind: 'pharmacy', billNo: 'PH-0001', subtotal: 1000, discount: 100, total: 900, items: [
        { serviceId: null, medicineId: 'm1', name: 'Paracetamol', qty: 5, price: 100, amount: 500 },
        { serviceId: null, medicineId: 'm2', name: 'Syrup', qty: 1, price: 500, amount: 500 },
      ] }),
      bill({ id: 's2', kind: 'pharmacy', billNo: 'PH-0002', status: 'cancelled', subtotal: 100, total: 100, items: [{ serviceId: null, medicineId: 'm1', name: 'Paracetamol', qty: 1, price: 100, amount: 100 }] }),
    ]
    const r = medicineProfit(bills, [{ id: 'm1', name: 'Paracetamol', cost: 60 }, { id: 'm2', name: 'Syrup' }], '2026-12-01', '2026-12-31')
    expect(r.lines).toEqual([{ medicineId: 'm1', name: 'Paracetamol', units: 5, sales: 450, cost: 300, profit: 150 }])
    expect(r.unpricedSales).toBe(450)
  })
})
