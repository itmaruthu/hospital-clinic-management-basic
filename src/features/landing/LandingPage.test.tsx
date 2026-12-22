import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LandingPage } from './LandingPage'

describe('LandingPage', () => {
  it('says what the app is and sends every trial button to sign in', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/OP register, cash book and pharmacy book/)
    const trial = screen.getAllByRole('link', { name: 'Start the 30-day free trial' })
    expect(trial.length).toBeGreaterThan(0)
    for (const link of trial) expect(link).toHaveAttribute('href', '/signin')
  })

  it('does not show a price until one is set', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/₹\d/)).toBeNull()
    expect(screen.getAllByText(/price is told to you before the trial ends/).length).toBeGreaterThan(0)
  })
})
