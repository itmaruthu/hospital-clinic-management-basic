import { useEffect, useState } from 'react'
import type { Unsubscribe } from 'firebase/firestore'

/**
 * Subscribes to a live Firestore value identified by `key` and returns it,
 * or undefined while loading. Data loaded for an older key is never returned.
 * Pass key = null to skip.
 */
export function useLive<T>(key: string | null, subscribe: (set: (value: T) => void) => Unsubscribe | undefined): T | undefined {
  const [state, setState] = useState<{ key: string; value: T } | null>(null)
  useEffect(() => {
    if (key === null) return
    return subscribe((value) => setState({ key, value }))
    // `subscribe` is recreated every render; `key` fully describes what it loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state && state.key === key ? state.value : undefined
}
