/**
 * Platform admin (you, the seller): list clinics and change their plan.
 * Rules let an admin read a clinic's profile, members and counters — never
 * patients, bills or money — and change only the `plan` field.
 */
import { collection, doc, getDoc, getDocs, limit, orderBy, query, serverTimestamp, Timestamp, updateDoc, type Firestore } from 'firebase/firestore'
import type { Plan } from '../domain/plan'
import type { Clinic, Member } from '../domain/types'

export interface ClinicSummary {
  clinic: Clinic
  owner: Member | null
  patients: number
  opBills: number
  pharmacyBills: number
}

const count = async (db: Firestore, clinicId: string, name: string) =>
  ((await getDoc(doc(db, 'clinics', clinicId, 'counters', name))).data()?.value as number | undefined) ?? 0

export async function listClinics(db: Firestore, max = 500): Promise<ClinicSummary[]> {
  const snap = await getDocs(query(collection(db, 'clinics'), orderBy('createdAt', 'desc'), limit(max)))
  return Promise.all(
    snap.docs.map(async (d) => {
      const clinic = { id: d.id, ...d.data() } as Clinic
      const [owner, patients, opBills, pharmacyBills] = await Promise.all([
        getDoc(doc(db, 'clinics', d.id, 'members', clinic.ownerUid)).then((m) => (m.exists() ? ({ uid: m.id, ...m.data() } as Member) : null)),
        count(db, d.id, 'patients'),
        count(db, d.id, 'bills'),
        count(db, d.id, 'pharmacyBills'),
      ])
      return { clinic, owner, patients, opBills, pharmacyBills }
    }),
  )
}

export type PlanChange =
  | { kind: 'extendTrial'; days: number }
  | { kind: 'paidUntil'; until: Date; note: string }
  | { kind: 'suspend'; note: string }
  | { kind: 'reactivate' }

/** The plan after a change; pure, so it can be tested. */
export function nextPlan(current: Plan, change: PlanChange, now: number): Record<string, unknown> {
  const DAY = 86_400_000
  const base: Record<string, unknown> = { status: current.status, trialEndsAt: current.trialEndsAt }
  if (current.paidUntil) base.paidUntil = current.paidUntil
  if (current.note) base.note = current.note
  switch (change.kind) {
    case 'extendTrial': {
      const from = Math.max(now, current.trialEndsAt.toMillis())
      return { ...base, status: 'trial', trialEndsAt: Timestamp.fromMillis(from + change.days * DAY) }
    }
    case 'paidUntil': {
      const end = new Date(change.until)
      end.setHours(23, 59, 59, 0)
      return { ...base, status: 'active', paidUntil: Timestamp.fromDate(end), note: change.note.trim().slice(0, 200) }
    }
    case 'suspend':
      return { ...base, status: 'suspended', note: change.note.trim().slice(0, 200) }
    case 'reactivate':
      return { ...base, status: current.paidUntil ? 'active' : 'trial' }
  }
}

export function changePlan(db: Firestore, clinic: Pick<Clinic, 'id' | 'plan'>, change: PlanChange): Promise<void> {
  const plan = nextPlan(clinic.plan, change, Date.now())
  if (plan.note === '') delete plan.note
  return updateDoc(doc(db, 'clinics', clinic.id), { plan: { ...plan, changedAt: serverTimestamp() } })
}
