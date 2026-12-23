/**
 * Common OP services across specialties, for the "Add a service" list on a bill.
 * No prices: fees differ from clinic to clinic, so the amount is typed on the bill.
 * A clinic's own fee list (Settings → Services & fees) is shown first, with its prices.
 */
export interface CatalogGroup {
  label: string
  services: string[]
}

export const SERVICE_CATALOG: CatalogGroup[] = [
  {
    label: 'Consultation',
    services: ['Consultation', 'Review Visit', 'Emergency Consultation', 'Night Consultation', 'Home Visit', 'Online Consultation'],
  },
  {
    label: 'Procedures',
    services: [
      'Injection',
      'IV Injection',
      'IV Fluids',
      'IV Cannula',
      'Dressing',
      'Large Dressing',
      'Suturing (Stitches)',
      'Stitch Removal',
      'Incision & Drainage',
      'Nebulization',
      'Oxygen',
      'Catheterisation',
      'Enema',
      'Ear Wax Removal',
      'Foreign Body Removal',
      'Nail Removal',
      'Cautery',
    ],
  },
  {
    label: 'Tests at the clinic',
    services: ['BP Check', 'Blood Sugar (GRBS)', 'ECG', 'Pulse Oximetry', 'Urine Pregnancy Test', 'Haemoglobin Test', 'Urine Test'],
  },
  {
    label: 'Mother and child',
    services: ['Vaccination (admin fee)', 'Growth Check', 'Antenatal Check-up', 'Pap Smear'],
  },
  {
    label: 'Bones and joints',
    services: ['Plaster / POP', 'Splint / Bandage', 'Joint Injection', 'Physiotherapy Session'],
  },
  {
    label: 'Dental',
    services: ['Scaling & Cleaning', 'Filling', 'Extraction', 'Root Canal (per sitting)', 'Dental X-ray (IOPA)'],
  },
  {
    label: 'Skin',
    services: ['Chemical Peel', 'Wart / Mole Removal'],
  },
  {
    label: 'Certificates',
    services: ['Medical Certificate', 'Fitness Certificate'],
  },
]

const norm = (s: string) => s.trim().toLowerCase()

/** The catalogue without services the clinic already has in its own fee list (matched by name). */
export function catalogWithout(names: string[]): CatalogGroup[] {
  const taken = new Set(names.map(norm))
  return SERVICE_CATALOG.map((g) => ({ ...g, services: g.services.filter((s) => !taken.has(norm(s))) })).filter((g) => g.services.length > 0)
}
