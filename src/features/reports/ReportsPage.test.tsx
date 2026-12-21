import { fireEvent, render, screen } from '@testing-library/react'
import { buildReport } from '../../domain/reports'
import { FakeAuth, readyState } from '../../test/fakeAuth'

const calls: { from: string; to: string; enabled: boolean }[] = []
vi.mock('../../lib/firebase', () => ({ db: {}, isFirebaseConfigured: true }))
vi.mock('./useReport', () => ({
  useReport: (from: string, to: string, enabled: boolean) => {
    calls.push({ from, to, enabled })
    return enabled ? { report: buildReport({ from, to, visits: [], bills: [], payments: [], expenses: [] }), payments: [], expenses: [] } : undefined
  },
}))
const { ReportsPage } = await import('./ReportsPage')

function renderAs(role: 'owner' | 'staff') {
  render(
    <FakeAuth state={readyState(role)}>
      <ReportsPage />
    </FakeAuth>,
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
})
