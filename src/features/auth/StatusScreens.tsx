import { Button } from '../../ui/Button'
import { FullScreen } from '../../ui/FullScreen'
import { useAuth } from './AuthContext'

export function SetupNeededScreen() {
  return (
    <FullScreen>
      <h1 className="text-xl font-semibold">Cloud setup needed</h1>
      <p className="mt-2 text-sm text-slate-600">
        This copy of the app is not connected to Firebase yet. Add the Firebase keys to <code>.env.local</code>{' '}
        (see <code>.env.example</code>), or run <code>npm run emulators</code> and <code>npm run dev:local</code> to
        try it locally.
      </p>
    </FullScreen>
  )
}

export function AccessRemovedScreen() {
  const { signOut } = useAuth()
  return (
    <FullScreen>
      <h1 className="text-xl font-semibold">Access removed</h1>
      <p className="mt-2 mb-6 text-sm text-slate-600">
        Your access to this clinic has been turned off. Please contact the clinic owner.
      </p>
      <Button variant="secondary" full onClick={() => void signOut()}>
        Sign out
      </Button>
    </FullScreen>
  )
}
