import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ExpenseForm } from './ExpenseForm'

function setup() {
  const onSave = vi.fn()
  render(<ExpenseForm today="2026-12-21" onSave={onSave} />)
  return { onSave, user: userEvent.setup() }
}

describe('ExpenseForm', () => {
  it('records a supplies expense paid by UPI', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('radio', { name: 'Supplies' }))
    await user.type(screen.getByLabelText('Amount'), '450')
    await user.click(screen.getByRole('radio', { name: 'UPI' }))
    await user.type(screen.getByLabelText('Paid to (optional)'), 'Medplus')
    await user.click(screen.getByRole('button', { name: 'Save expense · ₹450' }))
    expect(onSave).toHaveBeenCalledWith({ date: '2026-12-21', category: 'supplies', amount: 45000, mode: 'upi', paidTo: 'Medplus', note: '' })
  })

  it('explains what is missing', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Save expense' }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Choose what the money was spent on')).toBeInTheDocument()
    expect(screen.getByText('Enter the amount')).toBeInTheDocument()

    await user.click(within(screen.getByRole('radiogroup', { name: 'Category' })).getByRole('radio', { name: 'Other' }))
    await user.type(screen.getByLabelText('Amount'), '80')
    await user.click(screen.getByRole('button', { name: /Save expense/ }))
    expect(screen.getByText('Write what this was for')).toBeInTheDocument()
    await user.type(screen.getByLabelText('What was it for?'), 'Courier')
    await user.click(screen.getByRole('button', { name: /Save expense/ }))
    expect(onSave.mock.calls[0][0]).toMatchObject({ category: 'other', note: 'Courier', amount: 8000 })
  })
})
