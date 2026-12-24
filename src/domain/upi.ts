/**
 * UPI payment QR codes. A QR holds a `upi://pay?...` link; any UPI app (GPay,
 * PhonePe, Paytm, BHIM) opens it with the payee and amount filled in.
 * The app never learns whether the payment went through: staff check their own
 * UPI app before saving the bill.
 */
import type { Paise } from './billing'
import { isValidUpiId } from './validation'

export interface UpiPayee {
  upiId: string
  /** Shown to the patient in their UPI app. */
  name: string
  /** The link read from the clinic's own QR stand, if they uploaded one. Keeps merchant details (mc, mode…). */
  uri?: string
}

/** The clinic's UPI details for a payment QR, or null when no valid UPI ID is set. */
export function clinicPayee(clinic: { name: string; upiId?: string; upiUri?: string }): UpiPayee | null {
  const upiId = clinic.upiId?.trim() ?? ''
  if (!isValidUpiId(upiId)) return null
  return { upiId, name: clinic.name, uri: clinic.upiUri || undefined }
}

export interface ParsedUpi {
  upiId: string
  payeeName: string
  /** The link without amount or note, ready to store. */
  uri: string
}

// Per-payment fields we always set ourselves.
const PER_PAYMENT = new Set(['am', 'tn', 'cu', 'tr', 'tid', 'url'])

function params(uri: string): [string, string][] | null {
  const m = /^upi:\/\/pay\?(.*)$/i.exec(uri.trim())
  if (!m) return null
  const out: [string, string][] = []
  for (const part of m[1].split('&')) {
    if (!part) continue
    const i = part.indexOf('=')
    const key = (i < 0 ? part : part.slice(0, i)).toLowerCase()
    let value = i < 0 ? '' : part.slice(i + 1)
    try {
      value = decodeURIComponent(value.replace(/\+/g, ' '))
    } catch {
      return null
    }
    out.push([key, value])
  }
  return out
}

// Like printed QR stands: '@' stays as it is; spaces become %20, never '+'.
const enc = (v: string) => encodeURIComponent(v).replace(/%40/g, '@')
const build = (pairs: [string, string][]) => 'upi://pay?' + pairs.map(([k, v]) => `${k}=${enc(v)}`).join('&')

/** Reads a UPI QR's text. Null if it is not a UPI payment link with a valid UPI ID. */
export function parseUpiUri(text: string): ParsedUpi | null {
  const pairs = params(text)
  if (!pairs) return null
  const pa = pairs.find(([k]) => k === 'pa')?.[1] ?? ''
  if (!isValidUpiId(pa)) return null
  const kept = pairs.filter(([k]) => !PER_PAYMENT.has(k))
  const uri = build(kept)
  if (uri.length > 300) return null
  return { upiId: pa, payeeName: pairs.find(([k]) => k === 'pn')?.[1] ?? '', uri }
}

/** The link for one payment: the clinic's UPI ID with this amount and a short note. */
export function upiPayUri(payee: UpiPayee, amount: Paise, note: string): string {
  const fromQr = payee.uri ? params(payee.uri) : null
  const base: [string, string][] =
    fromQr && fromQr.find(([k]) => k === 'pa')?.[1] === payee.upiId
      ? fromQr.filter(([k]) => !PER_PAYMENT.has(k))
      : [
          ['pa', payee.upiId],
          ['pn', payee.name.slice(0, 50)],
        ]
  const pairs: [string, string][] = [...base, ['am', (amount / 100).toFixed(2)], ['cu', 'INR']]
  const tn = note.trim().slice(0, 40)
  if (tn) pairs.push(['tn', tn])
  return build(pairs)
}
