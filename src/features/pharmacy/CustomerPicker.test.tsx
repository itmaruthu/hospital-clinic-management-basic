import { act, fireEvent, render, screen } from '@testing-library/react'
import { Timestamp } from 'firebase/firestore'
import type { Patient } from '../../domain/types'
import type { Visit } from '../../domain/visits'
import { FakeAuth, readyState } from '../../test/fakeAuth'
import { recentFromVisits, WALK_IN_CUSTOMER } from './customer'

const ravi: Patient = {
  id: '1',
  code: 'P-0001',
  name: 'Ravi Kumar',
  phone: '9944556677',
  address: '',
  gender: null,
  dob: null,
  keywords: [],
  createdAt: Timestamp.now(),
  createdBy: 'u',
  updatedAt: Timestamp.now(),
}
vi.mock('../../lib/firebase', () => ({ db: {}, isFirebaseConfigured: true }))
vi.mock('../../data/patientRepo', () => ({
  searchPatients: (_db: unknown, _c: string, q: { keyword: string }) => Promise.resolve(q.keyword === 'ravi' ? [ravi] : []),
}))
const { CustomerPicker } = await import('./CustomerPicker')

const visit = (id: string, patientId: string, name: string, token: number, ms: number, status: Visit['status'] = 'done') =>
  ({ id, patientId, patientName: name, patientCode: `P-${patientId}`, token, status, createdAt: Timestamp.fromMillis(ms) }) as Visit

describe('recentFromVisits', () => {
  it('lists each of today’s patients once, newest token first, skipping cancelled tokens', () => {
    const list = recentFromVisits([
      visit('a', 'p1', 'Lakshmi', 1, 1000),
      visit('b', 'p2', 'Ravi', 2, 2000),
      visit('c', 'p1', 'Lakshmi', 5, 5000), // evening token for the same patient
      visit('d', 'p3', 'Selvam', 3, 3000, 'cancelled'),
    ])
    expect(list.map((c) => [c.patientName, c.token])).toEqual([
      ['Lakshmi', 5],
      ['Ravi', 2],
    ])
  })
})

describe('CustomerPicker', () => {
  function setup(visits: Visit[] = []) {
    const onPick = vi.fn()
    render(
      <FakeAuth state={readyState('staff')}>
        <CustomerPicker todayVisits={visits} onPick={onPick} />
      </FakeAuth>,
    )
    return onPick
  }

  it('picks one of today’s OP patients with one tap', () => {
    const onPick = setup([visit('a', 'p1', 'Lakshmi Devi', 4, 1000)])
    fireEvent.click(screen.getByRole('button', { name: /4 · Lakshmi Devi/ }))
    expect(onPick).toHaveBeenCalledWith({ patientId: 'p1', patientName: 'Lakshmi Devi', patientCode: 'P-p1', token: 4 })
  })

  it('finds any patient by search', async () => {
    vi.useFakeTimers()
    const onPick = setup()
    fireEvent.change(screen.getByLabelText('Find patient'), { target: { value: 'ravi' } })
    await act(async () => vi.advanceTimersByTimeAsync(300))
    vi.useRealTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Choose' }))
    expect(onPick).toHaveBeenCalledWith({ patientId: '1', patientName: 'Ravi Kumar', patientCode: 'P-0001' })
  })

  it('offers a walk-in customer', () => {
    const onPick = setup()
    fireEvent.click(screen.getByRole('button', { name: /Walk-in customer/ }))
    expect(onPick).toHaveBeenCalledWith(WALK_IN_CUSTOMER)
  })
})
