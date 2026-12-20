import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { LoadingScreen } from '../../ui/FullScreen'
import { useAuth } from './AuthContext'
import { LoginPage } from './LoginPage'
import { OnboardingPage } from './OnboardingPage'
import { AccessRemovedScreen, SetupNeededScreen } from './StatusScreens'

/** Shows sign-in / onboarding until the user belongs to an active clinic. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state } = useAuth()
  switch (state.status) {
    case 'unconfigured':
      return <SetupNeededScreen />
    case 'loading':
      return <LoadingScreen />
    case 'signedOut':
      return <LoginPage />
    case 'noClinic':
      return <OnboardingPage user={state.user} />
    case 'accessRemoved':
      return <AccessRemovedScreen />
    case 'ready':
      return <>{children}</>
  }
}

/** Settings screens are for owners; staff are sent back to Today. */
export function RequireOwner({ children }: { children: ReactNode }) {
  const { state } = useAuth()
  if (state.status !== 'ready' || state.member.role !== 'owner') return <Navigate to="/" replace />
  return <>{children}</>
}
