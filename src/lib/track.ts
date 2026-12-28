/**
 * Product analytics events (see docs/PRODUCT-STRATEGY.md, 4.2).
 *
 * No tracker is installed: choosing one is a privacy decision. Until one is added (for example
 * Firebase Analytics or a tag manager that defines `window.dataLayer`), events go nowhere.
 * Events must never carry patient names, phone numbers or other personal data.
 */
export type TrackEvent =
  | { event: 'landing_view'; referrer: 'direct' | 'whatsapp' | 'search' | 'other' }
  | { event: 'trial_cta_click'; position: 'hero' | 'plans' | 'footer' }
  | { event: 'plans_cta_click'; position: 'header' | 'hero' }
  | { event: 'contact_click'; channel: 'phone' | 'email' | 'whatsapp' }

type DataLayer = { push: (e: Record<string, unknown>) => void }

export function track(e: TrackEvent): void {
  const layer = (globalThis as { dataLayer?: DataLayer }).dataLayer
  try {
    layer?.push({ ...e })
  } catch {
    // A broken tracker must never break the page.
  }
}

/** Where a visitor came from, without keeping the address itself. */
export function referrerKind(referrer: string, search: string): 'direct' | 'whatsapp' | 'search' | 'other' {
  if (/[?&]utm_source=whatsapp\b/i.test(search) || /whatsapp|wa\.me/i.test(referrer)) return 'whatsapp'
  if (!referrer) return 'direct'
  if (/google\.|bing\.|duckduckgo\.|yahoo\./i.test(referrer)) return 'search'
  return 'other'
}
