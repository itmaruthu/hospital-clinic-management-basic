/**
 * Specialty templates. Picking a specialty at sign-up loads these services and
 * default fees; the clinic can edit prices, add or hide services afterwards.
 */
export interface ServiceTemplate {
  name: string
  price: number
}

export interface Specialty {
  id: string
  label: string
  services: ServiceTemplate[]
}

export const SPECIALTIES = [
  {
    id: 'general',
    label: 'General Medicine',
    services: [
      { name: 'Consultation', price: 200 },
      { name: 'Review Visit', price: 100 },
      { name: 'Injection', price: 50 },
      { name: 'Dressing', price: 100 },
      { name: 'Nebulization', price: 100 },
      { name: 'BP / Sugar Check', price: 50 },
      { name: 'IV Fluids', price: 300 },
    ],
  },
  {
    id: 'pediatrics',
    label: 'Pediatrics (Child Care)',
    services: [
      { name: 'Consultation', price: 300 },
      { name: 'Review Visit', price: 150 },
      { name: 'Vaccination (admin fee)', price: 100 },
      { name: 'Nebulization', price: 100 },
      { name: 'Growth Check', price: 100 },
    ],
  },
  {
    id: 'orthopedics',
    label: 'Orthopedics',
    services: [
      { name: 'Consultation', price: 400 },
      { name: 'Review Visit', price: 200 },
      { name: 'Plaster / POP', price: 800 },
      { name: 'Splint / Bandage', price: 300 },
      { name: 'Joint Injection', price: 500 },
      { name: 'Dressing', price: 150 },
    ],
  },
  {
    id: 'gynecology',
    label: 'Obstetrics & Gynecology',
    services: [
      { name: 'Consultation', price: 400 },
      { name: 'Antenatal Check-up', price: 300 },
      { name: 'Review Visit', price: 200 },
      { name: 'Injection', price: 50 },
      { name: 'Pap Smear', price: 500 },
    ],
  },
  {
    id: 'dental',
    label: 'Dental',
    services: [
      { name: 'Consultation', price: 200 },
      { name: 'Scaling & Cleaning', price: 800 },
      { name: 'Filling', price: 800 },
      { name: 'Extraction', price: 600 },
      { name: 'Root Canal (per sitting)', price: 2000 },
      { name: 'Dental X-ray (IOPA)', price: 200 },
    ],
  },
  {
    id: 'ent',
    label: 'ENT',
    services: [
      { name: 'Consultation', price: 300 },
      { name: 'Review Visit', price: 150 },
      { name: 'Ear Wax Removal', price: 300 },
      { name: 'Nasal Endoscopy', price: 800 },
    ],
  },
  {
    id: 'dermatology',
    label: 'Dermatology (Skin)',
    services: [
      { name: 'Consultation', price: 400 },
      { name: 'Review Visit', price: 200 },
      { name: 'Chemical Peel', price: 1500 },
      { name: 'Wart / Mole Removal', price: 1000 },
    ],
  },
  {
    id: 'other',
    label: 'Other',
    services: [
      { name: 'Consultation', price: 200 },
      { name: 'Review Visit', price: 100 },
    ],
  },
] as const satisfies readonly Specialty[]

export type SpecialtyId = (typeof SPECIALTIES)[number]['id']

export function getSpecialty(id: string): Specialty {
  return SPECIALTIES.find((s) => s.id === id) ?? SPECIALTIES[SPECIALTIES.length - 1]
}
