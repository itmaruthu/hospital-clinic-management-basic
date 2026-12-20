import { Timestamp } from 'firebase/firestore'
import { groupQueue, nextToCall, openVisitFor, queueStats, tokenCounterId, type Visit, type VisitStatus } from './visits'

function visit(token: number, status: VisitStatus, patientId = `p${token}`): Visit {
  const t = Timestamp.now()
  return {
    id: `v${token}`, patientId, patientName: `Patient ${token}`, patientCode: `P-000${token}`, patientPhone: '',
    patientDob: null, patientGender: null, date: '2026-12-20', session: 'morning', token, status, complaint: '',
    createdAt: t, createdBy: 'u', updatedAt: t,
  }
}

const visits = [visit(3, 'waiting'), visit(1, 'done'), visit(2, 'with_doctor'), visit(5, 'cancelled'), visit(4, 'waiting')]

describe('queue', () => {
  it('groups by status in token order', () => {
    const g = groupQueue(visits)
    expect(g.withDoctor.map((v) => v.token)).toEqual([2])
    expect(g.waiting.map((v) => v.token)).toEqual([3, 4])
    expect(g.done.map((v) => v.token)).toEqual([1])
    expect(g.cancelled.map((v) => v.token)).toEqual([5])
  })

  it('counts patients without cancelled tokens; waiting includes the one with the doctor', () => {
    expect(queueStats(visits)).toEqual({ patients: 4, waiting: 3, done: 1 })
  })

  it('finds the next waiting token', () => {
    expect(nextToCall(visits)?.token).toBe(3)
    expect(nextToCall([])).toBeUndefined()
  })

  it("finds a patient's open token, ignoring finished or cancelled ones", () => {
    expect(openVisitFor(visits, 'p2')?.token).toBe(2)
    expect(openVisitFor(visits, 'p1')).toBeUndefined()
    expect(openVisitFor(visits, 'p5')).toBeUndefined()
  })

  it('uses one token counter per date and session', () => {
    expect(tokenCounterId('2026-12-20', 'evening')).toBe('tokens-2026-12-20-evening')
  })
})
