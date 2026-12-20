import { initializeApp, type FirebaseApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, type Auth } from 'firebase/auth'
import {
  connectFirestoreEmulator,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'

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

  if (usingEmulators) {
    const host = import.meta.env.VITE_EMULATOR_HOST || '127.0.0.1'
    connectAuthEmulator(auth, `http://${host}:9099`, { disableWarnings: true })
    connectFirestoreEmulator(db, host, 8080)
    // The emulator accepts test phone numbers without a real reCAPTCHA.
    auth.settings.appVerificationDisabledForTesting = true
  }
}

export { app, auth, db }
