import { Timestamp } from 'firebase/firestore'
import {
  billState,
  collectionByMode,
  computeBill,
  daysBetween,
  due,
  formatBillNo,
  formatPaise,
  groupDues,
  isOpen,
  modeBreakdown,
  parseRupees,
  rupeesText,
  toPaise,
  validateReceive,
  type Bill,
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
    expect(formatPaise(1250)).toBe('₹12.50')
    expect(formatPaise(-30)).toBe('-₹0.30')
    expect(rupeesText(1250)).toBe('12.50')
    expect(rupeesText(30000)).toBe('300')
  })
})

describe('computeBill', () => {
  it('adds lines with quantities and applies the discount', () => {
    const { totals } = computeBill([line('a', 'Consultation', '300'), line('b', 'Injection', '50', 2)], '20', ' Follow-up ')
    expect(totals).toMatchObject({ subtotal: 40000, discount: 2000, total: 38000, discountReason: 'Follow-up' })
    expect(totals?.items[1]).toMatchObject({ qty: 2, price: 5000, amount: 10000 })
  })

  it('rejects empty bills, bad lines and too-large discounts', () => {
    expect(computeBill([], '').errors.items).toBeTruthy()
    const bad = computeBill([line('a', '', '100'), line('b', 'X', '1.234')], '')
    expect(bad.totals).toBeNull()
    expect(Object.keys(bad.errors.lines)).toEqual(['a', 'b'])
    expect(computeBill([line('a', 'Consultation', '100')], '150').errors.discount).toBeTruthy()
  })

  it('asks why a discount is given, but still shows the totals while it is typed', () => {
    const noReason = computeBill([line('a', 'Consultation', '300')], '100')
    expect(noReason.errors.discountReason).toBe('Enter why the discount is given')
    expect(noReason.totals?.total).toBe(20000)
    const none = computeBill([line('a', 'Consultation', '300')], '')
    expect(none.errors.discountReason).toBeUndefined()
    expect(none.totals).not.toHaveProperty('discountReason')
  })

  it('needs an amount on every line; 0 is allowed for a free item', () => {
    expect(computeBill([line('a', 'Dressing', '')], '').errors.lines.a).toBe('Enter the amount')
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

  it('numbers OP bills and pharmacy sales separately', () => {
    expect(formatBillNo(12)).toBe('B-0012')
    expect(formatBillNo(3, 'pharmacy')).toBe('PH-0003')
  })

  it('can total one income head', () => {
    const p = (amount: number, billKind: Payment['billKind']) => ({ amount, mode: 'cash', status: 'active', billKind }) as Payment
    expect(collectionByMode([p(30000, 'op'), p(12000, 'pharmacy')], 'pharmacy').total).toBe(12000)
  })

  it('marks a bill open while money is owed', () => {
    expect(isOpen({ total: 30000, paid: 10000, status: 'active' })).toBe(true)
    expect(isOpen({ total: 30000, paid: 30000, status: 'active' })).toBe(false)
    expect(isOpen({ total: 30000, paid: 0, status: 'cancelled' })).toBe(false)
  })
})

describe('dues list', () => {
  const bill = (id: string, patientId: string, date: string, total: number, paid: number, status: Bill['status'] = 'active') =>
    ({ id, billNo: id, patientId, patientName: patientId || 'Walk-in', patientCode: '', date, total, paid, status }) as Bill

  it('groups by patient with the biggest due first', () => {
    const { patients, total } = groupDues([
      bill('B-1', 'ravi', '2026-12-01', 50000, 20000),
      bill('B-2', 'meena', '2026-12-10', 10000, 0),
      bill('B-3', 'ravi', '2026-11-20', 20000, 0),
      bill('B-4', 'meena', '2026-12-11', 10000, 10000),
      bill('B-5', 'selvam', '2026-12-11', 10000, 0, 'cancelled'),
    ])
    expect(total).toBe(60000)
    expect(patients.map((p) => [p.patientId, p.due, p.since, p.bills.map((b) => b.id)])).toEqual([
      ['ravi', 50000, '2026-11-20', ['B-3', 'B-1']],
      ['meena', 10000, '2026-12-10', ['B-2']],
    ])
  })

  it('keeps walk-in bills apart', () => {
    expect(groupDues([bill('PH-1', '', '2026-12-01', 5000, 0), bill('PH-2', '', '2026-12-01', 5000, 0)]).patients).toHaveLength(2)
  })

  it('counts days owed', () => {
    expect(daysBetween('2026-11-20', '2026-12-21')).toBe(31)
  })
})

describe('modeBreakdown', () => {
  it('lists only the modes with money, in a fixed order', () => {
    expect(modeBreakdown({ cash: 40000, upi: 0, card: 0, other: 0 })).toBe('Cash ₹400')
    expect(modeBreakdown({ upi: 20000, cash: 10000, card: 0, other: 500 })).toBe('Cash ₹100 · UPI ₹200 · Other ₹5')
    expect(modeBreakdown({ cash: 0, upi: 0, card: 0, other: 0 })).toBe('')
  })
})
