/**
 * Optional readings taken at the desk before the patient sees the doctor:
 * temperature, BP, blood sugar, height and weight (BMI is worked out).
 * Saved on the visit, because they change from visit to visit.
 */

export type SugarKind = 'fasting' | 'random' | 'pp'

export const SUGAR_LABEL: Record<SugarKind, string> = { fasting: 'Fasting', random: 'Random', pp: 'After food (PP)' }

export interface Vitals {
  /** °F, one decimal. */
  temp?: number
  bpSys?: number
  bpDia?: number
  /** mg/dL */
  sugar?: number
  sugarKind?: SugarKind
  /** cm */
  height?: number
  /** kg, one decimal */
  weight?: number
}

export interface VitalsForm {
  temp: string
  bp: string
  sugar: string
  sugarKind: SugarKind
  height: string
  weight: string
}

export const EMPTY_VITALS: VitalsForm = { temp: '', bp: '', sugar: '', sugarKind: 'random', height: '', weight: '' }

/** Limits a desk reading can sensibly have; outside them it is almost surely a typing mistake. */
export const VITAL_LIMITS = {
  temp: [90, 110],
  bpSys: [50, 260],
  bpDia: [30, 160],
  sugar: [20, 800],
  height: [30, 250],
  weight: [1, 350],
} as const

function num(s: string): number | null {
  const t = s.trim()
  if (!/^\d+(\.\d+)?$/.test(t)) return null
  return Number(t)
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Checks the readings. Every one is optional; a blank is fine, a wrong value is not. */
export function validateVitals(f: VitalsForm): { value: Vitals | null; errors: Partial<Record<keyof VitalsForm, string>> } {
  const errors: Partial<Record<keyof VitalsForm, string>> = {}
  const v: Vitals = {}

  if (f.temp.trim()) {
    const t = num(f.temp)
    if (t === null) errors.temp = 'Enter a number, e.g. 98.6'
    else if (t >= 30 && t <= 45) errors.temp = 'Enter in °F, e.g. 98.6 (37 °C is 98.6 °F)'
    else if (t < VITAL_LIMITS.temp[0] || t > VITAL_LIMITS.temp[1]) errors.temp = 'Check the temperature (90 to 110 °F)'
    else v.temp = round1(t)
  }

  if (f.bp.trim()) {
    const m = /^\s*(\d{2,3})\s*\/\s*(\d{2,3})\s*$/.exec(f.bp)
    if (!m) errors.bp = 'Enter as top/bottom, e.g. 120/80'
    else {
      const sys = Number(m[1])
      const dia = Number(m[2])
      if (sys < VITAL_LIMITS.bpSys[0] || sys > VITAL_LIMITS.bpSys[1] || dia < VITAL_LIMITS.bpDia[0] || dia > VITAL_LIMITS.bpDia[1])
        errors.bp = 'Check the BP'
      else if (sys <= dia) errors.bp = 'The top number should be bigger, e.g. 120/80'
      else {
        v.bpSys = sys
        v.bpDia = dia
      }
    }
  }

  if (f.sugar.trim()) {
    const s = num(f.sugar)
    if (s === null || !Number.isInteger(s)) errors.sugar = 'Enter mg/dL as a whole number, e.g. 110'
    else if (s < VITAL_LIMITS.sugar[0] || s > VITAL_LIMITS.sugar[1]) errors.sugar = 'Check the sugar (20 to 800 mg/dL)'
    else {
      v.sugar = s
      v.sugarKind = f.sugarKind
    }
  }

  if (f.height.trim()) {
    const h = num(f.height)
    if (h === null) errors.height = 'Enter centimetres, e.g. 165'
    else if (h < VITAL_LIMITS.height[0] || h > VITAL_LIMITS.height[1]) errors.height = 'Check the height (30 to 250 cm)'
    else v.height = round1(h)
  }

  if (f.weight.trim()) {
    const w = num(f.weight)
    if (w === null) errors.weight = 'Enter kilograms, e.g. 62.5'
    else if (w < VITAL_LIMITS.weight[0] || w > VITAL_LIMITS.weight[1]) errors.weight = 'Check the weight (1 to 350 kg)'
    else v.weight = round1(w)
  }

  return { value: Object.keys(errors).length ? null : v, errors }
}

/** Body mass index (kg/m²), one decimal; null without both height and weight. */
export function bmi(v: Pick<Vitals, 'height' | 'weight'>): number | null {
  if (!v.height || !v.weight) return null
  const m = v.height / 100
  return round1(v.weight / (m * m))
}

/** Adult BMI band (WHO). Not shown for children, whose bands depend on age. */
export function bmiBand(value: number): string {
  if (value < 18.5) return 'Underweight'
  if (value < 25) return 'Normal'
  if (value < 30) return 'Overweight'
  return 'Obese'
}

/** BMI from what is typed so far, for the live hint on the form. */
export function bmiFromForm(f: Pick<VitalsForm, 'height' | 'weight'>): number | null {
  const h = num(f.height)
  const w = num(f.weight)
  if (h === null || w === null) return null
  if (h < VITAL_LIMITS.height[0] || h > VITAL_LIMITS.height[1] || w < VITAL_LIMITS.weight[0] || w > VITAL_LIMITS.weight[1]) return null
  return bmi({ height: h, weight: w })
}

export function hasVitals(v?: Vitals): v is Vitals {
  return !!v && Object.keys(v).length > 0
}

/** "Temp 101.2 °F · BP 130/85 · Sugar 140 (Random) · Ht 165 cm · Wt 70 kg · BMI 25.7" */
export function vitalsParts(v: Vitals, adult = true): string[] {
  const out: string[] = []
  if (v.temp !== undefined) out.push(`Temp ${v.temp} °F`)
  if (v.bpSys !== undefined && v.bpDia !== undefined) out.push(`BP ${v.bpSys}/${v.bpDia}`)
  if (v.sugar !== undefined) out.push(`Sugar ${v.sugar} mg/dL${v.sugarKind ? ` (${SUGAR_LABEL[v.sugarKind]})` : ''}`)
  if (v.height !== undefined) out.push(`Ht ${v.height} cm`)
  if (v.weight !== undefined) out.push(`Wt ${v.weight} kg`)
  const b = bmi(v)
  if (b !== null) out.push(`BMI ${b}${adult ? ` (${bmiBand(b)})` : ''}`)
  return out
}

/** Back to form text, for editing saved readings. */
export function vitalsToForm(v?: Vitals): VitalsForm {
  if (!v) return EMPTY_VITALS
  return {
    temp: v.temp?.toString() ?? '',
    bp: v.bpSys !== undefined && v.bpDia !== undefined ? `${v.bpSys}/${v.bpDia}` : '',
    sugar: v.sugar?.toString() ?? '',
    sugarKind: v.sugarKind ?? 'random',
    height: v.height?.toString() ?? '',
    weight: v.weight?.toString() ?? '',
  }
}
