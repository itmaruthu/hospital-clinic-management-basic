/* oxlint-disable react/only-export-components -- a build-time entry of render functions, not a component module */
/**
 * Build-time entry: renders the public page to static HTML (see scripts/prerender.mjs).
 * Only the public page is rendered; it reads no browser state during render.
 */
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { APP_NAME, COMPANY, SITE_URL } from './config/app'
import { TIER_INFO, TIERS } from './domain/tiers'
import { LandingPage } from './features/landing/LandingPage'

export { SITE_URL }

export function renderLanding(): string {
  return renderToString(
    <MemoryRouter>
      <LandingPage />
    </MemoryRouter>,
  )
}

/** Structured data for search engines: the product, its three plans and who publishes it. */
export function structuredData(): string {
  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: APP_NAME,
    url: SITE_URL,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web browser (Android, iPhone, Windows, Mac)',
    description:
      'OP register, tokens, prescriptions, pharmacy, lab, fees and day close for small clinics in India. Works without internet.',
    offers: TIERS.map((t) => ({
      '@type': 'Offer',
      name: TIER_INFO[t].name,
      price: TIER_INFO[t].monthly,
      priceCurrency: 'INR',
      description: TIER_INFO[t].tagline,
    })),
    publisher: {
      '@type': 'Organization',
      name: COMPANY.name,
      email: COMPANY.email,
      telephone: `+91${COMPANY.phones[0]}`,
      address: { '@type': 'PostalAddress', addressLocality: 'Madurai', addressRegion: 'Tamil Nadu', addressCountry: 'IN' },
    },
  }
  // Escape "<" so the JSON can never close the script tag it sits in.
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
