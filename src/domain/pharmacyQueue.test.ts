import { describe, expect, it } from 'vitest'
import { pharmacyQueue } from './pharmacyQueue'
import type { Prescription } from './rx'
import type { Visit } from './visits'

const at = (ms: number) => ({ toMillis: () => ms }) as unknown as import('firebase/firestore').Timestamp
const visit = (id: string, token: number, status: Visit['status'], doneAt?: number, extra: Partial<Visit> = {}) =>
  ({ id, token, status, session: 'morning', patientName: id, ...(doneAt !== undefined ? { doneAt: at(doneAt) } : {}), ...extra }) as Visit
const rx = (visitId: string, createdAt?: number) =>
  ({ id: visitId, visitId, items: [], ...(createdAt !== undefined ? { createdAt: at(createdAt) } : {}) }) as unknown as Prescription
const bill = (visitId: string, kind = 'pharmacy', status = 'active') => ({ kind, status, visitId })

describe('pharmacy queue', () => {
  it('lists finished consultations in the order the doctor finished them, not by token', () => {
    const q = pharmacyQueue([visit('a', 1, 'done', 300), visit('b', 2, 'done', 100), visit('c', 3, 'done', 200)], [], [])
    expect(q.map((e) => e.visit.id)).toEqual(['b', 'c', 'a'])
  })

  it('leaves out patients still waiting or with the doctor, and cancelled tokens', () => {
    const q = pharmacyQueue(
      [visit('w', 1, 'waiting'), visit('d', 2, 'with_doctor'), visit('x', 3, 'cancelled', 50), visit('ok', 4, 'done', 10)],
      [],
      [],
    )
    expect(q.map((e) => e.visit.id)).toEqual(['ok'])
  })

  it('attaches the prescription when one was entered, and includes a prescription written before "done"', () => {
    const q = pharmacyQueue(
      [visit('a', 1, 'done', 100), visit('b', 2, 'with_doctor'), visit('c', 3, 'done', 300)],
      [rx('a', 90), rx('b', 200)],
      [],
    )
    expect(q.map((e) => [e.visit.id, !!e.rx])).toEqual([
      ['a', true],
      ['b', true],
      ['c', false],
    ])
  })

  it('drops patients given medicines (active pharmacy bill) or marked not buying', () => {
    const visits = [
      visit('a', 1, 'done', 1),
      visit('b', 2, 'done', 2),
      visit('c', 3, 'done', 3, { pharmacy: 'skipped' }),
      visit('d', 4, 'done', 4),
    ]
    const bills = [bill('a'), bill('b', 'op'), bill('d', 'pharmacy', 'cancelled')]
    expect(pharmacyQueue(visits, [], bills).map((e) => e.visit.id)).toEqual(['b', 'd'])
  })

  it('puts a just-finished patient (time not yet from the server) last, then by token', () => {
    const q = pharmacyQueue([visit('new2', 9, 'done'), visit('old', 5, 'done', 100), visit('new1', 7, 'done')], [], [])
    expect(q.map((e) => e.visit.id)).toEqual(['old', 'new1', 'new2'])
  })

  it('is empty on a day with no visits', () => {
    expect(pharmacyQueue([], [], [])).toEqual([])
  })
})
