/**
 * Patient self-token (Pro). Two callable functions, used from the public page a
 * waiting-room QR opens; no login. They check today's QR code, the plan and the
 * limits, then write the patient (if new) and the token with admin rights.
 * Patients never write to the database themselves.
 */
// Clinic dates and sessions are in India time.
process.env.TZ = 'Asia/Kolkata'

import { initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore, type DocumentReference, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, onCall } from 'firebase-functions/v2/https'
import { clinicDoctors, doctorField, MAIN_DOCTOR, type Doctor, type MainDoctorFields } from '../../src/domain/doctors'
import { formatPatientCode, patientKeywords } from '../../src/domain/patients'
import { checkSelfTokenInput, sameName, SELF_TOKENS_PER_HOUR, selfTokenCode, selfTokenIds } from '../../src/domain/selfToken'
import { featuresOf } from '../../src/domain/tiers'
import { planAccess } from '../../src/domain/plan'
import { tokenCounterId } from '../../src/domain/visits'
import { sessionKeyFor, SESSION_LABEL } from '../../src/lib/session'

initializeApp()
const db = getFirestore()
const opts = { region: 'asia-south1', maxInstances: 5, concurrency: 40 }

interface ClinicDoc extends MainDoctorFields {
  name: string
  sessionSplitHour?: number
  doctors?: Doctor[]
  plan: Parameters<typeof featuresOf>[0]
}

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null)

/** Loads the clinic and checks the QR code, the plan and that self-token is on. */
async function open(data: unknown) {
  const d = (data ?? {}) as Record<string, unknown>
  const clinicId = str(d.clinicId, 40)
  const code = str(d.code, 40)
  if (!clinicId || !code || !/^[A-Za-z0-9]+$/.test(clinicId)) throw new HttpsError('invalid-argument', 'This QR code is not valid.')
  const [clinicSnap, cfgSnap] = await Promise.all([
    db.doc(`clinics/${clinicId}`).get(),
    db.doc(`clinics/${clinicId}/private/selfToken`).get(),
  ])
  const clinic = clinicSnap.data() as ClinicDoc | undefined
  const cfg = cfgSnap.data() as { on?: boolean; secret?: string } | undefined
  if (!clinic || !cfg?.on || !cfg.secret)
    throw new HttpsError('failed-precondition', 'Self-token is not on at this clinic. Please ask at the reception.')
  const now = Date.now()
  if (planAccess(clinic.plan, now).state === 'locked' || !featuresOf(clinic.plan, now).pro) {
    throw new HttpsError('failed-precondition', 'Self-token is not on at this clinic. Please ask at the reception.')
  }
  const key = sessionKeyFor(new Date(now), clinic.sessionSplitHour)
  const expected = await selfTokenCode(cfg.secret, clinicId, key.date)
  if (code !== expected) throw new HttpsError('permission-denied', "This QR code is old. Please scan today's QR code at the clinic.")
  return { clinicId, clinic, key, doctors: clinicDoctors(clinic, true) }
}

/** What the patient page shows about a doctor. */
const publicDoctor = (d: Doctor) => ({
  id: d.id,
  name: d.name,
  qualification: d.qualification ?? '',
  specialisation: d.specialisation ?? '',
  room: d.room ?? '',
})

/** Clinic name, session and doctors, for the page. */
export const selfTokenInfo = onCall(opts, async (req) => {
  const { clinic, key, doctors } = await open(req.data)
  return {
    clinicName: clinic.name,
    session: SESSION_LABEL[key.session],
    date: key.date,
    doctors: doctors.map(publicDoctor),
  }
})

/** Gives the patient a token. Same phone, name and doctor again in the session returns the same token. */
export const selfToken = onCall(opts, async (req) => {
  const { clinicId, key, doctors } = await open(req.data)
  const d = (req.data ?? {}) as Record<string, unknown>
  const { value, errors } = checkSelfTokenInput(String(d.name ?? ''), String(d.phone ?? ''))
  if (!value) throw new HttpsError('invalid-argument', errors.name ?? errors.phone ?? 'Check your details.')
  // With more than one doctor the patient must pick one; with one, it's the main doctor.
  const chosen = typeof d.doctorId === 'string' && doctors.some((x) => x.id === d.doctorId) ? d.doctorId : null
  const doctorId = doctors.length === 1 ? MAIN_DOCTOR : chosen
  if (!doctorId) throw new HttpsError('invalid-argument', 'Choose the doctor you want to see.')
  const doctor = doctors.find((x) => x.id === doctorId)!
  const clinicRef = db.doc(`clinics/${clinicId}`)
  const ids = selfTokenIds(key.date, key.session, value.phone, doctorId, new Date().getHours())
  const phoneRef = clinicRef.collection('selfTokens').doc(ids.perPhone)
  const hourRef = clinicRef.collection('selfTokens').doc(ids.perHour)

  // Patients already registered on this phone (a family can share one).
  const onPhone = await clinicRef.collection('patients').where('phone', '==', value.phone).limit(20).get()
  const known = onPhone.docs.find((p) => sameName(String(p.get('name')), value.name))

  const result = await db.runTransaction(async (tx: Transaction) => {
    const [phoneSnap, hourSnap] = await Promise.all([tx.get(phoneRef), tx.get(hourRef)])
    const given = phoneSnap.data() as { token: number; name: string } | undefined
    if (given) {
      if (sameName(given.name, value.name)) return { token: given.token, again: true }
      throw new HttpsError('already-exists', 'A token was already taken on this phone for this session. Please ask at the reception.')
    }
    if ((hourSnap.get('count') ?? 0) >= SELF_TOKENS_PER_HOUR) {
      throw new HttpsError('resource-exhausted', 'Too many tokens right now. Please ask at the reception.')
    }
    const counter = clinicRef.collection('counters').doc(tokenCounterId(key.date, key.session, doctorId))
    const counterSnap = await tx.get(counter)
    let patientRef: DocumentReference
    let patient: { name: string; code: string; dob: string | null; gender: string | null }
    if (known) {
      patientRef = known.ref
      patient = { name: known.get('name'), code: known.get('code'), dob: known.get('dob') ?? null, gender: known.get('gender') ?? null }
    } else {
      const pc = clinicRef.collection('counters').doc('patients')
      const pcSnap = await tx.get(pc)
      const code = formatPatientCode(((pcSnap.get('value') as number | undefined) ?? 0) + 1)
      patientRef = clinicRef.collection('patients').doc()
      patient = { name: value.name, code, dob: null, gender: null }
      tx.set(patientRef, {
        name: value.name,
        phone: value.phone,
        address: '',
        gender: null,
        code,
        dob: null,
        keywords: patientKeywords(value.name, value.phone, code),
        createdAt: FieldValue.serverTimestamp(),
        createdBy: 'self-token',
        updatedAt: FieldValue.serverTimestamp(),
      })
      tx.set(pc, { value: FieldValue.increment(1) }, { merge: true })
    }
    const token = ((counterSnap.get('value') as number | undefined) ?? 0) + 1
    const visitRef = clinicRef.collection('visits').doc()
    tx.set(visitRef, {
      patientId: patientRef.id,
      patientName: patient.name,
      patientCode: patient.code,
      patientPhone: value.phone,
      patientDob: patient.dob,
      patientGender: patient.gender,
      date: key.date,
      session: key.session,
      token,
      status: 'waiting',
      complaint: '',
      ...doctorField(doctorId),
      source: 'self',
      createdAt: FieldValue.serverTimestamp(),
      createdBy: 'self-token',
      updatedAt: FieldValue.serverTimestamp(),
    })
    tx.set(counter, { value: FieldValue.increment(1) }, { merge: true })
    tx.set(phoneRef, { token, name: value.name, visitId: visitRef.id, at: FieldValue.serverTimestamp() })
    tx.set(hourRef, { count: FieldValue.increment(1) }, { merge: true })
    return { token, again: false }
  })
  return { ...result, doctor: publicDoctor(doctor), session: SESSION_LABEL[key.session], date: key.date }
})
