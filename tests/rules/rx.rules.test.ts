import { TODAY } from './dates'
import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { doc, getDoc, Timestamp, updateDoc, type Firestore } from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { acceptInvite, createClinic, findInvitesForPhone, inviteStaff } from '../../src/data/clinicRepo'
import { createPatient } from '../../src/data/patientRepo'
import { createRx, updateRx } from '../../src/data/rxRepo'
import { giveToken } from '../../src/data/visitRepo'
import { EMPTY_PATIENT } from '../../src/domain/patients'
import type { ClinicProfile } from '../../src/domain/types'
import type { Visit } from '../../src/domain/visits'

let env: RulesTestEnvironment
const OWNER = { uid: 'owner-1', phone: '+919800000001' }
const STAFF = { uid: 'staff-1', phone: '+919800000003' }
const OWNER_BY = { uid: 'owner-1', name: 'Dr. A' }
const STAFF_BY = { uid: 'staff-1', name: 'Ravi' }
const OTHER = { uid: 'owner-2', phone: '+919800000002' }
const profile: ClinicProfile = {
  name: 'Clinic',
  doctorName: 'Dr. A',
  specialty: 'general',
  address: '',
  phone: '',
  upiId: '',
  sessionSplitHour: 14,
}
const dbFor = (u: { uid: string; phone: string }) =>
  env.authenticatedContext(u.uid, { phone_number: u.phone }).firestore() as unknown as Firestore
const ITEMS = [{ name: 'Paracetamol 500', dose: '1-0-1', timing: 'after' as const, days: 3, qty: 6 }]

async function setup() {
  const ownerDb = dbFor(OWNER)
  const clinicId = await createClinic(ownerDb, { ...OWNER, profile })
  await inviteStaff(ownerDb, { id: clinicId, name: 'Clinic' }, { uid: OWNER.uid, name: 'Dr. A' }, { name: 'Ravi', phone: STAFF.phone })
  const staffDb = dbFor(STAFF)
  await acceptInvite(staffDb, STAFF.uid, (await findInvitesForPhone(staffDb, STAFF.phone))[0])
  const p = await createPatient(ownerDb, clinicId, OWNER.uid, { ...EMPTY_PATIENT, name: 'Lakshmi', phone: '9876543210' }, true)
  await p.committed
  const t = await giveToken(
    ownerDb,
    clinicId,
    OWNER.uid,
    { id: p.id, name: 'Lakshmi', code: p.code, phone: '9876543210', dob: null, gender: null },
    { date: TODAY, session: 'morning' },
    true,
  )
  await t.committed
  const visit = { id: t.id, ...(await getDoc(doc(ownerDb, 'clinics', clinicId, 'visits', t.id))).data() } as Visit
  return { ownerDb, staffDb, clinicId, visit }
}

async function setPlan(clinicId: string, tier: string) {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore() as unknown as Firestore, 'clinics', clinicId), {
      plan: {
        status: 'active',
        tier,
        trialEndsAt: Timestamp.fromMillis(Date.now() - 40 * 864e5),
        paidUntil: Timestamp.fromMillis(Date.now() + 30 * 864e5),
        changedAt: Timestamp.now(),
      },
    })
  })
}

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-clinicdesk', firestore: { rules: readFileSync('firestore.rules', 'utf8') } })
})
afterAll(async () => env?.cleanup())
beforeEach(async () => env.clearFirestore())

describe('prescriptions', () => {
  it('lets staff or the doctor write and correct a visit’s prescription in the trial', async () => {
    const { staffDb, ownerDb, clinicId, visit } = await setup()
    await assertSucceeds(createRx(staffDb, clinicId, STAFF_BY, 'Dr. A', visit, { items: ITEMS, advice: 'Rest', followUp: TODAY }))
    // The doctor corrects it later the same day; both names are kept.
    await assertSucceeds(updateRx(ownerDb, clinicId, OWNER_BY, visit.id, { items: [...ITEMS, { ...ITEMS[0], name: 'ORS' }], advice: '' }))
    const rx = (await getDoc(doc(staffDb, 'clinics', clinicId, 'prescriptions', visit.id))).data()!
    expect(rx).toMatchObject({ createdByName: 'Ravi', updatedByName: 'Dr. A', patientId: visit.patientId })
    // Nobody can sign it with someone else's name.
    await assertFails(updateRx(staffDb, clinicId, { uid: STAFF.uid, name: 'Dr. A' }, visit.id, { items: ITEMS, advice: '' }))
  })

  it('must match the visit and patient, and keeps other clinics out', async () => {
    const { ownerDb, clinicId, visit } = await setup()
    await assertFails(createRx(ownerDb, clinicId, OWNER_BY, 'Dr. A', { ...visit, patientId: 'someone-else' }, { items: ITEMS, advice: '' }))
    await assertFails(createRx(ownerDb, clinicId, OWNER_BY, 'Dr. A', visit, { items: [], advice: '' }))
    await assertFails(createRx(dbFor(OTHER), clinicId, { uid: OTHER.uid, name: 'Dr. B' }, 'Dr. B', visit, { items: ITEMS, advice: '' }))
  })

  it('is a Plus and Pro feature after the trial, not Basic', async () => {
    const { ownerDb, clinicId, visit } = await setup()
    await setPlan(clinicId, 'basic')
    await assertFails(createRx(ownerDb, clinicId, OWNER_BY, 'Dr. A', visit, { items: ITEMS, advice: '' }))
    await setPlan(clinicId, 'plus')
    await assertSucceeds(createRx(ownerDb, clinicId, OWNER_BY, 'Dr. A', visit, { items: ITEMS, advice: '' }))
    await setPlan(clinicId, 'pro')
    await assertSucceeds(updateRx(ownerDb, clinicId, OWNER_BY, visit.id, { items: ITEMS, advice: 'Rest' }))
  })
})
