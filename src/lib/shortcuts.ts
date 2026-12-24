/**
 * Keyboard shortcuts for desktop users. The decisions are pure functions, so
 * they are tested without a browser; components/KeyboardShortcuts.tsx wires them up.
 *
 * Rules (WCAG 2.1.4): single keys never fire while typing in a box, never with
 * Ctrl/Alt/⌘, and can be turned off in More.
 */

export type ShortcutAction =
  | { type: 'help' }
  | { type: 'search' }
  | { type: 'go'; to: string }
  | { type: 'goPending' }
  | { type: 'move'; by: 1 | -1 }
  | { type: 'open' }
  | { type: 'item'; key: string }
  | { type: 'submit' }
  | null

export interface KeyInput {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
}

export interface KeyContext {
  /** Focus is in a text box, list or editable area. */
  typing: boolean
  /** "g" was just pressed. */
  goPending: boolean
  /** Focus is on (or in) a list item marked for the keyboard. */
  inItem: boolean
  /** Letter → path, for the screens this login can open. */
  goTargets: Record<string, string>
}

export const NEW_PATIENT = '/patients/new?token=1'

export function resolveKey(e: KeyInput, ctx: KeyContext): ShortcutAction {
  // Ctrl+Enter or ⌘+Enter saves the form being filled in.
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.altKey) return ctx.typing || ctx.inItem ? { type: 'submit' } : null
  if (e.ctrlKey || e.metaKey || e.altKey || ctx.typing) return null
  if (ctx.goPending) {
    const to = ctx.goTargets[e.key.toLowerCase()]
    return to ? { type: 'go', to } : null
  }
  switch (e.key) {
    case '?':
      return { type: 'help' }
    case '/':
      return { type: 'search' }
    case 'g':
      return { type: 'goPending' }
    case 'n':
      return { type: 'go', to: NEW_PATIENT }
    case 'j':
      return { type: 'move', by: 1 }
    case 'k':
      return { type: 'move', by: -1 }
    case 'ArrowDown':
      return ctx.inItem ? { type: 'move', by: 1 } : null
    case 'ArrowUp':
      return ctx.inItem ? { type: 'move', by: -1 } : null
    case 'Enter':
      return ctx.inItem ? { type: 'open' } : null
  }
  if (ctx.inItem && /^[a-z]$/.test(e.key)) return { type: 'item', key: e.key }
  return null
}

/** Is this element one where keys are typed (so single-key shortcuts must stay quiet)? */
export function isTypingTarget(el: Element | null): boolean {
  if (!el) return false
  const tag = el.tagName
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true
  if ((el as HTMLElement).isContentEditable) return true
  if (tag === 'INPUT') {
    const type = (el as HTMLInputElement).type
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(type)
  }
  return false
}

export interface GoTarget {
  key: string
  to: string
  label: string
}

/** The "g then letter" screens, for what this clinic and login can use. */
export function goTargets({ labOn, staffOn }: { labOn: boolean; staffOn: boolean }): GoTarget[] {
  const all: (GoTarget | false)[] = [
    { key: 't', to: '/', label: 'Today' },
    { key: 'd', to: '/doctor', label: 'Doctor' },
    { key: 'p', to: '/patients', label: 'Patients' },
    { key: 'h', to: '/pharmacy', label: 'Pharmacy' },
    labOn && { key: 'l', to: '/lab', label: 'Lab' },
    { key: 'r', to: '/reports', label: 'Reports' },
    { key: 'e', to: '/expenses', label: 'Expenses' },
    { key: 'u', to: '/dues', label: 'Dues' },
    staffOn && { key: 's', to: '/staff', label: 'Staff & attendance' },
    { key: 'm', to: '/more', label: 'More' },
  ]
  return all.filter((t): t is GoTarget => !!t)
}

const OFF_KEY = 'clinicdesk.shortcuts'

export function shortcutsEnabled(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): boolean {
  try {
    return storage?.getItem(OFF_KEY) !== 'off'
  } catch {
    return true
  }
}

export function setShortcutsEnabled(on: boolean, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(OFF_KEY, on ? 'on' : 'off')
  } catch {
    // private mode: stays on for this visit
  }
}
