import { pageTitle } from './usePageTitle'

describe('pageTitle', () => {
  it('names each screen without patient details', () => {
    expect(pageTitle('/')).toBe('Today · ClinicDesk')
    expect(pageTitle('/patients/new')).toBe('New patient · ClinicDesk')
    expect(pageTitle('/patients/abc123')).toBe('Patient · ClinicDesk')
    expect(pageTitle('/patients/abc123/edit')).toBe('Edit patient · ClinicDesk')
    expect(pageTitle('/nowhere')).toBe('ClinicDesk')
  })
})
