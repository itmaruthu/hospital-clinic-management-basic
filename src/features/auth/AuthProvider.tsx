import { onAuthStateChanged, signOut as fbSignOut } from 'firebase/auth'
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { watchClinic, watchMember, watchUserClinic } from '../../data/clinicRepo'
import type { Clinic, Member, UserClinic } from '../../domain/types'
import { auth, db, isFirebaseConfigured } from '../../lib/firebase'
import { setProblemContext } from '../../lib/problemReports'
import { AuthContext, type AppUser, type AuthState } from './AuthContext'

/** A loaded value tagged with the key it was loaded for, so stale data from a previous user is never shown. */
interface Keyed<T> {
  key: string
  value: T
}

function current<T>(loaded: Keyed<T> | null, key: string): T | undefined {
  return loaded && loaded.key === key ? loaded.value : undefined
}

/**
 * Tracks sign-in and the user's clinic: auth user → userClinics/{uid} pointer
 * → clinic + member documents. All are live, so changes made on another device
 * (e.g. owner deactivating a staff member) apply immediately.
 */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null | undefined>(undefined)
  const [pointer, setPointer] = useState<Keyed<UserClinic | null> | null>(null)
  const [clinic, setClinic] = useState<Keyed<Clinic | null> | null>(null)
  const [member, setMember] = useState<Keyed<Member | null> | null>(null)

  useEffect(() => {
    if (!auth) return
    return onAuthStateChanged(auth, (u) => setUser(u ? { uid: u.uid, phone: u.phoneNumber ?? '' } : null))
  }, [])

  const uid = user?.uid ?? null
  const [claims, setClaims] = useState<Keyed<boolean> | null>(null)
  const readClaims = useCallback(async (force: boolean) => {
    const u = auth?.currentUser
    if (!u) return
    const admin = await u.getIdTokenResult(force).then((t) => t.claims.admin === true, () => false)
    setClaims({ key: u.uid, value: admin })
  }, [])
  useEffect(() => {
    const u = auth?.currentUser
    if (!uid || !u) return
    let live = true
    u.getIdTokenResult().then(
      (t) => live && setClaims({ key: uid, value: t.claims.admin === true }),
      () => live && setClaims({ key: uid, value: false }),
    )
    return () => {
      live = false
    }
  }, [uid])
  const isAdmin = uid ? current(claims, uid) : false
  useEffect(() => {
    if (!db || !uid) return
    return watchUserClinic(
      db,
      uid,
      (value) => setPointer({ key: uid, value }),
      () => setPointer({ key: uid, value: null }),
    )
  }, [uid])

  const clinicId = uid ? (current(pointer, uid)?.clinicId ?? null) : null
  const clinicKey = `${uid}/${clinicId}`
  useEffect(() => {
    if (!db || !uid || !clinicId) return
    const key = `${uid}/${clinicId}`
    // Permission errors here mean the owner removed this user's access.
    const stopClinic = watchClinic(db, clinicId, (value) => setClinic({ key, value }), () => setClinic({ key, value: null }))
    const stopMember = watchMember(db, clinicId, uid, (value) => setMember({ key, value }), () => setMember({ key, value: null }))
    return () => {
      stopClinic()
      stopMember()
    }
  }, [uid, clinicId])

  const state = useMemo<AuthState>(() => {
    if (!isFirebaseConfigured) return { status: 'unconfigured' }
    if (user === undefined) return { status: 'loading' }
    if (user === null) return { status: 'signedOut' }

    const ptr = current(pointer, user.uid)
    if (ptr === undefined) return { status: 'loading' }
    if (ptr === null) return { status: 'noClinic', user }

    const c = current(clinic, clinicKey)
    const m = current(member, clinicKey)
    if (c === undefined || m === undefined) return { status: 'loading' }
    if (!c || !m || !m.active) return { status: 'accessRemoved', user }
    return { status: 'ready', user, clinic: c, member: m }
  }, [user, pointer, clinic, member, clinicKey])

  // Problem reports say which clinic and login they came from.
  useEffect(() => {
    setProblemContext(state.status === 'ready' ? { uid: state.user.uid, clinicId: state.clinic.id } : user ? { uid: user.uid, clinicId: '' } : null)
  }, [state, user])

  const value = useMemo(
    () => ({
      state,
      isAdmin,
      refreshClaims: () => readClaims(true),
      signOut: async () => {
        if (auth) await fbSignOut(auth)
      },
    }),
    [state, isAdmin, readClaims],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
