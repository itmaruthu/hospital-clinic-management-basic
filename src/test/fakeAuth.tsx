import { Timestamp } from 'firebase/firestore'
import type { ReactNode } from 'react'
import { AuthContext, type AuthContextValue, type AuthState } from '../features/auth/AuthContext'
import type { Clinic, Member, Role } from '../domain/types'

export const fakeClinic: Clinic = {
  id: 'clinic-1',
  name: 'Sri Lakshmi Clinic',
  doctorName: 'Dr. Priya',
  specialty: 'general',
  address: 'Main Road',
  phone: '9800000001',
  upiId: '',
  sessionSplitHour: 14,
  ownerUid: 'owner-1',
  plan: { status: 'trial', trialEndsAt: Timestamp.fromMillis(Date.now() + 10 * 86_400_000) },
  createdAt: Timestamp.now(),
}

export function fakeMember(role: Role): Member {
  return { uid: `${role}-1`, name: role === 'owner' ? 'Dr. Priya' : 'Ravi', phone: '+919800000001', role, active: true, joinedAt: Timestamp.now() }
}

export function readyState(role: Role = 'owner'): AuthState {
  const member = fakeMember(role)
  return { status: 'ready', user: { uid: member.uid, phone: member.phone }, clinic: fakeClinic, member }
}

export function FakeAuth({ state, children }: { state: AuthState; children: ReactNode }) {
  const value: AuthContextValue = { state, isAdmin: false, refreshClaims: async () => {}, signOut: async () => {} }
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
