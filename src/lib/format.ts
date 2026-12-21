import { CURRENCY, LOCALE } from '../config/app'

const inr = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: CURRENCY,
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
})

/** Formats an amount in rupees using Indian digit grouping, e.g. ₹1,25,000. */
export function formatINR(amount: number): string {
  return inr.format(amount)
}

/** Strips spaces, dashes and an optional +91 / 0 prefix; returns 10 digits or null. */
export function normalizeIndianPhone(input: string): string | null {
  const digits = input.replace(/\D/g, '')
  const local = digits.length === 12 && digits.startsWith('91')
    ? digits.slice(2)
    : digits.length === 11 && digits.startsWith('0')
      ? digits.slice(1)
      : digits
  return /^[6-9]\d{9}$/.test(local) ? local : null
}

/** +919876543210 → "+91 98765 43210" for display. */
export function formatPhone(e164: string): string {
  return e164.replace(/^\+91(\d{5})(\d{5})$/, '+91 $1 $2')
}

/** 9876543210 → "98765 43210". */
export function formatLocalPhone(phone: string): string {
  return phone.replace(/^(\d{5})(\d{5})$/, '$1 $2')
}
