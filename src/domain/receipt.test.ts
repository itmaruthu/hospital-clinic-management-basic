import { describe, expect, it } from 'vitest'
import type { Bill, Payment } from './billing'
import { doctorLine, receiptDoctor, receiptPayments, receiptText } from './receipt'

const clinic = {
  name: 'Sri Lakshmi Clinic',
  doctorName: 'Dr. Priya Raman',
  doctorQualification: 'MBBS',
  doctorRegNo: 'TNMC 1',
  phone: '9876500000',
}
const bill = {
  id: 'b1',
  billNo: 'B-0007',
  kind: 'op',
  visitId: 'v1',
  patientId: 'p1',
  patientName: 'Lakshmi Devi',
  patientCode: 'P-0001',
  date: '2026-12-27',
  session: 'morning',
  items: [
    { name: 'Consultation', qty: 1, price: 20000, amount: 20000 },
    { name: 'Injection', qty: 2, price: 5000, amount: 10000 },
  ],
  subtotal: 30000,
  discount: 5000,
  total: 25000,
  paid: 20000,
  open: true,
  lastPaymentId: 'x',
  status: 'active',
} as unknown as Bill
const pay = (id: string, amount: number, mode: string, status = 'active') => ({ id, amount, mode, status }) as unknown as Payment
const d = (s: string) => s.split('-').reverse().join('/')

describe('receipt', () => {
  it('names the bill doctor with degree and registration', () => {
    expect(doctorLine(receiptDoctor(clinic, bill)!)).toBe('Dr. Priya Raman, MBBS · Reg. No. TNMC 1')
  })
  it('names no doctor on a pharmacy sale', () => {
    expect(receiptDoctor(clinic, { kind: 'pharmacy' })).toBeUndefined()
  })
  it('leaves out cancelled payments', () => {
    expect(receiptPayments([pay('a', 100, 'cash'), pay('b', 50, 'upi', 'cancelled')]).map((p) => p.id)).toEqual(['a'])
  })
  it('writes items, discount, total, paid with modes and due', () => {
    const t = receiptText(clinic, bill, [pay('a', 15000, 'cash'), pay('b', 5000, 'upi'), pay('c', 999, 'card', 'cancelled')], d)
    expect(t).toContain('Receipt B-0007 · 27/12/2026')
    expect(t).toContain('Lakshmi Devi (P-0001)')
    expect(t).toContain('Injection × 2: ₹100')
    expect(t).toContain('Discount: − ₹50')
    expect(t).toContain('*Total: ₹250*')
    expect(t).toContain('Paid: ₹200 (Cash, UPI)')
    expect(t).toContain('Due: ₹50')
    expect(t).not.toContain('Card')
    expect(t).toContain('Clinic: 9876500000')
  })
  it('says a cancelled bill is cancelled, with no paid or due line', () => {
    const t = receiptText(clinic, { ...bill, status: 'cancelled' } as Bill, [], d)
    expect(t).toContain('This bill was cancelled.')
    expect(t).not.toContain('Due:')
  })
  it('a walk-in sale has no patient code', () => {
    const t = receiptText(
      clinic,
      { ...bill, kind: 'pharmacy', patientCode: '', patientName: 'Walk-in', paid: 25000 } as Bill,
      [pay('a', 25000, 'cash')],
      d,
    )
    expect(t).toContain('Pharmacy receipt B-0007')
    expect(t).toContain('\nWalk-in\n')
    expect(t).not.toContain('Dr. Priya')
  })
})
