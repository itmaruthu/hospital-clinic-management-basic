/**
 * Lab (Pro): the clinic's test list, lab orders and results.
 *
 * clinics/{id}/labTests/{code}     price, on/off, own ranges, own tests
 * clinics/{id}/labOrders/{billId}  the order; same id and number as its lab bill
 * clinics/{id}/labResults/{billId} the results, written with each "results entered"
 */
import {
  collection,
  deleteField,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import type { BillTotals } from '../domain/billing'
import type { LabOrder, LabOrderTest, LabResults, LabStatus, LabTestSetting, Results, Sex } from '../domain/lab'
import type { SessionKey } from '../lib/session'
import type { Actor } from './audit'
import { createBill, type Receive, type SavedBill } from './billingRepo'

const col = (db: Firestore, clinicId: string, name: string) => collection(db, 'clinics', clinicId, name)

export function watchLabTests(
  db: Firestore,
  clinicId: string,
  cb: (t: LabTestSetting[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(col(db, clinicId, 'labTests'), (s) => cb(s.docs.map((d) => d.data() as LabTestSetting)), onError)
}

/** Saves a test's price and settings (the whole document). */
export function saveLabTest(db: Firestore, clinicId: string, t: LabTestSetting): Promise<void> {
  const clean: Record<string, unknown> = { code: t.code, price: t.price, active: t.active }
  if (t.ranges && Object.keys(t.ranges).length) clean.ranges = stripUndefined(t.ranges)
  if (t.custom) clean.custom = stripUndefined(t.custom)
  return setDoc(doc(col(db, clinicId, 'labTests'), t.code), clean)
}

function stripUndefined<T extends object>(o: T): T {
  return JSON.parse(JSON.stringify(o)) as T
}

export function setLabOn(db: Firestore, clinicId: string, on: boolean): Promise<void> {
  return updateDoc(doc(db, 'clinics', clinicId), { labOn: on })
}

export interface NewLabOrder {
  patientId: string
  patientName: string
  patientCode: string
  patientPhone: string
  patientSex: Sex
  patientAge: string
  visitId: string | null
  doctorId?: string
  doctorName: string
  tests: LabOrderTest[]
  confidential: boolean
  consent: boolean
  outsideLab: string
}

/** Makes the lab bill (and the first payment) and the order, in one batch. */
export function createLabOrder(
  db: Firestore,
  clinicId: string,
  by: Actor,
  order: NewLabOrder,
  totals: BillTotals,
  receive: Receive | null,
  key: SessionKey,
  online: boolean,
): Promise<SavedBill> {
  return createBill(
    db,
    clinicId,
    by.uid,
    {
      kind: 'lab',
      visitId: order.visitId,
      patientId: order.patientId,
      patientName: order.patientName,
      patientCode: order.patientCode,
      doctorId: order.doctorId,
    },
    totals,
    receive,
    key,
    online,
    undefined,
    (batch, billId, billNo) => {
      const { doctorId: _doctorId, ...rest } = order
      void _doctorId
      batch.set(doc(col(db, clinicId, 'labOrders'), billId), {
        ...rest,
        orderNo: billNo,
        date: key.date,
        codes: order.tests.map((t) => t.code),
        tests: stripUndefined(order.tests),
        total: totals.total,
        status: 'ordered',
        createdAt: serverTimestamp(),
        createdBy: by.uid,
        createdByName: by.name,
        updatedAt: serverTimestamp(),
      })
    },
  )
}

const orderRef = (db: Firestore, clinicId: string, id: string) => doc(col(db, clinicId, 'labOrders'), id)

export function markCollected(db: Firestore, clinicId: string, by: Actor, id: string, outsideLab: string): Promise<void> {
  return updateDoc(orderRef(db, clinicId, id), {
    status: 'collected',
    collectedAt: serverTimestamp(),
    collectedByName: by.name,
    outsideLab: outsideLab.trim(),
    updatedAt: serverTimestamp(),
  })
}

/** Saves results; a verified report being corrected needs the reason and goes back for verifying. */
export function saveResults(
  db: Firestore,
  clinicId: string,
  by: Actor,
  order: Pick<LabOrder, 'id' | 'status'>,
  results: Results,
  comment: string,
  amendReason?: string,
): Promise<void> {
  const batch = writeBatch(db)
  const correcting = order.status === 'verified' || order.status === 'given'
  batch.update(orderRef(db, clinicId, order.id), {
    status: 'ready',
    enteredAt: serverTimestamp(),
    enteredByName: by.name,
    updatedAt: serverTimestamp(),
    ...(correcting ? { amendReason: (amendReason ?? '').trim(), verifiedAt: deleteField(), verifiedByName: deleteField() } : {}),
  })
  batch.set(doc(col(db, clinicId, 'labResults'), order.id), {
    results: trimResults(results),
    comment: comment.trim(),
    updatedByName: by.name,
    updatedAt: serverTimestamp(),
  })
  return batch.commit()
}

function trimResults(r: Results): Results {
  return Object.fromEntries(
    Object.entries(r).map(([code, values]) => [
      code,
      Object.fromEntries(
        Object.entries(values)
          .map(([k, v]) => [k, v.trim()])
          .filter(([, v]) => v),
      ),
    ]),
  )
}

export function verifyResults(db: Firestore, clinicId: string, by: Actor, id: string): Promise<void> {
  return updateDoc(orderRef(db, clinicId, id), {
    status: 'verified',
    verifiedAt: serverTimestamp(),
    verifiedByName: by.name,
    updatedAt: serverTimestamp(),
  })
}

export function markGiven(db: Firestore, clinicId: string, id: string): Promise<void> {
  return updateDoc(orderRef(db, clinicId, id), { status: 'given', givenAt: serverTimestamp(), updatedAt: serverTimestamp() })
}

const toOrder = (id: string, d: Record<string, unknown>) => ({ id, ...d }) as LabOrder

export function watchLabOrder(
  db: Firestore,
  clinicId: string,
  id: string,
  cb: (o: LabOrder | null) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    orderRef(db, clinicId, id),
    (s) => cb(s.exists() ? toOrder(s.id, s.data({ serverTimestamps: 'estimate' })) : null),
    onError,
  )
}

export function watchLabResults(
  db: Firestore,
  clinicId: string,
  id: string,
  cb: (r: LabResults | null) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(doc(col(db, clinicId, 'labResults'), id), (s) => cb(s.exists() ? (s.data() as LabResults) : null), onError)
}

/** Orders still in the lab (any day), oldest first. */
export function watchOpenLabOrders(
  db: Firestore,
  clinicId: string,
  cb: (o: LabOrder[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  const open: LabStatus[] = ['ordered', 'collected', 'ready', 'verified']
  return onSnapshot(
    query(col(db, clinicId, 'labOrders'), where('status', 'in', open), limit(200)),
    (s) =>
      cb(s.docs.map((d) => toOrder(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => a.orderNo.localeCompare(b.orderNo))),
    onError,
  )
}

export function watchDayLabOrders(
  db: Firestore,
  clinicId: string,
  date: string,
  cb: (o: LabOrder[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, clinicId, 'labOrders'), where('date', '==', date)),
    (s) =>
      cb(s.docs.map((d) => toOrder(d.id, d.data({ serverTimestamps: 'estimate' }))).sort((a, b) => a.orderNo.localeCompare(b.orderNo))),
    onError,
  )
}

export function watchPatientLabOrders(
  db: Firestore,
  clinicId: string,
  patientId: string,
  cb: (o: LabOrder[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(col(db, clinicId, 'labOrders'), where('patientId', '==', patientId), orderBy('createdAt', 'desc'), limit(50)),
    (s) => cb(s.docs.map((d) => toOrder(d.id, d.data({ serverTimestamps: 'estimate' })))),
    onError,
  )
}
