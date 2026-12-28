import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Service } from '../../domain/types'
import { BillForm } from './BillForm'
import { draftFromService } from './draft'

const consult: Service = { id: 's1', name: 'Consultation', price: 300, active: true, sortOrder: 0 }
const dressing: Service = { id: 's2', name: 'Dressing', price: 150, active: true, sortOrder: 1 }

function setup(initial = [draftFromService(consult)]) {
  const onSave = vi.fn()
  render(<BillForm services={[consult, dressing]} initialItems={initial} onSave={onSave} />)
  return { onSave, user: userEvent.setup() }
}

describe('BillForm', () => {
  it('saves a fully paid bill with the consultation fee', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('button', { name: /Save bill · received ₹300/ }))
    expect(onSave).toHaveBeenCalledTimes(1)
    const [totals, receive] = onSave.mock.calls[0]
    expect(totals.total).toBe(30000)
    expect(totals.items).toHaveLength(1)
    expect(receive).toEqual({ amount: 30000, mode: 'cash' })
  })

  it('adds services, applies a discount and records a part payment by UPI', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('button', { name: /\+ Dressing/ }))
    await user.click(screen.getByRole('button', { name: /\+ Dressing/ }))
    expect(screen.getByRole('group', { name: 'Quantity of Dressing' })).toHaveTextContent('2')

    await user.type(screen.getByLabelText('Discount'), '100')
    // 300 + 2×150 − 100 = 500
    expect(screen.getByLabelText('Amount received')).toHaveValue('500')
    await user.type(screen.getByLabelText('Reason for discount'), 'Follow-up visit')

    await user.click(screen.getByRole('radio', { name: 'UPI' }))
    const received = screen.getByLabelText('Amount received')
    await user.clear(received)
    await user.type(received, '200')
    expect(screen.getByRole('status')).toHaveTextContent('will be recorded as due')

    await user.click(screen.getByRole('button', { name: /Save bill · received ₹200/ }))
    const [totals, receive] = onSave.mock.calls[0]
    expect(totals.subtotal).toBe(60000)
    expect(totals.discount).toBe(10000)
    expect(totals.discountReason).toBe('Follow-up visit')
    expect(totals.total).toBe(50000)
    expect(receive).toEqual({ amount: 20000, mode: 'upi' })
  })

  it('lets the patient pay later', async () => {
    const { onSave, user } = setup()
    await user.click(screen.getByRole('button', { name: 'Pay later' }))
    await user.click(screen.getByRole('button', { name: 'Save bill (unpaid)' }))
    expect(onSave.mock.calls[0][1].amount).toBe(0)
  })

  it('refuses more than the total and an empty bill', async () => {
    const { onSave, user } = setup()
    const received = screen.getByLabelText('Amount received')
    await user.clear(received)
    await user.type(received, '900')
    await user.click(screen.getByRole('button', { name: /Save bill/ }))
    expect(onSave).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Remove Consultation' }))
    await user.click(screen.getByRole('button', { name: /Save bill/ }))
    expect(onSave).not.toHaveBeenCalled()
  })

  it('needs a description for an other charge', async () => {
    const { onSave, user } = setup([])
    await user.click(screen.getByRole('button', { name: '+ Other charge' }))
    await user.type(screen.getByLabelText('Price of charge'), '50')
    await user.click(screen.getByRole('button', { name: 'Pay later' }))
    await user.click(screen.getByRole('button', { name: /Save bill/ }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Enter what this charge is for')).toBeInTheDocument()
    await user.type(screen.getByLabelText('What is this charge for?'), 'Injection')
    await user.click(screen.getByRole('button', { name: /Save bill/ }))
    expect(onSave.mock.calls[0][0].items[0]).toMatchObject({ name: 'Injection', amount: 5000 })
  })

  it('makes a walk-in pay the whole amount', async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(
      <BillForm
        services={[]}
        initialItems={[{ key: 'm', serviceId: null, name: 'Medicines', qty: 1, price: '' }]}
        title="Items"
        noun="sale"
        fullPaymentOnly
        onSave={onSave}
      />,
    )
    expect(screen.queryByRole('button', { name: 'Pay later' })).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Price of Medicines'), '480')
    const received = screen.getByLabelText('Amount received')
    await user.clear(received)
    await user.type(received, '400')
    await user.click(screen.getByRole('button', { name: /Save sale/ }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText(/walk-in customer pays in full/)).toBeInTheDocument()
    await user.clear(received)
    await user.type(received, '480')
    await user.click(screen.getByRole('button', { name: 'Save sale · received ₹480' }))
    expect(onSave.mock.calls[0][1]).toEqual({ amount: 48000, mode: 'cash' })
  })

  it('does not save a discount without a reason', async () => {
    const { onSave, user } = setup()
    expect(screen.queryByLabelText('Reason for discount')).not.toBeInTheDocument()
    await user.type(screen.getByLabelText('Discount'), '50')
    await user.click(screen.getByRole('button', { name: /Save bill/ }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Enter why the discount is given')).toBeInTheDocument()
  })

  it('adds a common service from the list, with the amount left to type', async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    render(<BillForm services={[consult, dressing]} initialItems={[draftFromService(consult)]} catalog onSave={onSave} />)
    const picker = screen.getByLabelText('Add a service')
    // The clinic's own services come first, with their fees; ones it already has aren't repeated below.
    expect(screen.getByRole('option', { name: 'Dressing · ₹150' })).toBeInTheDocument()
    expect(screen.getAllByRole('option', { name: /^Dressing/ })).toHaveLength(1)

    await user.selectOptions(picker, 'Suturing (Stitches)')
    expect(screen.getByLabelText('Price of Suturing (Stitches)')).toHaveFocus()
    await user.click(screen.getByRole('button', { name: /Save bill/ }))
    expect(onSave).not.toHaveBeenCalled()
    expect(screen.getByText('Enter the amount')).toBeInTheDocument()

    await user.type(screen.getByLabelText('Price of Suturing (Stitches)'), '250')
    await user.click(screen.getByRole('button', { name: /Save bill · received ₹550/ }))
    expect(onSave.mock.calls[0][0].items[1]).toMatchObject({ name: 'Suturing (Stitches)', serviceId: null, price: 25000 })
  })

  it('shows a UPI QR with the amount when paying by UPI', async () => {
    const user = userEvent.setup()
    render(
      <BillForm
        services={[consult]}
        initialItems={[draftFromService(consult)]}
        upi={{ upiId: 'clinic@okaxis', name: 'Sri Clinic' }}
        onSave={vi.fn()}
      />,
    )
    expect(screen.queryByRole('button', { name: /Show UPI QR/ })).not.toBeInTheDocument()
    await user.click(screen.getByRole('radio', { name: 'UPI' }))
    await user.click(screen.getByRole('button', { name: 'Show UPI QR · ₹300' }))
    expect(screen.getByRole('img', { name: 'UPI QR code for ₹300 to clinic@okaxis' })).toBeInTheDocument()
    expect(screen.getByText(/only after the payment shows/)).toBeInTheDocument()
  })

  it('sells medicines from the stock list, and not more than is in stock', async () => {
    const onSave = vi.fn()
    const user = userEvent.setup()
    const para = { id: 'm1', name: 'Paracetamol 500', price: 200, stock: 30, lowAt: 10, active: true, lastMoveId: 'x' }
    render(<BillForm services={[]} initialItems={[]} title="Items" noun="sale" medicines={[para]} onSave={onSave} />)
    await user.selectOptions(screen.getByLabelText('Add a medicine'), 'Paracetamol 500 · ₹2 · 30 left')
    expect(screen.getByText('30 in stock')).toBeInTheDocument()
    const units = screen.getByLabelText('Units of Paracetamol 500')
    await user.clear(units)
    await user.type(units, '40')
    expect(screen.getByText(/Only 30 in stock/)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Save sale/ }))
    expect(onSave).not.toHaveBeenCalled()

    await user.clear(units)
    await user.type(units, '15')
    await user.click(screen.getByRole('button', { name: /Save sale · received ₹30/ }))
    expect(onSave.mock.calls[0][0].items[0]).toMatchObject({ medicineId: 'm1', name: 'Paracetamol 500', qty: 15, price: 200, amount: 3000 })
  })
})
