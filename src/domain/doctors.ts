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
  active: boolean
}

/** The doctors to show: the main doctor, then the added ones that are on (Pro only). */
export function clinicDoctors(clinic: { doctorName: string; doctors?: Doctor[] }, pro: boolean): Doctor[] {
  const added = pro ? (clinic.doctors ?? []).filter((d) => d.active) : []
  return [{ id: MAIN_DOCTOR, name: clinic.doctorName, active: true }, ...added]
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

export type DoctorErrors = { name?: string; room?: string }

export function validateDoctor(name: string, room: string, others: string[]): { value: { name: string; room?: string } | null; errors: DoctorErrors } {
  const errors: DoctorErrors = {}
  const n = name.trim().replace(/\s+/g, ' ')
  const r = room.trim().replace(/\s+/g, ' ')
  if (!n) errors.name = "Enter the doctor's name"
  else if (n.length > 80) errors.name = 'Keep the name under 80 letters'
  else if (others.some((o) => o.trim().toLowerCase() === n.toLowerCase())) errors.name = 'This doctor is already in the list'
  if (r.length > 30) errors.room = 'Keep it under 30 letters'
  return { value: Object.keys(errors).length ? null : { name: n, ...(r ? { room: r } : {}) }, errors }
}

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
