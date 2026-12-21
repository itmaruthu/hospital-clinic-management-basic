/**
 * Sends unexpected app errors to the platform admin (top-level `problems`
 * collection), so pilot issues are seen without the clinic having to explain
 * them. Only the error text, the screen path and the app version are sent —
 * never form contents or patient details.
 */
import { addDoc, collection, serverTimestamp } from 'firebase/firestore'
import { APP_VERSION } from '../config/app'
import { db } from './firebase'

const MAX_PER_SESSION = 5
const sent = new Set<string>()
let context: { uid: string; clinicId: string } | null = null

/** Called by the auth provider whenever the signed-in user or clinic changes. */
export function setProblemContext(next: { uid: string; clinicId: string } | null) {
  context = next
}

const IGNORE = [/ResizeObserver loop/i, /Script error\.?$/i, /Load failed$/i]

export function errorText(err: unknown): { message: string; stack: string } {
  if (err instanceof Error) return { message: `${err.name}: ${err.message}`, stack: err.stack ?? '' }
  return { message: typeof err === 'string' ? err : JSON.stringify(err) ?? String(err), stack: '' }
}

export function reportProblem(err: unknown, where = ''): void {
  if (!db || !context) return
  const { message, stack } = errorText(err)
  if (!message || IGNORE.some((r) => r.test(message))) return
  if (sent.has(message) || sent.size >= MAX_PER_SESSION) return
  sent.add(message)
  addDoc(collection(db, 'problems'), {
    message: message.slice(0, 500),
    stack: stack.slice(0, 2000),
    path: (where || window.location.pathname).slice(0, 200),
    version: APP_VERSION.slice(0, 40),
    clinicId: context.clinicId,
    uid: context.uid,
    userAgent: navigator.userAgent.slice(0, 300),
    at: serverTimestamp(),
  }).catch(() => undefined)
}

/** Catches errors that escape React (event handlers, promises). */
export function installProblemReporting(): void {
  window.addEventListener('error', (e) => reportProblem(e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => reportProblem(e.reason))
}
