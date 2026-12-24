import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router-dom'
import type { Bill } from '../../domain/billing'
import type { Visit, VisitStatus } from '../../domain/visits'
import { QueueCard } from './QueueCard'

function renderCard(status: VisitStatus, complaint = '', bill?: Bill) {
  const visit: Visit = {
    id: 'v1',
    patientId: 'p1',
    patientName: 'Lakshmi Devi',
    patientCode: 'P-0001',
    patientPhone: '9876543210',
    patientDob: null,
    patientGender: 'female',
    date: '2026-12-21',
    session: 'morning',
    token: 7,
    status,
    complaint,
    createdAt: Timestamp.now(),
    createdBy: 'u',
    updatedAt: Timestamp.now(),
  }
  const onStatus = vi.fn()
  const onComplaint = vi.fn()
  render(
    <MemoryRouter>
      <QueueCard visit={visit} bill={bill} onStatus={onStatus} onComplaint={onComplaint} />
    </MemoryRouter>,
  )
  return { onStatus, onComplaint, user: userEvent.setup() }
}

describe('QueueCard', () => {
  it('shows the token and calls a waiting patient in', async () => {
    const { onStatus, user } = renderCard('waiting')
    expect(screen.getByText('Token', { exact: false }).parentElement).toHaveTextContent('Token 7')
    await user.click(screen.getByRole('button', { name: 'Call in' }))
    expect(onStatus).toHaveBeenCalledWith('with_doctor')
  })

  it('asks before cancelling a token', async () => {
    const { onStatus, user } = renderCard('waiting')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(screen.getByText('Cancel token 7?')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Keep' }))
    expect(onStatus).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: 'Cancel' }))
    await user.click(screen.getByRole('button', { name: 'Cancel token' }))
    expect(onStatus).toHaveBeenCalledWith('cancelled')
  })

  it('marks the patient with the doctor as done, or sends them back', async () => {
    const { onStatus, user } = renderCard('with_doctor')
    await user.click(screen.getByRole('button', { name: 'Back to waiting' }))
    await user.click(screen.getByRole('button', { name: 'Mark done' }))
    expect(onStatus.mock.calls).toEqual([['waiting'], ['done']])
  })

  it('lets a mistaken "done" be undone', async () => {
    const { onStatus, user } = renderCard('done')
    await user.click(screen.getByRole('button', { name: 'Undo done' }))
    expect(onStatus).toHaveBeenCalledWith('waiting')
  })

  it('adds a reason for visit with Enter', async () => {
    const { onComplaint, user } = renderCard('waiting')
    await user.click(screen.getByRole('button', { name: '+ Add reason for visit' }))
    await user.type(screen.getByLabelText('Reason for visit'), 'Fever 3 days{Enter}')
    expect(onComplaint).toHaveBeenCalledWith('Fever 3 days')
  })

  it('does not save when the reason is unchanged', async () => {
    const { onComplaint, user } = renderCard('waiting', 'Cough')
    await user.click(screen.getByRole('button', { name: 'Cough' }))
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onComplaint).not.toHaveBeenCalled()
  })

  it('offers to bill a visit that has no bill yet', () => {
    renderCard('done')
    expect(screen.getByRole('link', { name: 'Bill' })).toHaveAttribute('href', '/bill/new?visit=v1')
  })

  it('shows what is due on a billed visit', () => {
    renderCard('done', '', { id: 'b1', billNo: 'B-0003', total: 50000, paid: 20000, status: 'active' } as Bill)
    const link = screen.getByRole('link', { name: /B-0003/ })
    expect(link).toHaveAttribute('href', '/bills/b1')
    expect(link).toHaveTextContent('Due ₹300')
  })
})

describe('QueueCard readings', () => {
  function renderWith(vitals?: Visit['vitals'], patientDob: string | null = null) {
    const visit: Visit = {
      id: 'v1', patientId: 'p1', patientName: 'Lakshmi Devi', patientCode: 'P-0001', patientPhone: '9876543210',
      patientDob, patientGender: 'female', date: '2026-12-21', session: 'morning', token: 7, status: 'waiting', complaint: '',
      ...(vitals ? { vitals } : {}), createdAt: Timestamp.now(), createdBy: 'u', updatedAt: Timestamp.now(),
    }
    const onVitals = vi.fn()
    render(
      <MemoryRouter>
        <QueueCard visit={visit} onStatus={vi.fn()} onComplaint={vi.fn()} onVitals={onVitals} />
      </MemoryRouter>,
    )
    return { onVitals, user: userEvent.setup() }
  }

  it('adds readings, works out BMI, and saves them', async () => {
    const { onVitals, user } = renderWith()
    await user.click(screen.getByRole('button', { name: 'Add readings for Lakshmi Devi' }))
    await user.type(screen.getByLabelText('Temperature (°F)'), '100.4')
    await user.type(screen.getByLabelText('BP (mmHg)'), '130/85')
    await user.type(screen.getByLabelText('Height (cm)'), '160')
    await user.type(screen.getByLabelText('Weight (kg)'), '64')
    expect(screen.getByText(/^BMI/)).toHaveTextContent('BMI 25 · Overweight')
    await user.click(screen.getByRole('button', { name: 'Save readings' }))
    expect(onVitals).toHaveBeenCalledWith({ temp: 100.4, bpSys: 130, bpDia: 85, height: 160, weight: 64 })
  })

  it('does not save wrong readings and says why', async () => {
    const { onVitals, user } = renderWith()
    await user.click(screen.getByRole('button', { name: 'Add readings for Lakshmi Devi' }))
    await user.type(screen.getByLabelText('Temperature (°F)'), '37')
    await user.type(screen.getByLabelText('BP (mmHg)'), '80/120')
    await user.click(screen.getByRole('button', { name: 'Save readings' }))
    expect(onVitals).not.toHaveBeenCalled()
    expect(screen.getByText(/Enter in °F/)).toBeInTheDocument()
    expect(screen.getByText(/top number should be bigger/)).toBeInTheDocument()
  })

  it('shows saved readings, without the adult BMI band for a child', async () => {
    renderWith({ temp: 99, height: 110, weight: 18 }, '2020-01-01')
    expect(screen.getByLabelText(/^Readings:/)).toHaveTextContent('Temp 99 °F · Ht 110 cm · Wt 18 kg · BMI 14.9')
    expect(screen.getByLabelText(/^Readings:/)).not.toHaveTextContent('Underweight')
    expect(screen.getByRole('button', { name: 'Change readings for Lakshmi Devi' })).toBeInTheDocument()
  })

  it('can clear all readings', async () => {
    const { onVitals, user } = renderWith({ temp: 99 })
    await user.click(screen.getByRole('button', { name: 'Change readings for Lakshmi Devi' }))
    await user.clear(screen.getByLabelText('Temperature (°F)'))
    await user.click(screen.getByRole('button', { name: 'Save readings' }))
    expect(onVitals).toHaveBeenCalledWith({})
  })
})
