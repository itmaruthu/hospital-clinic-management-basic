/**
 * Built-in list of common tests for a small clinic lab in India.
 *
 * Reference ranges are typical adult values printed by many Indian labs. They
 * depend on the method and the machine, so each clinic can set its own ranges
 * (Lab → Tests and prices). The clinic is responsible for the ranges it prints.
 */

export type ResultKind = 'number' | 'choice' | 'text'
export type Sample = 'Blood' | 'Urine' | 'Stool' | 'Sputum' | 'Swab' | 'Other'

export interface RefRange {
  /** Applies to this sex only; missing = everyone. */
  sex?: 'male' | 'female'
  low?: number
  high?: number
}

export interface LabParam {
  key: string
  name: string
  unit?: string
  kind: ResultKind
  /** For choice results. */
  choices?: string[]
  /** Choices flagged as abnormal. */
  abnormal?: string[]
  /** For number results: the first matching range is used (sex-specific first). */
  ranges?: RefRange[]
  /** Printed when there is no numeric range, e.g. "< 1:80". */
  rangeText?: string
  /** Values beyond these are critical: tell the doctor at once. */
  critLow?: number
  critHigh?: number
  /** Pre-filled for text results, e.g. "Pale yellow". */
  usual?: string
}

export interface LabTestDef {
  code: string
  name: string
  group: string
  sample: Sample
  params: LabParam[]
  /** Results shown only to the owner and doctors (HIV: informed consent and confidentiality by law). */
  confidential?: boolean
}

const POS_NEG = ['Negative', 'Positive']
const REACTIVE = ['Non-reactive', 'Reactive']
const PLUSES = ['Nil', 'Trace', '+', '++', '+++', '++++']
const num = (key: string, name: string, unit: string, ranges: RefRange[], extra: Partial<LabParam> = {}): LabParam => ({
  key,
  name,
  unit,
  kind: 'number',
  ranges,
  ...extra,
})
const choice = (key: string, name: string, choices: string[], abnormal: string[], extra: Partial<LabParam> = {}): LabParam => ({
  key,
  name,
  kind: 'choice',
  choices,
  abnormal,
  ...extra,
})
const text = (key: string, name: string, usual = '', extra: Partial<LabParam> = {}): LabParam => ({
  key,
  name,
  kind: 'text',
  usual,
  ...extra,
})
const r = (low?: number, high?: number, sex?: 'male' | 'female'): RefRange => ({ low, high, ...(sex ? { sex } : {}) })

const WIDAL = ['< 1:20', '1:20', '1:40', '1:80', '1:160', '1:320', '1:640']
const WIDAL_HIGH = ['1:160', '1:320', '1:640']

export const LAB_CATALOG: LabTestDef[] = [
  // ---- Haematology ----
  {
    code: 'cbc',
    name: 'Complete Blood Count (CBC)',
    group: 'Haematology',
    sample: 'Blood',
    params: [
      num('hb', 'Haemoglobin', 'g/dL', [r(13, 17, 'male'), r(12, 15, 'female'), r(11, 16)], { critLow: 7, critHigh: 20 }),
      num('tlc', 'Total WBC count (TLC)', 'cells/µL', [r(4000, 11000)], { critLow: 2000, critHigh: 30000 }),
      num('neu', 'Neutrophils', '%', [r(40, 75)]),
      num('lym', 'Lymphocytes', '%', [r(20, 40)]),
      num('mono', 'Monocytes', '%', [r(2, 10)]),
      num('eos', 'Eosinophils', '%', [r(1, 6)]),
      num('baso', 'Basophils', '%', [r(0, 2)]),
      num('rbc', 'RBC count', 'million/µL', [r(4.5, 5.5, 'male'), r(3.8, 4.8, 'female')]),
      num('pcv', 'PCV / Haematocrit', '%', [r(40, 50, 'male'), r(36, 46, 'female')]),
      num('mcv', 'MCV', 'fL', [r(83, 101)]),
      num('mch', 'MCH', 'pg', [r(27, 32)]),
      num('mchc', 'MCHC', 'g/dL', [r(31.5, 34.5)]),
      num('plt', 'Platelet count', 'cells/µL', [r(150000, 410000)], { critLow: 50000, critHigh: 1000000 }),
    ],
  },
  {
    code: 'hb',
    name: 'Haemoglobin',
    group: 'Haematology',
    sample: 'Blood',
    params: [num('hb', 'Haemoglobin', 'g/dL', [r(13, 17, 'male'), r(12, 15, 'female'), r(11, 16)], { critLow: 7 })],
  },
  {
    code: 'esr',
    name: 'ESR',
    group: 'Haematology',
    sample: 'Blood',
    params: [num('esr', 'ESR (Westergren)', 'mm/hr', [r(0, 15, 'male'), r(0, 20, 'female')])],
  },
  {
    code: 'plt',
    name: 'Platelet count',
    group: 'Haematology',
    sample: 'Blood',
    params: [num('plt', 'Platelet count', 'cells/µL', [r(150000, 410000)], { critLow: 50000 })],
  },
  {
    code: 'aec',
    name: 'Absolute eosinophil count',
    group: 'Haematology',
    sample: 'Blood',
    params: [num('aec', 'Absolute eosinophil count', 'cells/µL', [r(40, 440)])],
  },
  {
    code: 'bgroup',
    name: 'Blood group and Rh',
    group: 'Haematology',
    sample: 'Blood',
    params: [choice('abo', 'ABO group', ['A', 'B', 'AB', 'O'], []), choice('rh', 'Rh (D)', ['Positive', 'Negative'], [])],
  },
  {
    code: 'btct',
    name: 'Bleeding and clotting time',
    group: 'Haematology',
    sample: 'Blood',
    params: [num('bt', 'Bleeding time', 'min', [r(1, 6)]), num('ct', 'Clotting time', 'min', [r(4, 10)])],
  },
  { code: 'smear', name: 'Peripheral smear', group: 'Haematology', sample: 'Blood', params: [text('smear', 'Findings')] },

  // ---- Diabetes ----
  {
    code: 'fbs',
    name: 'Blood sugar, fasting',
    group: 'Diabetes',
    sample: 'Blood',
    params: [num('glu', 'Glucose, fasting', 'mg/dL', [r(70, 100)], { critLow: 50, critHigh: 400 })],
  },
  {
    code: 'ppbs',
    name: 'Blood sugar, after food (PP)',
    group: 'Diabetes',
    sample: 'Blood',
    params: [num('glu', 'Glucose, 2 hours after food', 'mg/dL', [r(70, 140)], { critLow: 50, critHigh: 400 })],
  },
  {
    code: 'rbs',
    name: 'Blood sugar, random',
    group: 'Diabetes',
    sample: 'Blood',
    params: [num('glu', 'Glucose, random', 'mg/dL', [r(70, 140)], { critLow: 50, critHigh: 400 })],
  },
  {
    code: 'hba1c',
    name: 'HbA1c',
    group: 'Diabetes',
    sample: 'Blood',
    params: [num('a1c', 'HbA1c', '%', [r(4, 5.6)], { rangeText: 'Normal < 5.7 · Prediabetes 5.7–6.4 · Diabetes ≥ 6.5' })],
  },

  // ---- Biochemistry ----
  {
    code: 'lipid',
    name: 'Lipid profile',
    group: 'Biochemistry',
    sample: 'Blood',
    params: [
      num('tc', 'Total cholesterol', 'mg/dL', [r(undefined, 200)]),
      num('tg', 'Triglycerides', 'mg/dL', [r(undefined, 150)]),
      num('hdl', 'HDL cholesterol', 'mg/dL', [r(40, undefined, 'male'), r(50, undefined, 'female'), r(40)]),
      num('ldl', 'LDL cholesterol', 'mg/dL', [r(undefined, 100)]),
      num('vldl', 'VLDL cholesterol', 'mg/dL', [r(undefined, 30)]),
    ],
  },
  {
    code: 'lft',
    name: 'Liver function test (LFT)',
    group: 'Biochemistry',
    sample: 'Blood',
    params: [
      num('tbil', 'Bilirubin, total', 'mg/dL', [r(0.3, 1.2)]),
      num('dbil', 'Bilirubin, direct', 'mg/dL', [r(0, 0.3)]),
      num('ast', 'SGOT (AST)', 'U/L', [r(0, 40)]),
      num('alt', 'SGPT (ALT)', 'U/L', [r(0, 41, 'male'), r(0, 33, 'female'), r(0, 41)]),
      num('alp', 'Alkaline phosphatase', 'U/L', [r(40, 130)]),
      num('tp', 'Total protein', 'g/dL', [r(6.4, 8.3)]),
      num('alb', 'Albumin', 'g/dL', [r(3.5, 5.2)]),
    ],
  },
  {
    code: 'rft',
    name: 'Kidney function test (RFT)',
    group: 'Biochemistry',
    sample: 'Blood',
    params: [
      num('urea', 'Blood urea', 'mg/dL', [r(15, 40)]),
      num('creat', 'Serum creatinine', 'mg/dL', [r(0.7, 1.3, 'male'), r(0.6, 1.1, 'female'), r(0.6, 1.3)]),
      num('ua', 'Uric acid', 'mg/dL', [r(3.4, 7, 'male'), r(2.4, 6, 'female'), r(2.4, 7)]),
      num('na', 'Sodium', 'mmol/L', [r(135, 145)], { critLow: 120, critHigh: 160 }),
      num('k', 'Potassium', 'mmol/L', [r(3.5, 5.1)], { critLow: 2.8, critHigh: 6.2 }),
      num('cl', 'Chloride', 'mmol/L', [r(98, 107)]),
    ],
  },
  {
    code: 'creat',
    name: 'Serum creatinine',
    group: 'Biochemistry',
    sample: 'Blood',
    params: [num('creat', 'Serum creatinine', 'mg/dL', [r(0.7, 1.3, 'male'), r(0.6, 1.1, 'female'), r(0.6, 1.3)])],
  },
  { code: 'urea', name: 'Blood urea', group: 'Biochemistry', sample: 'Blood', params: [num('urea', 'Blood urea', 'mg/dL', [r(15, 40)])] },
  {
    code: 'ua',
    name: 'Uric acid',
    group: 'Biochemistry',
    sample: 'Blood',
    params: [num('ua', 'Uric acid', 'mg/dL', [r(3.4, 7, 'male'), r(2.4, 6, 'female'), r(2.4, 7)])],
  },
  {
    code: 'elec',
    name: 'Serum electrolytes',
    group: 'Biochemistry',
    sample: 'Blood',
    params: [
      num('na', 'Sodium', 'mmol/L', [r(135, 145)], { critLow: 120, critHigh: 160 }),
      num('k', 'Potassium', 'mmol/L', [r(3.5, 5.1)], { critLow: 2.8, critHigh: 6.2 }),
      num('cl', 'Chloride', 'mmol/L', [r(98, 107)]),
    ],
  },
  { code: 'ca', name: 'Serum calcium', group: 'Biochemistry', sample: 'Blood', params: [num('ca', 'Calcium', 'mg/dL', [r(8.6, 10.2)])] },
  { code: 'amyl', name: 'Serum amylase', group: 'Biochemistry', sample: 'Blood', params: [num('amyl', 'Amylase', 'U/L', [r(28, 100)])] },
  {
    code: 'thyroid',
    name: 'Thyroid profile (T3, T4, TSH)',
    group: 'Hormones and vitamins',
    sample: 'Blood',
    params: [
      num('t3', 'T3, total', 'ng/mL', [r(0.8, 2)]),
      num('t4', 'T4, total', 'µg/dL', [r(5.1, 14.1)]),
      num('tsh', 'TSH', 'µIU/mL', [r(0.27, 4.2)]),
    ],
  },
  { code: 'tsh', name: 'TSH', group: 'Hormones and vitamins', sample: 'Blood', params: [num('tsh', 'TSH', 'µIU/mL', [r(0.27, 4.2)])] },
  {
    code: 'vitd',
    name: 'Vitamin D (25-OH)',
    group: 'Hormones and vitamins',
    sample: 'Blood',
    params: [
      num('vitd', 'Vitamin D, 25-hydroxy', 'ng/mL', [r(30, 100)], { rangeText: 'Deficient < 20 · Insufficient 20–29 · Sufficient 30–100' }),
    ],
  },
  {
    code: 'b12',
    name: 'Vitamin B12',
    group: 'Hormones and vitamins',
    sample: 'Blood',
    params: [num('b12', 'Vitamin B12', 'pg/mL', [r(211, 911)])],
  },

  // ---- Infections and serology ----
  {
    code: 'crp',
    name: 'CRP (quantitative)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [num('crp', 'C-reactive protein', 'mg/L', [r(0, 6)])],
  },
  {
    code: 'widal',
    name: 'Widal test (slide)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [
      choice('o', 'S. Typhi O', WIDAL, WIDAL_HIGH, { rangeText: 'Significant ≥ 1:160' }),
      choice('h', 'S. Typhi H', WIDAL, WIDAL_HIGH, { rangeText: 'Significant ≥ 1:160' }),
      choice('ah', 'S. Paratyphi AH', WIDAL, WIDAL_HIGH, { rangeText: 'Significant ≥ 1:160' }),
      choice('bh', 'S. Paratyphi BH', WIDAL, WIDAL_HIGH, { rangeText: 'Significant ≥ 1:160' }),
    ],
  },
  {
    code: 'typhidot',
    name: 'Typhoid IgM (rapid)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [choice('igm', 'Typhoid IgM', POS_NEG, ['Positive'])],
  },
  {
    code: 'dengue',
    name: 'Dengue NS1, IgM, IgG (rapid)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [
      choice('ns1', 'NS1 antigen', POS_NEG, ['Positive']),
      choice('igm', 'IgM antibody', POS_NEG, ['Positive']),
      choice('igg', 'IgG antibody', POS_NEG, ['Positive']),
    ],
  },
  {
    code: 'malaria',
    name: 'Malaria antigen (Pf / Pv, rapid)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [choice('pf', 'P. falciparum', POS_NEG, ['Positive']), choice('pv', 'P. vivax', POS_NEG, ['Positive'])],
  },
  {
    code: 'mp',
    name: 'Malaria parasite (smear)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [
      choice(
        'mp',
        'Malaria parasite',
        ['Not seen', 'P. vivax seen', 'P. falciparum seen', 'Mixed seen'],
        ['P. vivax seen', 'P. falciparum seen', 'Mixed seen'],
      ),
    ],
  },
  {
    code: 'hbsag',
    name: 'HBsAg (Hepatitis B)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [choice('hbsag', 'HBsAg', REACTIVE, ['Reactive'])],
  },
  {
    code: 'hcv',
    name: 'Anti-HCV (Hepatitis C)',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [choice('hcv', 'Anti-HCV', REACTIVE, ['Reactive'])],
  },
  {
    code: 'hiv',
    name: 'HIV 1 and 2 (rapid)',
    group: 'Infections and serology',
    sample: 'Blood',
    confidential: true,
    params: [choice('hiv', 'HIV 1 and 2 antibodies', REACTIVE, ['Reactive'])],
  },
  {
    code: 'vdrl',
    name: 'VDRL',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [choice('vdrl', 'VDRL', REACTIVE, ['Reactive'])],
  },
  {
    code: 'ra',
    name: 'RA factor',
    group: 'Infections and serology',
    sample: 'Blood',
    params: [choice('ra', 'Rheumatoid factor', POS_NEG, ['Positive'])],
  },
  { code: 'aso', name: 'ASO titre', group: 'Infections and serology', sample: 'Blood', params: [num('aso', 'ASO', 'IU/mL', [r(0, 200)])] },
  {
    code: 'afb',
    name: 'Sputum AFB',
    group: 'Infections and serology',
    sample: 'Sputum',
    params: [choice('afb', 'Acid-fast bacilli', ['Not seen', 'Seen'], ['Seen'])],
  },

  // ---- Urine and stool ----
  {
    code: 'urine',
    name: 'Urine routine',
    group: 'Urine and stool',
    sample: 'Urine',
    params: [
      text('colour', 'Colour', 'Pale yellow'),
      choice('appearance', 'Appearance', ['Clear', 'Slightly turbid', 'Turbid'], ['Turbid']),
      num('ph', 'pH', '', [r(4.5, 8)]),
      num('sg', 'Specific gravity', '', [r(1.005, 1.03)]),
      choice('protein', 'Protein (albumin)', PLUSES, PLUSES.slice(2)),
      choice('sugar', 'Sugar', PLUSES, PLUSES.slice(1)),
      choice('ketones', 'Ketones', POS_NEG, ['Positive']),
      choice('bile', 'Bile salts and pigments', ['Absent', 'Present'], ['Present']),
      text('pus', 'Pus cells', '0–2', { unit: '/hpf', rangeText: '0–5' }),
      text('rbc', 'Red blood cells', 'Nil', { unit: '/hpf', rangeText: 'Nil' }),
      text('epi', 'Epithelial cells', '0–2', { unit: '/hpf', rangeText: 'Few' }),
      text('casts', 'Casts', 'Nil'),
      text('crystals', 'Crystals', 'Nil'),
    ],
  },
  {
    code: 'upt',
    name: 'Urine pregnancy test (hCG)',
    group: 'Urine and stool',
    sample: 'Urine',
    params: [choice('hcg', 'Urine hCG', POS_NEG, [])],
  },
  {
    code: 'stool',
    name: 'Stool routine',
    group: 'Urine and stool',
    sample: 'Stool',
    params: [
      text('colour', 'Colour', 'Brown'),
      choice('consistency', 'Consistency', ['Formed', 'Semi-formed', 'Loose', 'Watery'], ['Loose', 'Watery']),
      choice('ova', 'Ova / cysts', ['Not seen', 'Seen'], ['Seen']),
      choice('occult', 'Occult blood', POS_NEG, ['Positive']),
      text('pus', 'Pus cells', 'Nil', { unit: '/hpf' }),
    ],
  },
]

export const LAB_GROUPS = [...new Set(LAB_CATALOG.map((t) => t.group))]

export function catalogTest(code: string): LabTestDef | undefined {
  return LAB_CATALOG.find((t) => t.code === code)
}
