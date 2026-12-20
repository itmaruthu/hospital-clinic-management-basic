import { Timestamp } from 'firebase/firestore'
import {
  billState,
  collectionByMode,
  computeBill,
  due,
  formatBillNo,
  formatPaise,
  parseRupees,
  rupeesText,
  toPaise,
  validateReceive,
  type DraftItem,
  type Payment,
} from './billing'

const line = (key: string, name: string, price: string, qty = 1): DraftItem => ({ key, serviceId: null, name, qty, price })

describe('money', () => {
  it('converts rupees to paise without float errors', () => {
    expect(toPaise(0.1 + 0.2)).toBe(30)
    expect(toPaise(12.5)).toBe(1250)
  })

  it('parses typed amounts', () => {
    expect(parseRupees('250')).toBe(25000)
    expect(parseRupees('1,250.50')).toBe(125050)
    expect(parseRupees('₹ 99')).toBe(9900)
    expect(parseRupees('12.345')).toBeNull()
    expect(parseRupees('abc')).toBeNull()
    expect(parseRupees('-5')).toBeNull()
  })

  it('formats with Indian grouping', () => {
    expect(formatPaise(12500000)).toBe('₹1,25,000')
    expect(formatPaise(1250)).toBe('₹12.5')
    expect(rupeesText(1250)).toBe('12.50')
    expect(rupeesText(30000)).toBe('300')
  })
})

describe('computeBill', () => {
  it('adds lines with quantities and applies the discount', () => {
    const { totals } = computeBill([line('a', 'Consultation', '300'), line('b', 'Injection', '50', 2)], '20')
    expect(totals).toMatchObject({ subtotal: 40000, discount: 2000, total: 38000 })
    expect(totals?.items[1]).toMatchObject({ qty: 2, price: 5000, amount: 10000 })
  })

  it('rejects empty bills, bad lines and too-large discounts', () => {
    expect(computeBill([], '').errors.items).toBeTruthy()
    const bad = computeBill([line('a', '', '100'), line('b', 'X', '1.234')], '')
    expect(bad.totals).toBeNull()
    expect(Object.keys(bad.errors.lines)).toEqual(['a', 'b'])
    expect(computeBill([line('a', 'Consultation', '100')], '150').errors.discount).toBeTruthy()
  })

  it('allows a free (₹0) bill', () => {
    expect(computeBill([line('a', 'Review Visit', '0')], '').totals?.total).toBe(0)
  })
})

describe('receive and dues', () => {
  it('limits the amount received to what is due', () => {
    expect(validateReceive('', 30000)).toEqual({ amount: 0 })
    expect(validateReceive('200', 30000)).toEqual({ amount: 20000 })
    expect(validateReceive('400', 30000).error).toBe('Cannot be more than ₹300')
  })

  it('works out bill state and due', () => {
    expect(billState({ total: 30000, paid: 30000, status: 'active' })).toBe('paid')
    expect(billState({ total: 30000, paid: 10000, status: 'active' })).toBe('partly_paid')
    expect(billState({ total: 30000, paid: 0, status: 'active' })).toBe('unpaid')
    expect(due({ total: 30000, paid: 10000, status: 'active' })).toBe(20000)
    expect(due({ total: 30000, paid: 0, status: 'cancelled' })).toBe(0)
  })

  it('totals collection by mode, ignoring cancelled payments', () => {
    const p = (amount: number, mode: Payment['mode'], status: Payment['status'] = 'active') =>
      ({ amount, mode, status, createdAt: Timestamp.now() }) as Payment
    expect(collectionByMode([p(30000, 'cash'), p(20000, 'upi'), p(5000, 'cash', 'cancelled')])).toEqual({
      cash: 30000, upi: 20000, card: 0, other: 0, total: 50000,
    })
  })

  it('numbers bills', () => {
    expect(formatBillNo(12)).toBe('B-0012')
  })
})
