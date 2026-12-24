import { fireEvent, render, screen } from '@testing-library/react'
import { buildReport } from '../../domain/reports'
import { MemoryRouter } from 'react-router-dom'
import { Timestamp } from 'firebase/firestore'
import { FakeAuth, readyState } from '../../test/fakeAuth'

const calls: { from: string; to: string; enabled: boolean }[] = []
vi.mock('../../lib/firebase', () => ({ db: {}, isFirebaseConfigured: true }))
vi.mock('./useReport', () => ({
  useReport: (from: string, to: string, enabled: boolean) => {
    calls.push({ from, to, enabled })
    return enabled ? { report: buildReport({ from, to, visits: [], bills: [], payments: [], expenses: [] }), visits: [], bills: [], payments: [], expenses: [] } : undefined
  },
  usePeriodNet: () => ({ income: 0, expenses: 0, profit: 0 }),
}))
vi.mock('../stock/useStock', () => ({ useMedicines: () => [] }))
const { ReportsPage } = await import('./ReportsPage')

function renderAs(role: 'owner' | 'staff', tier?: 'basic' | 'pro') {
  const state = readyState(role)
  if (tier && state.status === 'ready') {
    const day = 86_400_000
    state.clinic = {
      ...state.clinic,
      plan: { status: 'active', tier, trialEndsAt: Timestamp.fromMillis(Date.now() - 40 * day), paidUntil: Timestamp.fromMillis(Date.now() + 30 * day) },
    }
  }
  render(
    <MemoryRouter>
      <FakeAuth state={state}>
        <ReportsPage />
      </FakeAuth>
    </MemoryRouter>,
  )
}

describe('ReportsPage', () => {
  beforeEach(() => {
    calls.length = 0
  })

  it('is for the owner only', () => {
    renderAs('staff')
    expect(screen.getByText(/only the clinic owner can see them/)).toBeInTheDocument()
    expect(calls.every((c) => !c.enabled)).toBe(true)
  })

  it('shows the day close with share and export', () => {
    renderAs('owner')
    expect(screen.getByRole('heading', { name: /Day close:/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href')).toContain('https://wa.me/?text=')
    expect(screen.getByRole('button', { name: 'Download day-wise (Excel)' })).toBeInTheDocument()
  })

  it('checks chosen dates before loading anything', () => {
    renderAs('owner')
    fireEvent.click(screen.getByRole('radio', { name: 'Choose dates' }))
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-12-01' } })
    expect(screen.getByText('Choose up to 92 days at a time')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-05' } })
    expect(screen.getByText('The start date is after the end date')).toBeInTheDocument()
    expect(calls.at(-1)!.enabled).toBe(false)
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-01' } })
    expect(screen.getByRole('heading', { name: /Summary:/ })).toBeInTheDocument()
    expect(screen.getByRole('table')).toBeInTheDocument()
  })

  it("gives Basic and Plus today's day close only; other periods and downloads are Pro", () => {
    renderAs('owner', 'basic')
    expect(screen.getByRole('heading', { name: /Day close:/ })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Share on WhatsApp' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Download day-wise (Excel)' })).toBeNull()
    expect(screen.queryByRole('radio', { name: 'Choose dates' })).toBeNull()
    expect(screen.getByRole('link', { name: /See Pro/ })).toBeInTheDocument()
  })
})
