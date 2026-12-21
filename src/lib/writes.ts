/**
 * Firestore applies writes to the on-device cache immediately, but the promise
 * only resolves once the server confirms. Offline, that can take hours, so the
 * UI treats an offline write as "saved on this device" and moves on.
 */
import { checkPendingWrites } from './syncStatus'

export type WriteResult = 'synced' | 'queued'

export async function runWrite(write: Promise<unknown>, online: boolean): Promise<WriteResult> {
  if (!online) {
    write.catch((err: unknown) => console.error('Queued write was rejected when it synced', err))
    checkPendingWrites()
    return 'queued'
  }
  await write
  return 'synced'
}

/** Short, user-facing message for Firebase errors. */
export function friendlyError(err: unknown): string {
  const code = typeof err === 'object' && err && 'code' in err ? String((err as { code: unknown }).code) : ''
  switch (code) {
    case 'permission-denied':
      return 'You do not have permission to do this. Ask the clinic owner.'
    case 'unavailable':
      return 'Cannot reach the server. Check the internet connection and try again.'
    case 'auth/invalid-phone-number':
      return 'Enter a valid 10-digit mobile number.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.'
    case 'auth/invalid-verification-code':
      return 'That OTP is not correct. Check the SMS and try again.'
    case 'auth/code-expired':
      return 'This OTP has expired. Tap "Resend OTP".'
    case 'auth/network-request-failed':
      return 'No internet connection. Sign-in needs internet.'
    case 'auth/quota-exceeded':
      return 'SMS limit reached for today. Please try again later.'
    default:
      return 'Something went wrong. Please try again.'
  }
}
