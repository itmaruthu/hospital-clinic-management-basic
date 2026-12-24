/**
 * Medicine stock. A medicine's count only changes together with a stock move that
 * explains it (the rules check the two agree), so the history always adds up.
 * Counts change with increment(), so sales made on two phones offline both count.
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
  type Unsubscribe,
  type WriteBatch,
} from 'firebase/firestore'
import type { BillItem } from '../domain/billing'
import { unitsByMedicine, type Medicine, type MedicineValues, type MoveKind, type Purchase, type StockMove } from '../domain/stock'
import type { Actor } from './audit'

const medicinesCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'medicines')
const movesCol = (db: Firestore, clinicId: string) => collection(db, 'clinics', clinicId, 'stockMoves')

interface MoveInput {
  medicineId: string
  medicineName: string
  change: number
  kind: MoveKind
  date: string
  billId?: string
  billNo?: string
  reason?: string
  purchase?: Purchase
}

/** Adds a move and the matching change to the medicine's count to a batch. */
function moveInBatch(batch: WriteBatch, db: Firestore, clinicId: string, by: Actor, move: MoveInput, moveId?: string): void {
  const ref = moveId ? doc(movesCol(db, clinicId), moveId) : doc(movesCol(db, clinicId))
  const { purchase, ...rest } = move
  const data: Record<string, unknown> = { ...rest, ...purchase, by: by.uid, byName: by.name, at: serverTimestamp() }
  for (const k of ['billId', 'billNo', 'reason'] as const) if (data[k] === undefined) delete data[k]
  batch.set(ref, data)
  batch.update(doc(medicinesCol(db, clinicId), move.medicineId), {
    stock: increment(move.change),
    lastMoveId: ref.id,
    // The latest price paid is the medicine's cost.
    ...(purchase?.cost !== undefined ? { cost: purchase.cost } : {}),
    updatedAt: serverTimestamp(),
  })
}

/** Owner setting: keep a stock list for the pharmacy. Turning it off keeps the list. */
export function setStockTracking(db: Firestore, clinicId: string, on: boolean): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(db, 'clinics', clinicId), { stockTracking: on })
  return batch.commit()
}

/** A new medicine with its opening stock. */
export function addMedicine(db: Firestore, clinicId: string, by: Actor, v: MedicineValues, date: string, purchase: Purchase = {}): { id: string; committed: Promise<void> } {
  const ref = doc(medicinesCol(db, clinicId))
  const moveRef = doc(movesCol(db, clinicId))
  const batch = writeBatch(db)
  batch.set(ref, {
    name: v.name,
    price: v.price,
    stock: v.stock,
    lowAt: v.lowAt,
    active: true,
    lastMoveId: moveRef.id,
    ...(purchase.cost !== undefined ? { cost: purchase.cost } : {}),
    createdAt: serverTimestamp(),
    createdBy: by.uid,
    updatedAt: serverTimestamp(),
  })
  batch.set(moveRef, { medicineId: ref.id, medicineName: v.name, change: v.stock, kind: 'open', ...purchase, date, by: by.uid, byName: by.name, at: serverTimestamp() })
  return { id: ref.id, committed: batch.commit() }
}

/** Owner: name, price, alert level, or stop selling it (old sales keep their meaning). */
export function updateMedicine(db: Firestore, clinicId: string, id: string, change: Partial<Pick<Medicine, 'name' | 'price' | 'lowAt' | 'active' | 'cost'>>): Promise<void> {
  const batch = writeBatch(db)
  batch.update(doc(medicinesCol(db, clinicId), id), { ...change, updatedAt: serverTimestamp() })
  return batch.commit()
}

/** A delivery: units added to stock. */
export function addStock(db: Firestore, clinicId: string, by: Actor, m: Pick<Medicine, 'id' | 'name'>, units: number, date: string, purchase: Purchase = {}): Promise<void> {
  const batch = writeBatch(db)
  moveInBatch(batch, db, clinicId, by, { medicineId: m.id, medicineName: m.name, change: units, kind: 'add', date, purchase })
  return batch.commit()
}

/** Owner: set the count to what was found on the shelf, with why it differs. */
export function correctStock(db: Firestore, clinicId: string, by: Actor, m: Pick<Medicine, 'id' | 'name' | 'stock'>, counted: number, reason: string, date: string): Promise<void> {
  const batch = writeBatch(db)
  moveInBatch(batch, db, clinicId, by, { medicineId: m.id, medicineName: m.name, change: counted - m.stock, kind: 'correct', reason: reason.trim(), date })
  return batch.commit()
}

export const saleMoveId = (billId: string, medicineId: string) => `sale-${billId}-${medicineId}`
export const returnMoveId = (billId: string, medicineId: string) => `return-${billId}-${medicineId}`

function namesOf(items: BillItem[]): Map<string, string> {
  return new Map(items.filter((i) => i.medicineId).map((i) => [i.medicineId!, i.name]))
}

/** Part of saving a sale: takes the sold units off stock. */
export function stockOutInBatch(batch: WriteBatch, db: Firestore, clinicId: string, by: Actor, bill: { id: string; billNo: string; items: BillItem[] }, date: string): void {
  const names = namesOf(bill.items)
  for (const [medicineId, units] of unitsByMedicine(bill.items)) {
    moveInBatch(
      batch, db, clinicId, by,
      { medicineId, medicineName: names.get(medicineId)!, change: -units, kind: 'sale', billId: bill.id, billNo: bill.billNo, date },
      saleMoveId(bill.id, medicineId),
    )
  }
}

/** Part of cancelling a sale: puts its units back in stock. */
export function stockBackInBatch(batch: WriteBatch, db: Firestore, clinicId: string, by: Actor, bill: { id: string; billNo: string; items: BillItem[] }, date: string): void {
  const names = namesOf(bill.items)
  for (const [medicineId, units] of unitsByMedicine(bill.items)) {
    moveInBatch(
      batch, db, clinicId, by,
      { medicineId, medicineName: names.get(medicineId)!, change: units, kind: 'return', billId: bill.id, billNo: bill.billNo, date },
      returnMoveId(bill.id, medicineId),
    )
  }
}

// ---------- live reads ----------

export function watchMedicines(db: Firestore, clinicId: string, cb: (m: Medicine[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(medicinesCol(db, clinicId), orderBy('name')),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Medicine)),
    onError,
  )
}

/** A medicine's history, newest first. */
export function watchMoves(db: Firestore, clinicId: string, medicineId: string, max: number, cb: (m: StockMove[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(movesCol(db, clinicId), where('medicineId', '==', medicineId), orderBy('at', 'desc'), limit(max)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }) as StockMove)),
    onError,
  )
}

/** Recent deliveries (opening stock and stock added) of every medicine, for the expiry list. */
export function watchDeliveries(db: Firestore, clinicId: string, max: number, cb: (m: StockMove[]) => void, onError?: (e: Error) => void): Unsubscribe {
  return onSnapshot(
    query(movesCol(db, clinicId), where('kind', 'in', ['open', 'add']), orderBy('at', 'desc'), limit(max)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }) as StockMove)),
    onError,
  )
}
