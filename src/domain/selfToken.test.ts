import { checkSelfTokenInput, sameName, selfTokenCode, selfTokenUrl } from './selfToken'

describe('patient self-token', () => {
  it('makes a code that changes every day and with the secret', async () => {
    const a = await selfTokenCode('secret-1', 'c1', '2026-12-24')
    expect(a).toMatch(/^[A-Za-z0-9_-]{16}$/)
    expect(await selfTokenCode('secret-1', 'c1', '2026-12-24')).toBe(a)
    expect(await selfTokenCode('secret-1', 'c1', '2026-12-25')).not.toBe(a)
    expect(await selfTokenCode('secret-2', 'c1', '2026-12-24')).not.toBe(a)
    expect(selfTokenUrl('https://x.web.app', 'c1', a)).toBe(`https://x.web.app/t/c1?c=${a}`)
  })

  it('checks the name and phone', () => {
    expect(checkSelfTokenInput(' Lakshmi  Devi ', '+91 98765 43210').value).toEqual({ name: 'Lakshmi Devi', phone: '9876543210' })
    expect(checkSelfTokenInput('லட்சுமி', '9876543210').value?.name).toBe('லட்சுமி')
    expect(checkSelfTokenInput('A', '123').errors).toEqual({ name: 'Enter your name', phone: 'Enter a 10-digit mobile number' })
    expect(checkSelfTokenInput('<script>', '9876543210').errors.name).toBe('Use letters only')
  })

  it('matches a family member on a shared phone by name', () => {
    expect(sameName('Lakshmi Devi', 'lakshmi  devi')).toBe(true)
    expect(sameName('Lakshmi Devi', 'Ravi Kumar')).toBe(false)
  })
})
