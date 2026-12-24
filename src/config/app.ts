/** Product-level constants. The product name is a placeholder until branding is decided. */
export const APP_NAME = 'ClinicDesk'
export const CURRENCY = 'INR'
export const LOCALE = 'en-IN'

/**
 * Your sales/support WhatsApp number (10 digits), shown when a trial ends or a
 * payment is due. Set VITE_SUPPORT_PHONE in .env.local; empty hides the button.
 */
export const SUPPORT_PHONE: string = (import.meta.env.VITE_SUPPORT_PHONE ?? '').replace(/\D/g, '').slice(-10)

export const supportWhatsAppLink = (text: string) => `https://wa.me/91${SUPPORT_PHONE}?text=${encodeURIComponent(text)}`

/**
 * What the clinic pays after the free trial, in your words, e.g. "₹399 a month after the trial".
 * Set VITE_PRICE_NOTE once the price is decided; until then the public page says the price
 * is shared before the trial ends, rather than showing a made-up number.
 */
export const PRICE_NOTE: string = (import.meta.env.VITE_PRICE_NOTE ?? '').trim()

/** e.g. "0.9.0 (a1b2c3d)"; set at build time. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'

/** The company behind the product: copyright line, logo and contact details. */
export const COMPANY = {
  name: 'M2P Nexus',
  place: 'Madurai, Tamil Nadu',
  email: 'hello@m2pnexus.com',
  /** 10-digit Indian mobile numbers. */
  phones: ['9944283316', '6380465605'],
  /** Put the logo file at public/brand/company-logo.png; until then nothing is shown in its place. */
  logo: '/brand/company-logo.png',
}

export const COPYRIGHT_YEAR = new Date().getFullYear()
