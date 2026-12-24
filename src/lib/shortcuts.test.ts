import { describe, expect, it } from 'vitest'
import { goTargets, isTypingTarget, NEW_PATIENT, resolveKey, shortcutsEnabled, setShortcutsEnabled, type KeyContext } from './shortcuts'

const key = (k: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean }> = {}) => ({
  key: k,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  ...mods,
})
const ctx = (c: Partial<KeyContext> = {}): KeyContext => ({
  typing: false,
  goPending: false,
  inItem: false,
  goTargets: { t: '/', l: '/lab' },
  ...c,
})

describe('resolveKey', () => {
  it('maps the global keys', () => {
    expect(resolveKey(key('?'), ctx())).toEqual({ type: 'help' })
    expect(resolveKey(key('/'), ctx())).toEqual({ type: 'search' })
    expect(resolveKey(key('n'), ctx())).toEqual({ type: 'go', to: NEW_PATIENT })
    expect(resolveKey(key('g'), ctx())).toEqual({ type: 'goPending' })
    expect(resolveKey(key('j'), ctx())).toEqual({ type: 'move', by: 1 })
    expect(resolveKey(key('k'), ctx())).toEqual({ type: 'move', by: -1 })
  })
  it('g then a letter goes to that screen; unknown letters do nothing', () => {
    expect(resolveKey(key('l'), ctx({ goPending: true }))).toEqual({ type: 'go', to: '/lab' })
    expect(resolveKey(key('z'), ctx({ goPending: true }))).toBeNull()
  })
  it('stays quiet while typing, and with Ctrl, Alt or ⌘', () => {
    expect(resolveKey(key('n'), ctx({ typing: true }))).toBeNull()
    expect(resolveKey(key('/'), ctx({ typing: true }))).toBeNull()
    expect(resolveKey(key('n', { ctrlKey: true }), ctx())).toBeNull()
    expect(resolveKey(key('j', { altKey: true }), ctx())).toBeNull()
  })
  it('Ctrl/⌘ + Enter saves while filling a form', () => {
    expect(resolveKey(key('Enter', { ctrlKey: true }), ctx({ typing: true }))).toEqual({ type: 'submit' })
    expect(resolveKey(key('Enter', { metaKey: true }), ctx({ typing: true }))).toEqual({ type: 'submit' })
    expect(resolveKey(key('Enter', { ctrlKey: true }), ctx())).toBeNull()
  })
  it('arrows, Enter and letters act on a list item only when one has focus', () => {
    expect(resolveKey(key('ArrowDown'), ctx())).toBeNull()
    expect(resolveKey(key('Enter'), ctx())).toBeNull()
    expect(resolveKey(key('c'), ctx())).toBeNull()
    expect(resolveKey(key('ArrowDown'), ctx({ inItem: true }))).toEqual({ type: 'move', by: 1 })
    expect(resolveKey(key('Enter'), ctx({ inItem: true }))).toEqual({ type: 'open' })
    expect(resolveKey(key('c'), ctx({ inItem: true }))).toEqual({ type: 'item', key: 'c' })
  })
})

describe('isTypingTarget', () => {
  const el = (tag: string, attrs: Record<string, string> = {}) => {
    const e = document.createElement(tag)
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v)
    return e
  }
  it('text boxes, lists and text areas count; checkboxes and buttons do not', () => {
    expect(isTypingTarget(el('input'))).toBe(true)
    expect(isTypingTarget(el('input', { type: 'search' }))).toBe(true)
    expect(isTypingTarget(el('textarea'))).toBe(true)
    expect(isTypingTarget(el('select'))).toBe(true)
    expect(isTypingTarget(el('input', { type: 'checkbox' }))).toBe(false)
    expect(isTypingTarget(el('button'))).toBe(false)
    expect(isTypingTarget(null)).toBe(false)
  })
})

describe('goTargets and the off switch', () => {
  it('lists Lab and Staff only when the clinic has them', () => {
    expect(goTargets({ labOn: false, staffOn: false }).map((t) => t.key)).not.toContain('l')
    expect(goTargets({ labOn: true, staffOn: true }).map((t) => t.key)).toEqual(expect.arrayContaining(['l', 's']))
  })
  it('remembers the off switch on the device', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    expect(shortcutsEnabled(storage)).toBe(true)
    setShortcutsEnabled(false, storage)
    expect(shortcutsEnabled(storage)).toBe(false)
  })
})
