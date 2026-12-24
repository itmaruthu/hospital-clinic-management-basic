import { byDoctor, clinicDoctors, doctorField, validateDoctor } from './doctors'
import { tokenCounterId } from './visits'

describe('more than one doctor', () => {
  const clinic = { doctorName: 'Dr. Priya', doctors: [{ id: 'd1', name: 'Dr. Arun', room: 'Room 2', active: true }, { id: 'd2', name: 'Dr. Old', active: false }] }

  it('lists the main doctor first, and added ones only with Pro', () => {
    expect(clinicDoctors(clinic, true).map((d) => d.name)).toEqual(['Dr. Priya', 'Dr. Arun'])
    expect(clinicDoctors(clinic, false).map((d) => d.name)).toEqual(['Dr. Priya'])
  })

  it('numbers tokens per doctor, keeping the main doctor’s numbers as before', () => {
    expect(tokenCounterId('2026-12-24', 'morning')).toBe('tokens-2026-12-24-morning')
    expect(tokenCounterId('2026-12-24', 'morning', 'main')).toBe('tokens-2026-12-24-morning')
    expect(tokenCounterId('2026-12-24', 'morning', 'd1')).toBe('tokens-2026-12-24-morning-d1')
    expect(doctorField('main')).toEqual({})
    expect(doctorField('d1')).toEqual({ doctorId: 'd1' })
  })

  it('checks a new doctor', () => {
    expect(validateDoctor(' Dr.  Arun ', '', []).value).toEqual({ name: 'Dr. Arun' })
    expect(validateDoctor('dr. priya', '', ['Dr. Priya']).errors.name).toBe('This doctor is already in the list')
    expect(validateDoctor('', '', []).errors.name).toBe("Enter the doctor's name")
  })

  it('splits patients and OP money by doctor', () => {
    const d = '2026-12-24'
    const rows = byDoctor(
      clinic.doctors,
      'Dr. Priya',
      [{ status: 'done', date: d }, { doctorId: 'd1', status: 'waiting', date: d }, { doctorId: 'd1', status: 'cancelled', date: d }, { doctorId: 'd2', status: 'done', date: d }],
      [{ kind: 'op', status: 'active', total: 30000, date: d }, { doctorId: 'd1', kind: 'op', status: 'active', total: 50000, date: d }, { kind: 'pharmacy', status: 'active', total: 9900, date: d }],
      [{ billKind: 'op', status: 'active', amount: 30000, date: d }, { doctorId: 'd1', billKind: 'op', status: 'active', amount: 20000, date: d }],
      d,
      d,
    )
    expect(rows.map((r) => [r.name, r.tokens, r.billed, r.collected])).toEqual([
      ['Dr. Priya', 1, 30000, 30000],
      ['Dr. Arun', 1, 50000, 20000],
      ['Dr. Old', 1, 0, 0],
    ])
  })
})
