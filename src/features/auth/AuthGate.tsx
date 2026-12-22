import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { LandingPage } from '../landing/LandingPage'
import { LoadingScreen } from '../../ui/FullScreen'
import { useAuth } from './AuthContext'
import { LoginPage } from './LoginPage'
import { OnboardingPage } from './OnboardingPage'
import { AccessRemovedScreen, SetupNeededScreen } from './StatusScreens'

/** Shows sign-in / onboarding until the user belongs to an active clinic. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { state } = useAuth()
  const { pathname } = useLocation()
  switch (state.status) {
    case 'unconfigured':
      return <SetupNeededScreen />
    case 'loading':
      return <LoadingScreen />
    case 'signedOut':
      // The home address explains the product to newcomers; every other address asks to sign in.
      return pathname === '/' ? <LandingPage /> : <LoginPage />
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
