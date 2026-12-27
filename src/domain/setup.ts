/**
 * The owner's "Get your clinic ready" list, shown on Today until every step is
 * done or the owner hides it. Each step ticks itself off from what the clinic
 * has actually done, so it never asks for something already set up.
 */
export type ReadyStepId = 'upi' | 'fees' | 'doctor' | 'staff' | 'token'

export interface ReadyStep {
  id: ReadyStepId
  title: string
  why: string
  to: string
  action: string
  done: boolean
}

export interface ReadyInput {
  upiId: string
  doctorRegNo?: string
  /** The owner has opened Services & fees at least once. */
  feesChecked: boolean
  /** Logins besides the owner, plus invites not yet accepted. */
  staffCount: number
  /** A token has been given at least once. */
  hadToken: boolean
}

export function readySteps(c: ReadyInput): ReadyStep[] {
  return [
    {
      id: 'upi',
      title: 'Add your UPI ID',
      why: 'Bills paid by UPI then show a QR with the exact amount for the patient to scan.',
      to: '/settings/clinic',
      action: 'Add UPI ID',
      done: !!c.upiId.trim(),
    },
    {
      id: 'fees',
      title: 'Check your fees',
      why: 'Common services are filled in for your specialty. Change the prices to yours.',
      to: '/settings/services',
      action: 'Check fees',
      done: c.feesChecked,
    },
    {
      id: 'doctor',
      title: "Add the doctor's registration number",
      why: 'It is printed on prescriptions and receipts, with the degree.',
      to: '/settings/doctors',
      action: 'Add details',
      done: !!c.doctorRegNo?.trim(),
    },
    {
      id: 'staff',
      title: 'Invite your desk staff',
      why: 'Each person signs in with their own mobile number, so you see who did what.',
      to: '/settings/staff',
      action: 'Invite staff',
      done: c.staffCount > 0,
    },
    {
      id: 'token',
      title: 'Give your first token',
      why: 'Register a patient from Today and give a token. Try it with yourself as the patient.',
      to: '/patients/new?token=1',
      action: 'Try it',
      done: c.hadToken,
    },
  ]
}

// ---------- remembered on this device ----------

const key = (clinicId: string, what: string) => `clinicdesk.ready.${clinicId}.${what}`

export function readyFlag(
  clinicId: string,
  what: 'fees' | 'token' | 'hidden',
  storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage,
): boolean {
  try {
    return storage?.getItem(key(clinicId, what)) === '1'
  } catch {
    return false
  }
}

export function setReadyFlag(
  clinicId: string,
  what: 'fees' | 'token' | 'hidden',
  storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage,
): void {
  try {
    storage?.setItem(key(clinicId, what), '1')
  } catch {
    // Private mode or storage full: the step just shows again.
  }
}
