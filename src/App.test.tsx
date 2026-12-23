import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { AppRoutes } from './AppRoutes'
import { AuthGate } from './features/auth/AuthGate'
import type { AuthState } from './features/auth/AuthContext'
import { FakeAuth, readyState } from './test/fakeAuth'

function renderApp(path: string, state: AuthState = readyState()) {
  return render(
    <FakeAuth state={state}>
      <MemoryRouter initialEntries={[path]}>
        <AuthGate>
          <AppRoutes />
        </AuthGate>
      </MemoryRouter>
    </FakeAuth>,
  )
}

describe('App shell', () => {
  it('opens on Today with the clinic name and navigates to Patients', async () => {
    renderApp('/')
    expect(screen.getByRole('heading', { name: "Today's OP" })).toBeInTheDocument()
    expect(screen.getByText('Sri Lakshmi Clinic')).toBeInTheDocument()

    // Mobile bottom bar and desktop sidebar both render in jsdom; use the first link.
    await userEvent.click(screen.getAllByRole('link', { name: 'Patients' })[0])
    expect(screen.getByRole('heading', { name: 'Patients' })).toBeInTheDocument()
  })

  it('shows a not-found page for unknown routes', () => {
    renderApp('/nope')
    expect(screen.getByText('Page not found')).toBeInTheDocument()
  })
})

describe('auth gate', () => {
  it('shows the public page at the home address when signed out', () => {
    renderApp('/', { status: 'signedOut' })
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/OP register/)
    expect(screen.getAllByRole('link', { name: 'Start the 30-day free trial' })[0]).toHaveAttribute('href', '/signin')
  })

  it('shows sign-in at any other address when signed out', () => {
    renderApp('/signin', { status: 'signedOut' })
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    expect(screen.getByLabelText('Mobile number')).toBeInTheDocument()
  })

  it('shows the access-removed screen for deactivated staff', () => {
    renderApp('/', { status: 'accessRemoved', user: { uid: 'u', phone: '+919800000003' } })
    expect(screen.getByRole('heading', { name: 'Access removed' })).toBeInTheDocument()
  })

  it('shows setup instructions when Firebase is not configured', () => {
    renderApp('/', { status: 'unconfigured' })
    expect(screen.getByRole('heading', { name: 'Cloud setup needed' })).toBeInTheDocument()
  })
})

describe('roles', () => {
  it('shows settings links to owners', () => {
    renderApp('/more', readyState('owner'))
    expect(screen.getByRole('link', { name: /Staff/ })).toBeInTheDocument()
  })

  it('hides settings from staff and redirects them away from settings pages', () => {
    renderApp('/more', readyState('staff'))
    expect(screen.queryByRole('link', { name: /Services & fees/ })).not.toBeInTheDocument()
  })

  it('redirects staff who open a settings URL directly', () => {
    renderApp('/settings/staff', readyState('staff'))
    expect(screen.getByRole('heading', { name: "Today's OP" })).toBeInTheDocument()
  })
})
