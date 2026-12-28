import { afterEach, describe, expect, it } from 'vitest'
import { referrerKind, track } from './track'

describe('track', () => {
  afterEach(() => {
    delete (globalThis as { dataLayer?: unknown }).dataLayer
  })
  it('does nothing when no tracker is installed', () => {
    expect(() => track({ event: 'trial_cta_click', position: 'hero' })).not.toThrow()
  })
  it('pushes to dataLayer when a tracker defines it', () => {
    const pushed: unknown[] = []
    ;(globalThis as { dataLayer?: unknown }).dataLayer = { push: (e: unknown) => pushed.push(e) }
    track({ event: 'contact_click', channel: 'phone' })
    expect(pushed).toEqual([{ event: 'contact_click', channel: 'phone' }])
  })
  it('never lets a broken tracker break the page', () => {
    ;(globalThis as { dataLayer?: unknown }).dataLayer = {
      push: () => {
        throw new Error('x')
      },
    }
    expect(() => track({ event: 'trial_cta_click', position: 'footer' })).not.toThrow()
  })
  it('sorts referrers without keeping the address', () => {
    expect(referrerKind('', '')).toBe('direct')
    expect(referrerKind('', '?utm_source=whatsapp')).toBe('whatsapp')
    expect(referrerKind('https://l.wl.co/', '')).toBe('other')
    expect(referrerKind('https://www.google.com/', '')).toBe('search')
  })
})
