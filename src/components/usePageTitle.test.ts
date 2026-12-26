import { pageTitle } from './usePageTitle'

describe('pageTitle', () => {
  it('names each screen without patient details', () => {
    expect(pageTitle('/')).toBe('Today · MedFlow')
    expect(pageTitle('/patients/new')).toBe('New patient · MedFlow')
    expect(pageTitle('/patients/abc123')).toBe('Patient · MedFlow')
    expect(pageTitle('/patients/abc123/edit')).toBe('Edit patient · MedFlow')
    expect(pageTitle('/nowhere')).toBe('MedFlow')
  })
})
