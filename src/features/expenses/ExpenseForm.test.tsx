import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CATEGORY_LABEL, EXPENSE_CATEGORIES } from '../../domain/expenses'
import { ExpenseForm } from './ExpenseForm'

function setup() {
  const onSave = vi.fn()
  render(<ExpenseForm today="2026-12-21" onSave={onSave} />)
  return { onSave, user: userEvent.setup() }
}

describe('ExpenseForm', () => {
  it('lists every expense type in a dropdown, Other last', () => {
    setup()
    const options = Array.from((screen.getByLabelText('Spent on') as HTMLSelectElement).options).map((o) => o.text)
    expect(options).toEqual(['Choose the expense', ...EXPENSE_CATEGORIES.map((c) => CATEGORY_LABEL[c])])
    expect(options.at(-1)).toBe('Other')
  })

  it('records a supplies expense paid by UPI', async () => {
    const { onSave, user } = setup()
    await user.selectOptions(screen.getByLabelText('Spent on'), 'supplies')
    await user.type(screen.getByLabelText('Amount'), '450')
    await user.click(screen.getByRole('radio', { name: 'UPI' }))
    await user.type(screen.getByLabelText('Paid to (optional)'), 'Medplus')
    await user.click(screen.getByRole('button', { name: 'Save expense · ₹450' }))
    expect(onSave).toHaveBeenCalledWith({
      date: '2026-12-21',
      category: 'supplies',
      amount: 45000,
      mode: 'upi',
      paidTo: 'Medplus',
      note: '',
    })
  })

  it('explains what is missing', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Save expense' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Choose what the money was spent on')).toBeInTheDocument()
    expect(screen.getByText('Enter the amount')).toBeInTheDocument()
  })

  it('asks for the details when Other is chosen, and only then', async () => {
    const { onSave, user } = setup()
    expect(screen.queryByLabelText('Details of the other expense')).not.toBeInTheDocument()
    await user.selectOptions(screen.getByLabelText('Spent on'), 'other')
    expect(screen.queryByLabelText('Note (optional)')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Amount'), '80')
    await user.click(screen.getByRole('button', { name: /Save expense/ }))
    expect(screen.getByText('Write what the other expense was for')).toBeInTheDocument()
    // Only spaces do not count as details.
    await user.type(screen.getByLabelText('Details of the other expense'), '   ')
    await user.click(screen.getByRole('button', { name: /Save expense/ }))
    expect(onSave).not.toHaveBeenCalled()
    await user.type(screen.getByLabelText('Details of the other expense'), 'Courier')
    await user.click(screen.getByRole('button', { name: /Save expense/ }))
    expect(onSave.mock.calls[0][0]).toMatchObject({ category: 'other', note: 'Courier', amount: 8000 })
  })

  it('refuses a future date and a zero amount', async () => {
    const { onSave, user } = setup()
    await user.selectOptions(screen.getByLabelText('Spent on'), 'rent')
    await user.type(screen.getByLabelText('Amount'), '0')
    const date = screen.getByLabelText('Date')
    await user.clear(date)
    await user.type(date, '2026-12-22')
    await user.click(screen.getByRole('button', { name: /Save expense/ }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Amount must be more than ₹0')).toBeInTheDocument()
    expect(screen.getByText('Date cannot be in the future')).toBeInTheDocument()
  })
})
