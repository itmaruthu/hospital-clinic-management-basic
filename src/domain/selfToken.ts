/**
 * Patient self-token (Pro): a QR in the waiting room opens a page where a patient
 * types their name and phone and gets a token, without logging in. The QR changes
 * every day (a code made from the clinic's secret and the date), so a photo of it
 * stops working the next day. A Cloud Function checks the code and the limits and
 * writes the token; patients never write to the database directly.
 * Shared by the app (to show the QR) and the Cloud Function (to check it).
 */
import { normalizeIndianPhone } from '../lib/format'

/** Self tokens a clinic accepts in one hour, to stop a flood of fake ones. */
export const SELF_TOKENS_PER_HOUR = 40

const b64url = (bytes: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')

/** Today's code for the QR: HMAC-SHA256 of clinic and date with the clinic's secret, shortened. */
export async function selfTokenCode(secret: string, clinicId: string, date: string): Promise<string> {
  const enc = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(`${clinicId}|${date}`))
  return b64url(sig).slice(0, 16)
}

/** A new secret for a clinic: 24 random bytes. Changing it makes today's QR stop working. */
export function newSelfTokenSecret(): string {
  return b64url(crypto.getRandomValues(new Uint8Array(24)).buffer)
}

export function selfTokenUrl(origin: string, clinicId: string, code: string): string {
  return `${origin}/t/${encodeURIComponent(clinicId)}?c=${encodeURIComponent(code)}`
}

export interface SelfTokenInput {
  name: string
  phone: string
}

/** Checks what the patient typed; the Cloud Function checks it again. */
export function checkSelfTokenInput(
  name: string,
  phone: string,
): { value: SelfTokenInput | null; errors: { name?: string; phone?: string } } {
  const errors: { name?: string; phone?: string } = {}
  const n = name.trim().replace(/\s+/g, ' ')
  if (n.length < 2) errors.name = 'Enter your name'
  else if (n.length > 80) errors.name = 'Keep the name under 80 letters'
  else if (!/^[\p{L}\p{M} .'-]+$/u.test(n)) errors.name = 'Use letters only'
  const p = normalizeIndianPhone(phone)
  if (!p) errors.phone = 'Enter a 10-digit mobile number'
  return { value: Object.keys(errors).length ? null : { name: n, phone: p! }, errors }
}

/** Same person on a shared family phone: names equal ignoring case and spaces. */
export function sameName(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  return norm(a) === norm(b)
}

/** Ids of the limit records: one token per phone per session (and doctor); a count per clinic hour. */
export const selfTokenIds = (date: string, session: string, phone: string, doctorId: string, hour: number) => ({
  perPhone: `${date}-${session}-${doctorId}-${phone}`,
  perHour: `hour-${date}-${String(hour).padStart(2, '0')}`,
})
