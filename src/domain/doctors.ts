/**
 * More than one doctor (Pro). The clinic's own doctor (clinic.doctorName) is always
 * there as "main"; the owner can add others, each with their own token numbers.
 * Visits, bills and payments carry doctorId only for the added doctors, so data
 * from before this feature reads as the main doctor's.
 */
export const MAIN_DOCTOR = 'main'
export const MAX_DOCTORS = 8

export interface Doctor {
  id: string
  name: string
  /** Room or cabin, e.g. "Room 2". */
  room?: string
  /** Degrees, e.g. "MBBS, MD (Paediatrics)". */
  qualification?: string
  /** e.g. "Child specialist". */
  specialisation?: string
  /** State Medical Council or NMC registration number, printed on prescriptions. */
  regNo?: string
  active: boolean
}

/** The main doctor's details, kept on the clinic next to doctorName. */
export interface MainDoctorFields {
  doctorName: string
  doctorQualification?: string
  doctorSpecialisation?: string
  doctorRegNo?: string
  doctorRoom?: string
}

const opt = (v: string | undefined) => (v ? v : undefined)

export function mainDoctor(clinic: MainDoctorFields): Doctor {
  const d: Doctor = { id: MAIN_DOCTOR, name: clinic.doctorName, active: true }
  const extra = {
    room: opt(clinic.doctorRoom),
    qualification: opt(clinic.doctorQualification),
    specialisation: opt(clinic.doctorSpecialisation),
    regNo: opt(clinic.doctorRegNo),
  }
  for (const [k, v] of Object.entries(extra)) if (v) (d as unknown as Record<string, string>)[k] = v
  return d
}

/** The doctors to show: the main doctor, then the added ones that are on (Pro only). */
export function clinicDoctors(clinic: MainDoctorFields & { doctors?: Doctor[] }, pro: boolean): Doctor[] {
  const added = pro ? (clinic.doctors ?? []).filter((d) => d.active) : []
  return [mainDoctor(clinic), ...added]
}

/** Any doctor ever added, removed ones too (for old prescriptions and reports). */
export function allDoctors(clinic: MainDoctorFields & { doctors?: Doctor[] }): Doctor[] {
  return [mainDoctor(clinic), ...(clinic.doctors ?? [])]
}

/** "MBBS, MD · Child specialist" (empty when neither is set). */
export function doctorCredentials(d: Pick<Doctor, 'qualification' | 'specialisation'>): string {
  return [d.qualification, d.specialisation].filter(Boolean).join(' · ')
}

export const regNoLine = (d: Pick<Doctor, 'regNo'>) => (d.regNo ? `Reg. No. ${d.regNo}` : '')

/** "MBBS, MD · Child specialist · Reg. No. TNMC 1" ('' for no doctor or no details). */
export const fullCredentials = (d: Doctor | undefined) => (d ? [doctorCredentials(d), regNoLine(d)].filter(Boolean).join(' · ') : '')

/** A prescribing doctor's saved details, found by the name on the prescription. */
export function doctorByName(clinic: MainDoctorFields & { doctors?: Doctor[] }, name: string): Doctor | undefined {
  return allDoctors(clinic).find((d) => d.name === name)
}

export function doctorIdOf(x: { doctorId?: string }): string {
  return x.doctorId ?? MAIN_DOCTOR
}

/** doctorId to save on a visit, bill or payment: nothing for the main doctor. */
export function doctorField(doctorId: string | undefined): { doctorId?: string } {
  return doctorId && doctorId !== MAIN_DOCTOR ? { doctorId } : {}
}

export function doctorName(doctors: { id: string; name: string }[], id: string | undefined, fallback: string): string {
  return doctors.find((d) => d.id === (id ?? MAIN_DOCTOR))?.name ?? fallback
}

export interface DoctorInput {
  name: string
  qualification: string
  specialisation: string
  regNo: string
  room: string
}
export const EMPTY_DOCTOR: DoctorInput = { name: '', qualification: '', specialisation: '', regNo: '', room: '' }
export type DoctorErrors = Partial<Record<keyof DoctorInput, string>>
export type DoctorValue = { name: string; room?: string; qualification?: string; specialisation?: string; regNo?: string }

export const doctorInput = (d: Doctor): DoctorInput => ({
  name: d.name,
  qualification: d.qualification ?? '',
  specialisation: d.specialisation ?? '',
  regNo: d.regNo ?? '',
  room: d.room ?? '',
})

const LIMITS: Record<keyof DoctorInput, number> = { name: 80, qualification: 80, specialisation: 60, regNo: 40, room: 30 }

/** Checks a doctor's details; `others` are the other doctors' names, to stop the same doctor twice. */
export function validateDoctor(input: DoctorInput, others: string[]): { value: DoctorValue | null; errors: DoctorErrors } {
  const errors: DoctorErrors = {}
  const t = Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v.trim().replace(/\s+/g, ' ')])) as unknown as DoctorInput
  if (!t.name) errors.name = "Enter the doctor's name"
  else if (others.some((o) => o.trim().toLowerCase() === t.name.toLowerCase())) errors.name = 'This doctor is already in the list'
  for (const k of Object.keys(LIMITS) as (keyof DoctorInput)[])
    if (!errors[k] && t[k].length > LIMITS[k]) errors[k] = `Keep it under ${LIMITS[k]} letters`
  if (!errors.regNo && t.regNo && !/^[\p{L}\p{N} ./-]+$/u.test(t.regNo)) errors.regNo = 'Use letters, numbers, / or - only'
  if (Object.keys(errors).length) return { value: null, errors }
  const value: DoctorValue = { name: t.name }
  for (const k of ['room', 'qualification', 'specialisation', 'regNo'] as const) if (t[k]) value[k] = t[k]
  return { value, errors }
}

/** The clinic fields that hold the main doctor's details ('' clears one). */
export const mainDoctorUpdate = (v: DoctorValue) => ({
  doctorName: v.name,
  doctorQualification: v.qualification ?? '',
  doctorSpecialisation: v.specialisation ?? '',
  doctorRegNo: v.regNo ?? '',
  doctorRoom: v.room ?? '',
})

/** Suggestions for the specialisation box. */
/**
 * Specialisations a clinic doctor may have, grouped the way the NMC (broad and
 * super specialities), the Dental Council and AYUSH list them. "Other" lets the
 * owner type one that is not here.
 */
export const SPECIALISATION_GROUPS: { group: string; items: string[] }[] = [
  {
    group: 'General',
    items: ['General physician', 'Family physician', 'General practitioner (MBBS)'],
  },
  {
    group: 'Broad specialities (MD / MS / DNB)',
    items: [
      'Anaesthesiologist',
      'Child specialist (Paediatrician)',
      'Chest specialist (Pulmonologist)',
      'Community medicine',
      'Emergency medicine',
      'ENT specialist',
      'Eye specialist (Ophthalmologist)',
      'Forensic medicine',
      'General medicine (Internal medicine)',
      'General surgeon',
      'Geriatrician',
      'Gynaecologist (Obstetrics & Gynaecology)',
      'Infectious diseases specialist',
      'Nuclear medicine',
      'Orthopaedic surgeon',
      'Pathologist',
      'Physical medicine & rehabilitation',
      'Psychiatrist',
      'Radiation oncologist',
      'Radiologist',
      'Skin specialist (Dermatologist)',
      'Sports medicine',
      'Venereologist & Leprologist',
    ],
  },
  {
    group: 'Super specialities (DM / MCh)',
    items: [
      'Cardiologist',
      'Cardiothoracic surgeon',
      'Child surgeon (Paediatric surgeon)',
      'Clinical haematologist',
      'Diabetologist',
      'Endocrinologist',
      'Gastroenterologist',
      'Gastro surgeon (Surgical gastroenterology)',
      'Kidney specialist (Nephrologist)',
      'Medical oncologist',
      'Neonatologist',
      'Neurologist',
      'Neurosurgeon',
      'Plastic surgeon',
      'Rheumatologist',
      'Surgical oncologist',
      'Urologist',
      'Vascular surgeon',
    ],
  },
  {
    group: 'Dental (BDS / MDS)',
    items: [
      'Dentist',
      'Orthodontist',
      'Endodontist',
      'Periodontist',
      'Prosthodontist',
      'Oral & maxillofacial surgeon',
      'Paediatric dentist',
    ],
  },
  {
    group: 'AYUSH and others',
    items: [
      'Ayurveda physician',
      'Siddha physician',
      'Homeopathy physician',
      'Unani physician',
      'Yoga & Naturopathy physician',
      'Physiotherapist',
    ],
  },
]

export const SPECIALISATIONS: string[] = SPECIALISATION_GROUPS.flatMap((g) => g.items)

/** Older names saved before the full list, mapped to the list's name. */
export const isListedSpecialisation = (s: string) => SPECIALISATIONS.includes(s)

export const newDoctorId = () => `d${Math.random().toString(36).slice(2, 8)}`

export interface DoctorRow {
  id: string
  name: string
  tokens: number
  billed: number
  collected: number
}

/**
 * Patients and OP money per doctor for a period. Pharmacy is the clinic's, so it
 * is left out. `doctors` should include removed ones, so their past rows keep a name.
 */
export function byDoctor(
  doctors: { id: string; name: string }[],
  mainName: string,
  visits: { doctorId?: string; status: string; date: string }[],
  bills: { doctorId?: string; kind: string; status: string; total: number; date: string }[],
  payments: { doctorId?: string; billKind: string; status: string; amount: number; date: string }[],
  from: string,
  to: string,
): DoctorRow[] {
  const rows = new Map<string, DoctorRow>()
  const row = (id: string) => {
    let r = rows.get(id)
    if (!r) {
      r = { id, name: doctorName(doctors, id, id === MAIN_DOCTOR ? mainName : 'Removed doctor'), tokens: 0, billed: 0, collected: 0 }
      rows.set(id, r)
    }
    return r
  }
  const inRange = (d: string) => d >= from && d <= to
  for (const v of visits) if (v.status !== 'cancelled' && inRange(v.date)) row(doctorIdOf(v)).tokens++
  for (const b of bills) if (b.kind === 'op' && b.status === 'active' && inRange(b.date)) row(doctorIdOf(b)).billed += b.total
  for (const p of payments) if (p.billKind === 'op' && p.status === 'active' && inRange(p.date)) row(doctorIdOf(p)).collected += p.amount
  return [...rows.values()].sort((a, b) => (a.id === MAIN_DOCTOR ? -1 : b.id === MAIN_DOCTOR ? 1 : b.collected - a.collected))
}
