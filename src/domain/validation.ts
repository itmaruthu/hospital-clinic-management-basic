import { normalizeIndianPhone } from '../lib/format'
import type { ClinicProfile } from './types'

export type FieldErrors<T> = Partial<Record<keyof T, string>>

/** UPI IDs look like name@bank (letters, digits, dot, dash, underscore). */
export function isValidUpiId(value: string): boolean {
  return /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/.test(value.trim())
}

export function validateClinicProfile(p: ClinicProfile): FieldErrors<ClinicProfile> {
  const errors: FieldErrors<ClinicProfile> = {}
  if (!p.name.trim()) errors.name = 'Enter the clinic name'
  else if (p.name.trim().length > 80) errors.name = 'Keep the clinic name under 80 characters'
  if (!p.doctorName.trim()) errors.doctorName = "Enter the doctor's name"
  else if (p.doctorName.trim().length > 80) errors.doctorName = 'Keep the name under 80 characters'
  if (p.address.trim().length > 200) errors.address = 'Keep the address under 200 characters'
  if (p.phone.trim() && !normalizeIndianPhone(p.phone)) errors.phone = 'Enter a 10-digit mobile number'
  if (p.upiId.trim() && !isValidUpiId(p.upiId)) errors.upiId = 'UPI ID looks like name@bank'
  if (!Number.isInteger(p.sessionSplitHour) || p.sessionSplitHour < 10 || p.sessionSplitHour > 18) {
    errors.sessionSplitHour = 'Pick an hour between 10 AM and 6 PM'
  }
  return errors
}

/** Trims text fields and stores the clinic phone as 10 digits. */
export function cleanClinicProfile(p: ClinicProfile): ClinicProfile {
  return {
    ...p,
    name: p.name.trim(),
    doctorName: p.doctorName.trim(),
    address: p.address.trim(),
    phone: p.phone.trim() ? (normalizeIndianPhone(p.phone) ?? p.phone.trim()) : '',
    upiId: p.upiId.trim(),
    // Empty string means none, so saving clears a link from an earlier QR photo.
    upiUri: p.upiId.trim() ? (p.upiUri ?? '') : '',
  }
}

/** Converts a 10-digit mobile number to the +91 form Firebase Auth uses. */
export function toE164India(phone: string): string | null {
  const local = normalizeIndianPhone(phone)
  return local ? `+91${local}` : null
}

/** Starting values for the sign-up form. */
export const EMPTY_PROFILE: ClinicProfile = {
  name: '',
  doctorName: '',
  specialty: 'general',
  address: '',
  phone: '',
  upiId: '',
  upiUri: '',
  sessionSplitHour: 14,
}
