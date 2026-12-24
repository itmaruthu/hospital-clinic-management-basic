import { collection, doc, getDocFromServer, getDocsFromServer, Timestamp, type Firestore } from 'firebase/firestore'

/** Everything a clinic owns, collection by collection. */
export const BACKUP_COLLECTIONS = ['patients', 'visits', 'bills', 'payments', 'expenses', 'services', 'members', 'invites', 'counters', 'audit', 'medicines', 'stockMoves', 'prescriptions'] as const
export type BackupCollection = (typeof BACKUP_COLLECTIONS)[number]

export interface ClinicBackup {
  format: 'clinicdesk-backup'
  version: 1
  exportedAt: string
  clinicId: string
  clinic: Record<string, unknown>
  collections: Record<BackupCollection, Record<string, unknown>[]>
}

/** Firestore values made plain JSON: timestamps become ISO strings. */
export function plain(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (Array.isArray(value)) return value.map(plain)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, plain(v)]))
  }
  return value
}

/**
 * Reads the whole clinic from the server (never from this device's cache, so
 * nothing is missed). Owners only; needs internet.
 */
export async function exportClinic(db: Firestore, clinicId: string, onProgress?: (name: BackupCollection, count: number) => void): Promise<ClinicBackup> {
  const clinic = await getDocFromServer(doc(db, 'clinics', clinicId))
  const collections = {} as ClinicBackup['collections']
  for (const name of BACKUP_COLLECTIONS) {
    const snap = await getDocsFromServer(collection(db, 'clinics', clinicId, name))
    collections[name] = snap.docs.map((d) => ({ id: d.id, ...(plain(d.data()) as Record<string, unknown>) }))
    onProgress?.(name, snap.size)
  }
  return {
    format: 'clinicdesk-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    clinicId,
    clinic: plain(clinic.data() ?? {}) as Record<string, unknown>,
    collections,
  }
}
