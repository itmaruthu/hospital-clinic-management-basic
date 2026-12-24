import {
  byDoctor,
  clinicDoctors,
  doctorCredentials,
  doctorField,
  EMPTY_DOCTOR,
  mainDoctor,
  mainDoctorUpdate,
  regNoLine,
  validateDoctor,
} from './doctors'
import { tokenCounterId } from './visits'

describe('more than one doctor', () => {
  const clinic = {
    doctorName: 'Dr. Priya',
    doctors: [
      { id: 'd1', name: 'Dr. Arun', room: 'Room 2', active: true },
      { id: 'd2', name: 'Dr. Old', active: false },
    ],
  }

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

  it('checks a doctor and their details', () => {
    const d = (x: Partial<typeof EMPTY_DOCTOR>) => ({ ...EMPTY_DOCTOR, ...x })
    expect(validateDoctor(d({ name: ' Dr.  Arun ' }), []).value).toEqual({ name: 'Dr. Arun' })
    expect(
      validateDoctor(
        d({ name: 'Dr. Arun', qualification: 'MBBS,  MD', specialisation: 'Child specialist', regNo: 'TNMC 12345/2010', room: 'Room 2' }),
        [],
      ).value,
    ).toEqual({
      name: 'Dr. Arun',
      qualification: 'MBBS, MD',
      specialisation: 'Child specialist',
      regNo: 'TNMC 12345/2010',
      room: 'Room 2',
    })
    expect(validateDoctor(d({ name: 'dr. priya' }), ['Dr. Priya']).errors.name).toBe('This doctor is already in the list')
    expect(validateDoctor(d({}), []).errors.name).toBe("Enter the doctor's name")
    expect(validateDoctor(d({ name: 'A', regNo: '<b>' }), []).errors.regNo).toBe('Use letters, numbers, / or - only')
    expect(validateDoctor(d({ name: 'A', qualification: 'x'.repeat(81) }), []).errors.qualification).toBe('Keep it under 80 letters')
  })

  it("keeps the main doctor's details on the clinic", () => {
    const c = { doctorName: 'Dr. Priya', doctorQualification: 'MBBS', doctorSpecialisation: '', doctorRegNo: 'TNMC 1' }
    expect(mainDoctor(c)).toEqual({ id: 'main', name: 'Dr. Priya', qualification: 'MBBS', regNo: 'TNMC 1', active: true })
    expect(doctorCredentials({ qualification: 'MBBS, MD', specialisation: 'Child specialist' })).toBe('MBBS, MD · Child specialist')
    expect(regNoLine({ regNo: 'TNMC 1' })).toBe('Reg. No. TNMC 1')
    expect(mainDoctorUpdate({ name: 'Dr. P', regNo: 'X1' })).toEqual({
      doctorName: 'Dr. P',
      doctorQualification: '',
      doctorSpecialisation: '',
      doctorRegNo: 'X1',
      doctorRoom: '',
    })
  })

  it('splits patients and OP money by doctor', () => {
    const d = '2026-12-24'
    const rows = byDoctor(
      clinic.doctors,
      'Dr. Priya',
      [
        { status: 'done', date: d },
        { doctorId: 'd1', status: 'waiting', date: d },
        { doctorId: 'd1', status: 'cancelled', date: d },
        { doctorId: 'd2', status: 'done', date: d },
      ],
      [
        { kind: 'op', status: 'active', total: 30000, date: d },
        { doctorId: 'd1', kind: 'op', status: 'active', total: 50000, date: d },
        { kind: 'pharmacy', status: 'active', total: 9900, date: d },
      ],
      [
        { billKind: 'op', status: 'active', amount: 30000, date: d },
        { doctorId: 'd1', billKind: 'op', status: 'active', amount: 20000, date: d },
      ],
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
