import { useEffect, useSyncExternalStore } from 'react'
import { waitForPendingWrites } from 'firebase/firestore'
import { db } from './firebase'

/**
 * Whether entries made on this device are still waiting to reach the server.
 * Firestore keeps unsent writes on the device (even across app restarts);
 * `waitForPendingWrites` resolves once they have all been accepted.
 */
let pending = false
let checking = 0
const listeners = new Set<() => void>()

function set(value: boolean) {
  if (pending === value) return
  pending = value
  listeners.forEach((l) => l())
}

/** Re-checks for unsent writes. Shows "syncing" only if they take a moment, to avoid flicker. */
export function checkPendingWrites(): void {
  if (!db) return
  const run = ++checking
  let done = false
  const timer = setTimeout(() => {
    if (!done && run === checking) set(true)
  }, 400)
  waitForPendingWrites(db)
    .catch(() => undefined)
    .then(() => {
      done = true
      clearTimeout(timer)
      if (run === checking) set(false)
    })
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

/** True while some entries are saved only on this device. */
export function usePendingWrites(): boolean {
  useEffect(() => {
    checkPendingWrites()
    window.addEventListener('online', checkPendingWrites)
    return () => window.removeEventListener('online', checkPendingWrites)
  }, [])
  return useSyncExternalStore(subscribe, () => pending, () => false)
}
