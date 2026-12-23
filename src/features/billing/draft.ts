import { rupeesText, toPaise, type DraftItem } from '../../domain/billing'
import type { Service } from '../../domain/types'

let keySeq = 0
export const newLineKey = () => `l${++keySeq}`

export function draftFromService(s: Service): DraftItem {
  return { key: newLineKey(), serviceId: s.id, name: s.name, qty: 1, price: rupeesText(toPaise(s.price)) }
}

export function blankLine(): DraftItem {
  return { key: newLineKey(), serviceId: null, name: '', qty: 1, price: '' }
}

/** A service picked from the common list: its name, and the amount left for the user to type. */
export function draftFromCatalog(name: string): DraftItem {
  return { key: newLineKey(), serviceId: null, name, qty: 1, price: '', focusPrice: true }
}
