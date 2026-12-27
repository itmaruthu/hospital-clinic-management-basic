import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { LandingPage } from './LandingPage'

describe('LandingPage', () => {
  it('says what the app is and sends every trial button to sign in', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/OP register, doctor’s desk, pharmacy and cash book/)
    const trial = screen.getAllByRole('link', { name: 'Start the 30-day free trial' })
    expect(trial.length).toBeGreaterThan(0)
    for (const link of trial) expect(link).toHaveAttribute('href', '/signin')
  })

  it('shows the three plans with the prices from the plan list', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    const plans = screen.getByRole('heading', { name: 'Plans' }).closest('section')!
    for (const [name, monthly, yearly] of [
      ['Basic', '₹499', '₹4,990'],
      ['Plus', '₹799', '₹7,990'],
      ['Pro', '₹999', '₹9,990'],
    ]) {
      const card = within(plans).getByRole('heading', { level: 3, name }).closest('li')!
      expect(card).toHaveTextContent(monthly + ' a month')
      expect(card).toHaveTextContent(`or ${yearly} a year`)
    }
    expect(screen.getAllByText(/After the trial, plans are ₹499, ₹799 or ₹999 a month/).length).toBeGreaterThan(0)
  })

  it('does not list features that exist as "not done yet"', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    const notYet = screen.getByRole('heading', { name: 'What it does not do yet' }).closest('section')!
    expect(notYet).not.toHaveTextContent(/Prescription|stock/i)
  })
})
