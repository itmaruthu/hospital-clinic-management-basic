import { catalogWithout, SERVICE_CATALOG } from './serviceCatalog'

describe('service catalogue', () => {
  it('has no service twice', () => {
    const all = SERVICE_CATALOG.flatMap((g) => g.services.map((s) => s.toLowerCase()))
    expect(new Set(all).size).toBe(all.length)
  })

  it("leaves out services the clinic already has, whatever the case", () => {
    const left = catalogWithout(['consultation', ' Dressing ']).flatMap((g) => g.services)
    expect(left).not.toContain('Consultation')
    expect(left).not.toContain('Dressing')
    expect(left).toContain('Large Dressing')
  })
})
