import { parseUnits, shortfalls, stockLevel, unitsByMedicine, validateMedicine } from './stock'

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
    expect([...shortfalls(items, [{ id: 'a', stock: 10 }, { id: 'b', stock: 3 }])]).toEqual([['a', 10]])
  })
})
