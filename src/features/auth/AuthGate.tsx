import { useEffect, type ReactNode } from 'react'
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
  // Remember on this device that someone is signed in, so index.html skips the pre-rendered public page.
  useEffect(() => {
    if (state.status === 'loading' || state.status === 'unconfigured') return
    rememberSession(state.status !== 'signedOut')
  }, [state.status])
  switch (state.status) {
    case 'unconfigured':
      return <SetupNeededScreen />
    case 'loading':
      // A newcomer on the home address already sees the pre-rendered public page; keep showing it
      // while sign-in is checked, instead of swapping it for a spinner and back.
      return pathname === '/' && !hasSession() ? <LandingPage /> : <LoadingScreen />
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

const SESSION_KEY = 'medflow.session'

function hasSession(): boolean {
  try {
    return localStorage.getItem(SESSION_KEY) === '1'
  } catch {
    return false
  }
}

function rememberSession(signedIn: boolean) {
  try {
    if (signedIn) localStorage.setItem(SESSION_KEY, '1')
    else localStorage.removeItem(SESSION_KEY)
  } catch {
    // Private mode: the public page may flash briefly for a signed-in user; nothing breaks.
  }
}

/** Settings screens are for owners; staff are sent back to Today. */
export function RequireOwner({ children }: { children: ReactNode }) {
  const { state } = useAuth()
  if (state.status !== 'ready' || state.member.role !== 'owner') return <Navigate to="/" replace />
  return <>{children}</>
}
