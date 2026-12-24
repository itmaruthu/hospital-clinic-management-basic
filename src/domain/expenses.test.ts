import { addDays, expenseTotals, monthStart, validateExpense, type Expense, type ExpenseDraft } from './expenses'

const draft = (over: Partial<ExpenseDraft> = {}): ExpenseDraft => ({
  date: '2026-12-21', category: 'supplies', amount: '450', mode: 'cash', paidTo: ' Medplus ', note: '', ...over,
})

describe('validateExpense', () => {
  it('accepts a normal expense and tidies the text', () => {
    expect(validateExpense(draft(), '2026-12-21').value).toEqual({
      date: '2026-12-21', category: 'supplies', amount: 45000, mode: 'cash', paidTo: 'Medplus', note: '',
    })
  })

  it('needs a category, an amount above zero and a date not in the future', () => {
    const { value, errors } = validateExpense(draft({ category: null, amount: '0', date: '2026-12-22' }), '2026-12-21')
    expect(value).toBeNull()
    expect(Object.keys(errors).sort()).toEqual(['amount', 'category', 'date'])
    expect(validateExpense(draft({ amount: 'abc' }), '2026-12-21').errors.amount).toBe('Enter a valid amount')
  })

  it('asks what an "Other" expense was for', () => {
    expect(validateExpense(draft({ category: 'other' }), '2026-12-21').errors.note).toBe('Write what the other expense was for')
    expect(validateExpense(draft({ category: 'other', note: 'Courier' }), '2026-12-21').value).not.toBeNull()
  })
})

describe('expenseTotals', () => {
  it('adds up active expenses by mode and category', () => {
    const e = (amount: number, mode: Expense['mode'], category: Expense['category'], status: Expense['status'] = 'active') =>
      ({ amount, mode, category, status }) as Expense
    expect(expenseTotals([e(1000, 'cash', 'supplies'), e(5000, 'upi', 'rent'), e(2000, 'cash', 'supplies'), e(900, 'cash', 'lab', 'cancelled')])).toEqual({
      total: 8000,
      byMode: { cash: 3000, upi: 5000, card: 0, other: 0 },
      byCategory: { supplies: 3000, rent: 5000 },
    })
  })
})

describe('dates', () => {
  it('moves across month and year ends', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(monthStart('2026-12-21')).toBe('2026-12-01')
  })
})
