import { createContext, useContext } from 'react'
import type { Clinic, Member } from '../../domain/types'

/** The signed-in login. Phone is +91XXXXXXXXXX. */
export interface AppUser {
  uid: string
  phone: string
}

export type AuthState =
  | { status: 'unconfigured' }
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'noClinic'; user: AppUser }
  | { status: 'accessRemoved'; user: AppUser }
  | { status: 'ready'; user: AppUser; clinic: Clinic; member: Member }

export interface AuthContextValue {
  state: AuthState
  /** Platform admin (custom claim `admin`); undefined while checking. */
  isAdmin: boolean | undefined
  /** Re-reads the login's claims, e.g. right after being made admin. */
  refreshClaims: () => Promise<void>
  signOut: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** For screens inside the app: the signed-in user's clinic and membership. */
export function useClinic() {
  const { state, signOut } = useAuth()
  if (state.status !== 'ready') throw new Error('useClinic needs a signed-in clinic member')
  // `actor` is who the activity log names for changes made from this device.
  return { ...state, isOwner: state.member.role === 'owner', actor: { uid: state.user.uid, name: state.member.name }, signOut }
}
