import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signOut, type Auth } from 'firebase/auth'
import {
  clearIndexedDbPersistence,
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  terminate,
  waitForPendingWrites,
  type Firestore,
} from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, type Functions } from 'firebase/functions'

/**
 * Local development can run fully offline against the Firebase emulators
 * (`npm run emulators` + `npm run dev:local`), using a demo project that
 * needs no real Firebase account.
 */
export const usingEmulators = import.meta.env.VITE_USE_EMULATORS === 'true'

const envConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
}

const demoConfig = {
  apiKey: 'demo-api-key',
  authDomain: 'demo-clinicdesk.firebaseapp.com',
  projectId: 'demo-clinicdesk',
  appId: 'demo-app-id',
}

const config = usingEmulators && !envConfig.apiKey ? demoConfig : envConfig

/** True once Firebase keys are set (see .env.example), or when using the emulators. */
export const isFirebaseConfigured = Boolean(config.apiKey && config.projectId && config.appId)

let app: FirebaseApp | undefined
let functions: Functions | undefined
let auth: Auth | undefined
let db: Firestore | undefined

if (isFirebaseConfigured) {
  app = initializeApp(config)
  auth = getAuth(app)
  // Offline-first: reads and writes go to an on-device cache (IndexedDB) and
  // sync with the server when online. Works across multiple open tabs.
  db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  })
  // Cloud Functions (patient self-token) run in Mumbai, near the clinics.
  functions = getFunctions(app, 'asia-south1')

  if (usingEmulators) {
    const host = import.meta.env.VITE_EMULATOR_HOST || '127.0.0.1'
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
    connectFirestoreEmulator(db, host, 8080)
    connectFunctionsEmulator(functions, host, 5001)
    // The emulator accepts test phone numbers without a real reCAPTCHA.
    auth.settings.appVerificationDisabledForTesting = true
  }
}

export { app, auth, db, functions }

/**
 * Signs out and removes this device's offline copy of the clinic's records, so the
 * next person to use the browser can't read patients or bills from its storage.
 * Returns false, without signing out, if entries are still waiting to sync and the
 * user chooses to keep them: signing out would throw them away.
 */
export async function signOutAndClearDevice(confirmLoss: () => boolean = () => window.confirm(UNSYNCED_WARNING)): Promise<boolean> {
  if (db) {
    const synced = await Promise.race([waitForPendingWrites(db).then(() => true), new Promise<boolean>((r) => setTimeout(() => r(false), 3000))])
    if (!synced && !confirmLoss()) return false
  }
  if (auth) await signOut(auth)
  if (db) {
    await terminate(db)
    // Fails if the app is open in another tab; that tab keeps the data until it is closed.
    await clearIndexedDbPersistence(db).catch(() => undefined)
  }
  // A fresh start: the terminated database can't be used again on this page.
  window.location.assign('/')
  return true
}

export const UNSYNCED_WARNING =
  'Some entries have not reached the internet yet. If you sign out now they will be lost from this phone. Sign out anyway?'
