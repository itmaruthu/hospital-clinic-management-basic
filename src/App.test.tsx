import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import App from './App'

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App shell', () => {
  it('opens on Today and navigates to Patients', async () => {
    renderAt('/')
    expect(screen.getByRole('heading', { name: "Today's OP" })).toBeInTheDocument()

    // Mobile bottom bar and desktop sidebar both render in jsdom; use the first link.
    await userEvent.click(screen.getAllByRole('link', { name: 'Patients' })[0])
    expect(screen.getByRole('heading', { name: 'Patients' })).toBeInTheDocument()
  })

  it('shows a not-found page for unknown routes', () => {
    renderAt('/nope')
    expect(screen.getByText('Page not found')).toBeInTheDocument()
  })
})
