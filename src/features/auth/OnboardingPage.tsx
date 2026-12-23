import { useEffect, useState } from 'react'
import { acceptInvite, createClinic, findInvitesForPhone } from '../../data/clinicRepo'
import type { ClinicProfile, Invite } from '../../domain/types'
import { db } from '../../lib/firebase'
import { formatPhone } from '../../lib/format'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import { friendlyError } from '../../lib/writes'
import { Button } from '../../ui/Button'
import { Card } from '../../ui/Card'
import { FullScreen, LoadingScreen } from '../../ui/FullScreen'
import { Notice } from '../../ui/Notice'
import { EMPTY_PROFILE } from '../../domain/validation'
import { ClinicProfileForm } from '../settings/ClinicProfileForm'
import { useAuth, type AppUser } from './AuthContext'

/** First sign-in: join a clinic that invited this number, or create a new clinic. */
export function OnboardingPage({ user }: { user: AppUser }) {
  const { signOut } = useAuth()
  const online = useOnlineStatus()
  const [invites, setInvites] = useState<Invite[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!db) return
    findInvitesForPhone(db, user.phone)
      .then(setInvites)
      .catch(() => setInvites([]))
  }, [user.phone])

  async function join(invite: Invite) {
    if (!db) return
    setBusy(invite.clinicId)
    setError('')
    try {
      await acceptInvite(db, user.uid, invite)
    } catch (err) {
      setError(friendlyError(err))
      setBusy(null)
    }
  }

  async function create(profile: ClinicProfile) {
    if (!db) return
    setBusy('create')
    setError('')
    try {
      await createClinic(db, { uid: user.uid, phone: user.phone, profile })
    } catch (err) {
      setError(friendlyError(err))
      setBusy(null)
    }
  }

  if (invites === null) return <LoadingScreen />

  const showForm = creating || invites.length === 0

  return (
    <FullScreen wide>
      {!online && (
        <div className="mb-4">
          <Notice tone="warning">You are offline. Setting up a clinic needs internet.</Notice>
        </div>
      )}
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}

      {invites.length > 0 && !creating && (
        <>
          <h1 className="text-2xl font-semibold">You have been invited</h1>
          <p className="mt-1 mb-5 text-sm text-stone-600">Join the clinic to start registering patients.</p>
          <div className="space-y-3">
            {invites.map((inv) => (
              <Card key={inv.clinicId}>
                <p className="font-semibold">{inv.clinicName}</p>
                <p className="mt-0.5 text-sm text-stone-600">Invited as {inv.role === 'owner' ? 'Owner' : 'Staff'} · {inv.name}</p>
                <Button className="mt-3" full busy={busy === inv.clinicId} disabled={!online || busy !== null} onClick={() => void join(inv)}>
                  Join {inv.clinicName}
                </Button>
              </Card>
            ))}
          </div>
          <Button variant="ghost" className="mt-4" onClick={() => setCreating(true)}>
            Set up my own clinic instead
          </Button>
        </>
      )}

      {showForm && (
        <>
          <h1 className="text-2xl font-semibold">Set up your clinic</h1>
          <p className="mt-1 mb-5 text-sm text-stone-600">
            Three details to start. Free for 30 days. You can change all of this later in Settings.
          </p>
          <Card>
            <ClinicProfileForm
              initial={EMPTY_PROFILE}
              submitLabel="Create clinic"
              busy={busy === 'create'}
              specialtyHint="Loads common services and fees for this specialty. You can edit them later."
              foldOptional
              onSubmit={(p) => void create(p)}
            />
          </Card>
        </>
      )}

      <p className="mt-6 text-center text-sm text-stone-600">
        Signed in as {formatPhone(user.phone)}.{' '}
        <button type="button" className="font-medium text-brand-700 underline" onClick={() => void signOut()}>
          Use another number
        </button>
      </p>
    </FullScreen>
  )
}
