import { normalizeIndianPhone } from '../lib/format'
import { localDateKey } from '../lib/session'

export type Gender = 'male' | 'female' | 'other'

/** What reception types in. Mirrors the notebook: name and phone (required), address (+ optional age/gender). */
export interface PatientInput {
  name: string
  phone: string
  address: string
  gender: Gender | null
  ageYears: string
  ageMonths: string
}

export const EMPTY_PATIENT: PatientInput = {
  name: '',
  phone: '',
  address: '',
  gender: null,
  ageYears: '',
  ageMonths: '',
}

export type PatientErrors = Partial<Record<keyof PatientInput, string>>

export function validatePatient(p: PatientInput): PatientErrors {
  const e: PatientErrors = {}
  const name = p.name.trim()
  if (!name) e.name = "Enter the patient's name"
  else if (name.length > 80) e.name = 'Keep the name under 80 characters'
  if (!p.phone.trim()) e.phone = 'Enter the mobile number (a family member’s number is fine)'
  else if (!normalizeIndianPhone(p.phone)) e.phone = 'Enter a 10-digit mobile number'
  if (p.address.trim().length > 200) e.address = 'Keep the address under 200 characters'
  if (p.ageYears.trim() && !/^\d{1,3}$/.test(p.ageYears.trim())) e.ageYears = 'Enter age in years'
  else if (Number(p.ageYears) > 120) e.ageYears = 'Age looks too high'
  if (p.ageMonths.trim() && (!/^\d{1,2}$/.test(p.ageMonths.trim()) || Number(p.ageMonths) > 11)) {
    e.ageMonths = 'Months must be 0–11'
  }
  return e
}

/**
 * Age is stored as an approximate date of birth so it stays correct next year.
 * Returns YYYY-MM-DD, or null if no age was entered.
 */
export function dobFromAge(ageYears: string, ageMonths: string, today = new Date()): string | null {
  if (!ageYears.trim() && !ageMonths.trim()) return null
  const d = new Date(today.getFullYear(), today.getMonth(), 1)
  d.setMonth(d.getMonth() - (Number(ageYears || 0) * 12 + Number(ageMonths || 0)))
  return localDateKey(d)
}

/** Whole years and remaining months between an approximate DOB and today. */
export function ageFromDob(dob: string, today = new Date()): { years: number; months: number } {
  const [y, m] = dob.split('-').map(Number)
  const total = Math.max(0, (today.getFullYear() - y) * 12 + (today.getMonth() + 1 - m))
  return { years: Math.floor(total / 12), months: total % 12 }
}

/** "34 y", "1 y 3 m", "8 m". Children under 5 show months as well. */
export function formatAge(dob: string | null, today = new Date()): string {
  if (!dob) return ''
  const { years, months } = ageFromDob(dob, today)
  if (years === 0) return `${months} m`
  if (years < 5 && months > 0) return `${years} y ${months} m`
  return `${years} y`
}

export const GENDER_LABEL: Record<Gender, string> = { male: 'Male', female: 'Female', other: 'Other' }
export const GENDER_SHORT: Record<Gender, string> = { male: 'M', female: 'F', other: 'O' }

/** "34 y · F" for lists. */
export function patientSummary(p: { dob: string | null; gender: Gender | null }): string {
  return [formatAge(p.dob), p.gender ? GENDER_SHORT[p.gender] : ''].filter(Boolean).join(' · ')
}

const MAX_PREFIX = 10

function prefixes(word: string, min: number): string[] {
  const out: string[] = []
  for (let i = min; i <= Math.min(word.length, MAX_PREFIX); i++) out.push(word.slice(0, i))
  return out
}

/** Lowercase words of a name, without punctuation ("Dr. K. Ravi" → ["dr", "k", "ravi"]). */
export function nameWords(name: string): string[] {
  return name
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/**
 * Search keywords stored on each patient so reception can find them by typing
 * the start of any word of the name, the start of the phone number, the last
 * 4 digits of the phone, or the patient code.
 */
export function patientKeywords(name: string, phone: string, code: string): string[] {
  const words = new Set<string>()
  for (const w of nameWords(name)) prefixes(w, 1).forEach((p) => words.add(p))
  if (phone) {
    prefixes(phone, 3).forEach((p) => words.add(p))
    words.add(`#${phone.slice(-4)}`)
  }
  if (code) words.add(code.toLowerCase())
  return [...words]
}

export type SearchQuery = { kind: 'none' } | { kind: 'keyword'; keyword: string; mustMatch: string[] }

/**
 * Turns what reception typed into one keyword for the database query plus
 * extra words checked on the results (Firestore allows one array-contains).
 */
export function parseSearch(raw: string): SearchQuery {
  const text = raw.trim().toLowerCase()
  if (!text) return { kind: 'none' }

  if (/^p-?\d+$/.test(text)) {
    const n = text.replace(/\D/g, '')
    return { kind: 'keyword', keyword: formatPatientCode(Number(n)).toLowerCase(), mustMatch: [] }
  }

  const digits = text.replace(/[\s-]/g, '').replace(/^\+?91(?=\d{10}$)/, '')
  if (/^\d+$/.test(digits)) {
    if (digits.length === 4) return { kind: 'keyword', keyword: `#${digits}`, mustMatch: [] }
    if (digits.length < 3) return { kind: 'none' }
    return { kind: 'keyword', keyword: digits.slice(0, MAX_PREFIX), mustMatch: [] }
  }

  const words = nameWords(text)
  if (words.length === 0) return { kind: 'none' }
  // Query on the longest word (most selective), check the rest on the results.
  const sorted = [...words].sort((a, b) => b.length - a.length)
  return {
    kind: 'keyword',
    keyword: sorted[0].slice(0, MAX_PREFIX),
    mustMatch: sorted.slice(1).map((w) => w.slice(0, MAX_PREFIX)),
  }
}

export function formatPatientCode(n: number): string {
  return `P-${String(n).padStart(4, '0')}`
}

/** Same person's name written a little differently: case, dots, spaces and word order ignored. */
export function sameName(a: string, b: string): boolean {
  const x = nameWords(a).sort()
  const y = nameWords(b).sort()
  return x.length > 0 && x.join(' ') === y.join(' ')
}

/** The patient on this number whose name matches the one being registered, if any. */
export function sameNameOnNumber<T extends { name: string }>(family: T[], name: string): T | undefined {
  return family.find((p) => sameName(p.name, name))
}
