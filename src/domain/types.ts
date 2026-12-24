import type { Doctor } from './doctors'
import type { Timestamp } from 'firebase/firestore'
import type { Gender } from './patients'
import type { SpecialtyId } from './specialties'

export type Role = 'owner' | 'staff'
import type { Plan } from './plan'
export type { PlanStatus } from './plan'

/** Fields an owner can edit in clinic settings. */
export interface ClinicProfile {
  name: string
  doctorName: string
  specialty: SpecialtyId
  address: string
  phone: string
  upiId: string
  /** The link read from the clinic's own UPI QR stand, if uploaded; keeps merchant details for payment QRs. */
  upiUri?: string
  /** Hour (24h) when the evening OP session starts. Tokens restart at this hour. */
  sessionSplitHour: number
  /** The main doctor's details (Doctors page). */
  doctorQualification?: string
  doctorSpecialisation?: string
  doctorRegNo?: string
  doctorRoom?: string
}

export interface Clinic extends ClinicProfile {
  id: string
  ownerUid: string
  plan: Plan
  createdAt: Timestamp
  /** May staff record expenses? Missing means yes. */
  staffCanAddExpenses?: boolean
  /** May the desk mark staff attendance (today and yesterday)? Missing means yes. */
  staffCanMarkAttendance?: boolean
  /** Lab menu turned on (Pro). */
  labOn?: boolean
  /** Pharmacy keeps a medicine stock list, and sales take units off it. Off unless the owner turns it on. */
  stockTracking?: boolean
  /** Other doctors seeing patients here, each with their own queue (Pro). */
  doctors?: Doctor[]
}

export interface Member {
  uid: string
  name: string
  phone: string
  role: Role
  active: boolean
  joinedAt: Timestamp
  /** Set when this login is one of the clinic's doctors: their Today opens on their own queue. */
  doctorId?: string
}

/** Pointer from a login to its clinic: userClinics/{uid}. */
export interface UserClinic {
  clinicId: string
  role: Role
}

/** An item in the fee master: consultation, injection, dressing… */
export interface Service {
  id: string
  name: string
  price: number
  active: boolean
  sortOrder: number
}

export interface Invite {
  /** +91XXXXXXXXXX; also the document id. */
  phone: string
  name: string
  role: Role
  clinicId: string
  clinicName: string
  invitedBy: string
  invitedAt: Timestamp
}

export interface Patient {
  id: string
  /** Human-friendly number shown on the register, e.g. P-0042. */
  code: string
  name: string
  /** 10-digit mobile, or '' if the patient has none. */
  phone: string
  address: string
  gender: Gender | null
  /** Approximate date of birth (YYYY-MM-DD) derived from the age entered. */
  dob: string | null
  keywords: string[]
  createdAt: Timestamp
  createdBy: string
  updatedAt: Timestamp
}
