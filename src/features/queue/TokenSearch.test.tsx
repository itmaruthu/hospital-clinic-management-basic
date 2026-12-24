import { act, render, screen } from '@testing-library/react'
import { fireEvent } from '@testing-library/react'
import { Timestamp } from 'firebase/firestore'
import { MemoryRouter } from 'react-router-dom'
import type { Patient } from '../../domain/types'
import { FakeAuth, readyState } from '../../test/fakeAuth'

const patients: Record<string, Patient[]> = {}
function p(id: string, name: string): Patient {
  const t = Timestamp.now()
  return {
    id,
    code: `P-000${id}`,
    name,
    phone: '',
    address: '',
    gender: null,
    dob: null,
    keywords: [],
    createdAt: t,
    createdBy: 'u',
    updatedAt: t,
  }
}
patients.ravi = [p('1', 'Ravi Kumar')]
patients.lakshmi = [p('2', 'Lakshmi Devi')]

vi.mock('../../lib/firebase', () => ({ db: {}, isFirebaseConfigured: true }))
vi.mock('../../data/patientRepo', () => ({
  searchPatients: (_db: unknown, _c: string, q: { keyword: string }) => Promise.resolve(patients[q.keyword] ?? []),
}))

const { TokenSearch } = await import('./TokenSearch')

describe('TokenSearch', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('never shows the previous search’s patients while a new search is being typed', async () => {
    const onGive = vi.fn()
    render(
      <FakeAuth state={readyState()}>
        <MemoryRouter>
          <TokenSearch sessionVisits={[]} busyPatientId={null} onGive={onGive} />
        </MemoryRouter>
      </FakeAuth>,
    )
    const box = screen.getByLabelText('Find patient to give a token')

    fireEvent.change(box, { target: { value: 'ravi' } })
    await act(async () => vi.advanceTimersByTimeAsync(300))
    expect(screen.getByText('Ravi Kumar')).toBeInTheDocument()

    // Type a different name; before the search settles, Ravi must disappear.
    fireEvent.change(box, { target: { value: 'lakshmi' } })
    expect(screen.queryByText('Ravi Kumar')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Give token' })).not.toBeInTheDocument()

    await act(async () => vi.advanceTimersByTimeAsync(300))
    expect(screen.getByText('Lakshmi Devi')).toBeInTheDocument()
  })
})
