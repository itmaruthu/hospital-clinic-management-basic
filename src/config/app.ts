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

/** e.g. "0.9.0 (a1b2c3d)"; set at build time. */
export const APP_VERSION: string = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : 'dev'
