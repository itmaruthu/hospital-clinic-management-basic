import { doc, onSnapshot, setDoc, type Firestore, type Unsubscribe } from 'firebase/firestore'

export interface SelfTokenConfig {
  on: boolean
  secret: string
}

const ref = (db: Firestore, clinicId: string) => doc(db, 'clinics', clinicId, 'private', 'selfToken')

export function watchSelfToken(
  db: Firestore,
  clinicId: string,
  cb: (c: SelfTokenConfig | null) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(ref(db, clinicId), (s) => cb(s.exists() ? (s.data() as SelfTokenConfig) : null), onError)
}

/** Owner: turn self-token on or off, or change the secret (today's QR stops working). */
export function saveSelfToken(db: Firestore, clinicId: string, config: SelfTokenConfig): Promise<void> {
  return setDoc(ref(db, clinicId), config)
}
