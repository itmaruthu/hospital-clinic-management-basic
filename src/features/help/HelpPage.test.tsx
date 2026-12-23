import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { FakeAuth, readyState } from '../../test/fakeAuth'

const sent: { by: unknown; message: string }[] = []
vi.mock('../../lib/firebase', () => ({ db: {}, isFirebaseConfigured: true }))
vi.mock('../../data/feedbackRepo', () => ({
  FEEDBACK_MAX: 1000,
  sendFeedback: async (_db: unknown, _clinic: unknown, by: unknown, message: string) => {
    sent.push({ by, message })
  },
}))
const { HelpPage } = await import('./HelpPage')

function renderAs(role: 'owner' | 'staff') {
  render(
    <FakeAuth state={readyState(role)}>
      <HelpPage />
    </FakeAuth>,
  )
}

describe('HelpPage', () => {
  it('sends feedback with who sent it, and asks for text first', async () => {
    renderAs('staff')
    await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    expect(screen.getByText('Write a few words first.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText(/What is slow, confusing/), 'Need a receipt print')
    await userEvent.click(screen.getByRole('button', { name: 'Send feedback' }))
    expect(await screen.findByText(/Sent\. Thank you\./)).toBeInTheDocument()
    expect(sent).toEqual([{ by: { uid: 'staff-1', name: 'Ravi', role: 'staff' }, message: 'Need a receipt print' }])
  })

  it('hides owner-only how-tos from staff', () => {
    renderAs('staff')
    expect(screen.queryByText('Closing the day')).not.toBeInTheDocument()
    expect(screen.getByText('No internet')).toBeInTheDocument()
  })

  it('shows the app version for support', () => {
    renderAs('owner')
    expect(screen.getByText('Closing the day')).toBeInTheDocument()
    expect(document.querySelector('[data-version]')?.textContent).toMatch(/\d+\.\d+\.\d+/)
  })
})
