/** Product-level constants. */
export const APP_NAME = 'MedFlow'
export const CURRENCY = 'INR'
export const LOCALE = 'en-IN'

/**
 * Your sales/support WhatsApp number (10 digits), shown when a trial ends or a
 * payment is due. Set VITE_SUPPORT_PHONE in .env.local; empty hides the button.
 */
export const SUPPORT_PHONE: string = (import.meta.env.VITE_SUPPORT_PHONE ?? '').replace(/\D/g, '').slice(-10)

export const supportWhatsAppLink = (text: string) => `https://wa.me/91${SUPPORT_PHONE}?text=${encodeURIComponent(text)}`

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

/** The public address of the app, for search engines and link previews. */
export const SITE_URL: string = (import.meta.env.VITE_SITE_URL ?? '').replace(/\/$/, '') || 'https://clinicdesk-m2pnexus.web.app'

export const COPYRIGHT_YEAR = new Date().getFullYear()
