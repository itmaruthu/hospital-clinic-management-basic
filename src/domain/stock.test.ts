import {
  batchesLeft,
  EMPTY_PURCHASE,
  expiryAlerts,
  expiryDay,
  expiryLabel,
  isRealDate,
  parseUnits,
  shortfalls,
  stockLevel,
  unitMargin,
  unitsByMedicine,
  validateMedicine,
  validatePurchase,
  type StockMove,
} from './stock'

describe('medicine stock', () => {
  it('reads whole units only', () => {
    expect(parseUnits('120')).toBe(120)
    expect(parseUnits(' 0 ')).toBe(0)
    expect(parseUnits('2.5')).toBeNull()
    expect(parseUnits('-3')).toBeNull()
    expect(parseUnits('')).toBeNull()
  })

  it('marks low and out of stock', () => {
    expect(stockLevel({ stock: 50, lowAt: 10 })).toBe('ok')
    expect(stockLevel({ stock: 10, lowAt: 10 })).toBe('low')
    expect(stockLevel({ stock: 0, lowAt: 0 })).toBe('out')
    expect(stockLevel({ stock: -2, lowAt: 5 })).toBe('out')
  })

  it('checks the medicine form', () => {
    const ok = validateMedicine({ name: '  Paracetamol   500 ', price: '2', stock: '100', lowAt: '' }, [], true)
    expect(ok.values).toEqual({ name: 'Paracetamol 500', price: 200, stock: 100, lowAt: 0 })
    const bad = validateMedicine({ name: 'paracetamol 500', price: '', stock: '1.5', lowAt: 'x' }, ['Paracetamol 500'], true)
    expect(bad.values).toBeNull()
    expect(bad.errors).toEqual({
      name: 'This medicine is already in the list',
      price: 'Enter the selling price',
      stock: 'Enter a whole number of units',
      lowAt: 'Enter a whole number of units',
    })
  })

  it('adds up units per medicine and finds lines beyond stock', () => {
    const items = [
      { medicineId: 'a', qty: 6 },
      { medicineId: null, qty: 1 },
      { medicineId: 'a', qty: 5 },
      { medicineId: 'b', qty: 1 },
    ]
    expect([...unitsByMedicine(items)]).toEqual([
      ['a', 11],
      ['b', 1],
    ])
    expect([
      ...shortfalls(items, [
        { id: 'a', stock: 10 },
        { id: 'b', stock: 3 },
      ]),
    ]).toEqual([['a', 10]])
  })
})

describe('purchase details and expiry', () => {
  const at = (ms: number) => ({ toMillis: () => ms }) as unknown as import('firebase/firestore').Timestamp
  const delivery = (id: string, change: number, ms: number, expiry?: string, medicineId = 'm1') =>
    ({
      id,
      medicineId,
      medicineName: 'Paracetamol',
      change,
      kind: 'add',
      date: '2026-12-01',
      by: 'u',
      byName: 'A',
      at: at(ms),
      ...(expiry ? { expiry } : {}),
    }) as StockMove

  it('checks the optional purchase fields', () => {
    expect(validatePurchase(EMPTY_PURCHASE, '2026-12-24')).toEqual({ value: {}, errors: {} })
    expect(validatePurchase({ batch: ' B12 ', expiry: '2027-06-15', supplier: ' Sri  Balaji ', cost: '1.25' }, '2026-12-24').value).toEqual(
      {
        batch: 'B12',
        expiry: '2027-06-15',
        supplier: 'Sri Balaji',
        cost: 125,
      },
    )
    expect(validatePurchase({ ...EMPTY_PURCHASE, expiry: '2002-01-10' }, '2026-12-24').errors.expiry).toBe('Check the expiry year')
    // Edge: more than ten years ahead, a date that doesn't exist, the old month-only form, junk.
    expect(validatePurchase({ ...EMPTY_PURCHASE, expiry: '2037-02-01' }, '2026-12-24').errors.expiry).toBe('Check the expiry year')
    expect(validatePurchase({ ...EMPTY_PURCHASE, expiry: '2027-02-30' }, '2026-12-24').errors.expiry).toBe('Choose the expiry date')
    expect(validatePurchase({ ...EMPTY_PURCHASE, expiry: '2027-06' }, '2026-12-24').errors.expiry).toBe('Choose the expiry date')
    expect(validatePurchase({ ...EMPTY_PURCHASE, expiry: 'tomorrow' }, '2026-12-24').errors.expiry).toBe('Choose the expiry date')
    // Boundaries: a year back and ten years ahead are accepted.
    expect(validatePurchase({ ...EMPTY_PURCHASE, expiry: '2025-12-01' }, '2026-12-24').errors).toEqual({})
    expect(validatePurchase({ ...EMPTY_PURCHASE, expiry: '2036-12-31' }, '2026-12-24').errors).toEqual({})
    expect(validatePurchase({ ...EMPTY_PURCHASE, cost: '1.2.3' }, '2026-12-24').errors.cost).toBe('Enter a valid price')
  })

  it('works out what is left of each delivery, oldest sold first', () => {
    // 100 (Mar 2027) then 50 (Sep 2027); 70 left → all 50 new + 20 old.
    const left = batchesLeft(70, [delivery('a', 100, 1, '2027-03'), delivery('b', 50, 2, '2027-09')])
    expect(left.map((b) => [b.move.id, b.left])).toEqual([
      ['a', 20],
      ['b', 50],
    ])
    expect(batchesLeft(40, [delivery('a', 100, 1, '2027-03'), delivery('b', 50, 2, '2027-09')]).map((b) => b.move.id)).toEqual(['b'])
  })

  it('lists expired and soon-expiring stock', () => {
    const meds = [
      { id: 'm1', name: 'Paracetamol', price: 200, stock: 70, lowAt: 0, active: true, lastMoveId: 'b' },
      { id: 'm2', name: 'Cough syrup', price: 9000, stock: 5, lowAt: 0, active: true, lastMoveId: 'c' },
      { id: 'm3', name: 'Old', price: 100, stock: 0, lowAt: 0, active: true, lastMoveId: 'd' },
    ]
    const alerts = expiryAlerts(
      meds,
      [
        delivery('a', 100, 1, '2026-11'),
        delivery('b', 50, 2, '2027-09'),
        delivery('c', 10, 3, '2027-01', 'm2'),
        delivery('d', 10, 4, '2026-10', 'm3'),
      ],
      '2026-12-24',
    )
    expect(alerts.map((a) => [a.medicine.name, a.batch.left, a.expired])).toEqual([
      ['Paracetamol', 20, true],
      ['Cough syrup', 5, false],
    ])
  })

  it('reads full expiry dates and old month-only ones', () => {
    expect(isRealDate('2028-02-29')).toBe(true)
    expect(isRealDate('2027-02-29')).toBe(false)
    expect(isRealDate('2027-04-31')).toBe(false)
    expect(expiryDay('2027-02')).toBe('2027-02-28')
    expect(expiryDay('2027-06-15')).toBe('2027-06-15')
    expect(expiryLabel('2027-06-15')).toBe('15 Jun 2027')
    expect(expiryLabel('2027-06')).toBe('Jun 2027')
  })

  it('counts a batch as expired the day after its expiry date', () => {
    const meds = [{ id: 'm1', name: 'Paracetamol', price: 200, stock: 10, lowAt: 0, active: true, lastMoveId: 'a' }]
    const on = (day: string, expiry: string) => expiryAlerts(meds, [delivery('a', 10, 1, expiry)], day).map((a) => a.expired)
    expect(on('2026-12-24', '2026-12-24')).toEqual([false])
    expect(on('2026-12-25', '2026-12-24')).toEqual([true])
    // 60 days ahead is warned, 61 is not.
    expect(on('2026-12-24', '2027-02-22')).toEqual([false])
    expect(on('2026-12-24', '2027-02-23')).toEqual([])
  })

  it('gives the margin on one unit', () => {
    expect(unitMargin({ price: 200, cost: 120 })).toEqual({ amount: 80, percent: 40 })
    expect(unitMargin({ price: 200 })).toBeNull()
  })
})
