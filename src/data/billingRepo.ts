import { doctorField } from '../domain/doctors'
/**
 * Bills and payments. Every payment write also updates its bill's `paid` and
 * `lastPaymentId` in the same batch, and the security rules check the two
 * agree, so a bill can never show more paid than its payments add up to.
 * Nothing is deleted: bills and payments are cancelled with a reason.
 */
import {
  collection,
  doc,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
  type Firestore,
  type WriteBatch,
  type Unsubscribe,
} from 'firebase/firestore'
import {
  billCounterId,
  formatBillNo,
  type Bill,
  type BillKind,
  type BillTotals,
  type Paise,
  type Payment,
  type PaymentMode,
} from '../domain/billing'
import type { Service } from '../domain/types'
import type { SessionKey } from '../lib/session'
import { cancelAuditId, moneySummary } from '../domain/audit'
import { logInBatch, type Actor } from './audit'
import { bumpCounter, nextCounterValue } from './counters'
import { stockBackInBatch, stockOutInBatch } from './stockRepo'

const billsCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'bills')
const paymentsCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'payments')

export interface BillFor {
  kind: BillKind
  visitId: string | null
  patientId: string
  patientName: string
  patientCode: string
  /** An added doctor (Pro), from the visit. */
  doctorId?: string
}

export interface Receive {
  amount: Paise
  mode: PaymentMode
}

export interface SavedBill {
  id: string
  billNo: string
  committed: Promise<void>
}

/** Creates a bill, and optionally the first payment, in one batch. */
export async function createBill(
  db: Firestore,
  clinicId: string,
  uid: string,
  target: BillFor,
  totals: BillTotals,
  receive: Receive | null,
  key: SessionKey,
  online: boolean,
  /** Who is selling, when sold medicines come off the stock list. */
  stockBy?: Actor,
  /** Writes made with the bill, in the same batch (a lab order uses the bill's id and number). */
  extra?: (batch: WriteBatch, billId: string, billNo: string) => void,
): Promise<SavedBill> {
  const counter = billCounterId(target.kind)
  const billNo = formatBillNo(await nextCounterValue(db, clinicId, counter, online), target.kind)
  const billRef = doc(billsCol(db, clinicId))
  const payRef = receive && receive.amount > 0 ? doc(paymentsCol(db, clinicId)) : null
  const batch = writeBatch(db)

  const { doctorId, ...rest } = target
  batch.set(billRef, {
    billNo,
    ...rest,
    ...doctorField(doctorId),
    date: key.date,
    session: key.session,
    items: totals.items,
    subtotal: totals.subtotal,
    discount: totals.discount,
    ...(totals.discountReason !== undefined ? { discountReason: totals.discountReason } : {}),
    total: totals.total,
    paid: payRef ? receive!.amount : 0,
    open: (payRef ? receive!.amount : 0) < totals.total,
    lastPaymentId: payRef ? payRef.id : null,
    status: 'active',
    createdAt: serverTimestamp(),
    createdBy: uid,
    updatedAt: serverTimestamp(),
  })
  if (payRef && receive) {
    batch.set(payRef, paymentDoc(billRef.id, billNo, target, receive, key, uid))
  }
  bumpCounter(batch, db, clinicId, counter)
  if (stockBy) stockOutInBatch(batch, db, clinicId, stockBy, { id: billRef.id, billNo, items: totals.items }, key.date)
  extra?.(batch, billRef.id, billNo)
  return { id: billRef.id, billNo, committed: batch.commit() }
}

function paymentDoc(
  billId: string,
  billNo: string,
  target: Pick<BillFor, 'kind' | 'patientId' | 'patientName' | 'doctorId'>,
  receive: Receive,
  key: SessionKey,
  uid: string,
) {
  return {
    ...doctorField(target.doctorId),
    billId,
    billNo,
    billKind: target.kind,
    patientId: target.patientId,
    patientName: target.patientName,
    amount: receive.amount,
    mode: receive.mode,
    date: key.date,
    session: key.session,
    status: 'active',
    createdAt: serverTimestamp(),
    createdBy: uid,
  }
}

/** Receives (more) money against a bill, e.g. a due paid later. */
export function addPayment(db: Firestore, clinicId: string, uid: string, bill: Bill, receive: Receive, key: SessionKey): Promise<void> {
  const payRef = doc(paymentsCol(db, clinicId))
  const batch = writeBatch(db)
  batch.set(payRef, paymentDoc(bill.id, bill.billNo, bill, receive, key, uid))
  batch.update(doc(billsCol(db, clinicId), bill.id), {
    paid: increment(receive.amount),
    open: bill.paid + receive.amount < bill.total,
    lastPaymentId: payRef.id,
    updatedAt: serverTimestamp(),
  })
  return batch.commit()
}

/** Cancels a payment (wrong amount, refund) and takes it off the bill, which then owes that amount again. */
export function cancelPayment(db: Firestore, clinicId: string, by: Actor, payment: Payment, reason: string): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(paymentsCol(db, clinicId), payment.id), {
    status: 'cancelled',
    cancelReason: reason.trim(),
    cancelledBy: by.uid,
    cancelledAt: serverTimestamp(),
  })
  batch.update(doc(billsCol(db, clinicId), payment.billId), {
    paid: increment(-payment.amount),
    open: true,
    lastPaymentId: payment.id,
    updatedAt: serverTimestamp(),
  })
  logInBatch(
    batch,
    db,
    clinicId,
    by,
    {
      action: 'payment.cancel',
      refId: payment.id,
      amount: payment.amount,
      reason: reason.trim(),
      summary: moneySummary(`${payment.billNo} payment`, payment.patientName),
    },
    cancelAuditId('payment', payment.id),
  )
  return batch.commit()
}

/** Cancels a bill. Its payments must be cancelled first (the rules require paid = 0). Medicines sold from stock go back. */
export function cancelBill(
  db: Firestore,
  clinicId: string,
  by: Actor,
  bill: Pick<Bill, 'id' | 'billNo' | 'total' | 'patientName' | 'items'> & { kind?: BillKind },
  reason: string,
  date: string,
  /** Put sold medicines back in stock (only while the plan has stock tracking). */
  restock = true,
): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(billsCol(db, clinicId), bill.id), {
    status: 'cancelled',
    open: false,
    cancelReason: reason.trim(),
    cancelledBy: by.uid,
    cancelledAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  })
  logInBatch(
    batch,
    db,
    clinicId,
    by,
    {
      action: 'bill.cancel',
      refId: bill.id,
      amount: bill.total,
      reason: reason.trim(),
      summary: moneySummary(bill.billNo, bill.patientName),
    },
    cancelAuditId('bill', bill.id),
  )
  if (restock) stockBackInBatch(batch, db, clinicId, by, bill, date)
  // A lab bill's order (same id) is cancelled with it.
  if (bill.kind === 'lab') {
    batch.update(doc(db, 'clinics', clinicId, 'labOrders', bill.id), {
      status: 'cancelled',
      cancelReason: reason.trim(),
      updatedAt: serverTimestamp(),
    })
  }
  return batch.commit()
}

// ---------- live reads ----------

const toBill = (id: string, d: Record<string, unknown>) => ({ id, ...d }) as Bill
const toPayment = (id: string, d: Record<string, unknown>) => ({ id, ...d }) as Payment

export function watchBill(
  db: Firestore,
  clinicId: string,
  id: string,
  cb: (b: Bill | null) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(doc(billsCol(db, clinicId), id), (s) => cb(s.exists() ? toBill(s.id, s.data()) : null), onError)
}

export function watchBillPayments(
  db: Firestore,
  clinicId: string,
  billId: string,
  cb: (p: Payment[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(paymentsCol(db, clinicId), where('billId', '==', billId)),
    (s) =>
      cb(
        s.docs
          .map((d) => toPayment(d.id, d.data()))
          .sort((a, b) => (a.createdAt?.toMillis() ?? Infinity) - (b.createdAt?.toMillis() ?? Infinity)),
      ),
    onError,
  )
}

/** Bills made on a date (both sessions). */
export function watchDayBills(
  db: Firestore,
  clinicId: string,
  date: string,
  cb: (b: Bill[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(query(billsCol(db, clinicId), where('date', '==', date)), (s) => cb(s.docs.map((d) => toBill(d.id, d.data()))), onError)
}

/** Payments received on a date (both sessions), whichever day their bill was made. */
export function watchDayPayments(
  db: Firestore,
  clinicId: string,
  date: string,
  cb: (p: Payment[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(paymentsCol(db, clinicId), where('date', '==', date)),
    (s) => cb(s.docs.map((d) => toPayment(d.id, d.data()))),
    onError,
  )
}

/** Bills made between two dates, inclusive (reports). */
export function watchBillsBetween(
  db: Firestore,
  clinicId: string,
  from: string,
  to: string,
  cb: (b: Bill[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(billsCol(db, clinicId), where('date', '>=', from), where('date', '<=', to)),
    (s) => cb(s.docs.map((d) => toBill(d.id, d.data()))),
    onError,
  )
}

/** Payments received between two dates, inclusive (reports). */
export function watchPaymentsBetween(
  db: Firestore,
  clinicId: string,
  from: string,
  to: string,
  cb: (p: Payment[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(paymentsCol(db, clinicId), where('date', '>=', from), where('date', '<=', to)),
    (s) => cb(s.docs.map((d) => toPayment(d.id, d.data()))),
    onError,
  )
}

/** A patient's bills, newest first (needs the patientId + createdAt index). */
export function watchPatientBills(
  db: Firestore,
  clinicId: string,
  patientId: string,
  cb: (b: Bill[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(billsCol(db, clinicId), where('patientId', '==', patientId), orderBy('createdAt', 'desc'), limit(50)),
    (s) => cb(s.docs.map((d) => toBill(d.id, d.data()))),
    onError,
  )
}

/** Every bill still owing money (OP and pharmacy), for the dues list. */
export function watchOpenBills(db: Firestore, clinicId: string, cb: (b: Bill[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(billsCol(db, clinicId), where('open', '==', true), limit(1000)),
    (s) => cb(s.docs.map((d) => toBill(d.id, d.data()))),
    onError,
  )
}

/** Active services in fee-list order, for the billing screen's quick-add buttons. */
export function watchServicesForBilling(
  db: Firestore,
  clinicId: string,
  cb: (s: Service[]) => void,
  onError?: (e: Error) => void,
): Unsubscribe {
  return onSnapshot(
    query(collection(db, 'clinics', clinicId, 'services'), orderBy('sortOrder')),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Service).filter((x) => x.active)),
    onError,
  )
}
