import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { goTargets, isTypingTarget, resolveKey, shortcutsEnabled, type GoTarget } from '../lib/shortcuts'

const ITEM = '[data-kbd-item]'

/** Items marked for the keyboard in the page, in order. */
function items(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(`main ${ITEM}`)].filter((el) => el.offsetParent !== null)
}

function focusItem(el: HTMLElement) {
  if (!el.hasAttribute('tabindex')) el.tabIndex = -1
  el.focus()
  el.scrollIntoView({ block: 'nearest' })
}

/**
 * Global keyboard shortcuts (desktop): see lib/shortcuts.ts for the keys.
 * Lists mark each row with data-kbd-item, and a row's buttons with
 * data-kbd-action="<letter>" (and aria-keyshortcuts) so letters act on the row in focus.
 */
export function KeyboardShortcuts({ labOn, staffOn }: { labOn: boolean; staffOn: boolean }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [help, setHelp] = useState(false)
  const goPending = useRef<number | null>(null)
  const targets = goTargets({ labOn, staffOn })
  const targetMap = Object.fromEntries(targets.map((t) => [t.key, t.to]))
  const first = useRef(true)

  // After moving to another screen, focus its heading so screen readers announce it
  // (unless the screen put focus in a box itself).
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const t = window.setTimeout(() => {
      const active = document.activeElement
      if (active && active !== document.body && !active.closest('nav') && document.querySelector('main')?.contains(active)) return
      const h1 = document.querySelector<HTMLElement>('main h1')
      if (!h1) return
      h1.tabIndex = -1
      h1.focus({ preventScroll: true })
    }, 50)
    return () => window.clearTimeout(t)
  }, [pathname])

  // After a save that failed checks, focus the first box with a problem.
  useEffect(() => {
    function onSubmit(e: Event) {
      const form = e.target as HTMLFormElement
      window.setTimeout(() => {
        if (!form.isConnected) return
        form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      }, 60)
    }
    document.addEventListener('submit', onSubmit, true)
    return () => document.removeEventListener('submit', onSubmit, true)
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || !shortcutsEnabled()) return
      if (document.querySelector('dialog[open]')) return
      const active = document.activeElement
      const item = active?.closest<HTMLElement>(ITEM) ?? null
      const action = resolveKey(e, {
        typing: isTypingTarget(active),
        goPending: goPending.current !== null,
        inItem: !!item && (active === item || !active?.matches('a, button')),
        goTargets: targetMap,
      })
      if (goPending.current !== null && action?.type !== 'goPending') {
        window.clearTimeout(goPending.current)
        goPending.current = null
      }
      if (!action) return
      switch (action.type) {
        case 'help':
          setHelp(true)
          break
        case 'search': {
          const box = document.querySelector<HTMLInputElement>('main input[type="search"], main [data-kbd-search]')
          if (!box) return
          box.focus()
          box.select?.()
          break
        }
        case 'goPending':
          goPending.current = window.setTimeout(() => (goPending.current = null), 1500)
          break
        case 'go':
          navigate(action.to)
          break
        case 'move': {
          const list = items()
          if (list.length === 0) return
          const at = item ? list.indexOf(item) : -1
          const next = at === -1 ? (action.by === 1 ? 0 : list.length - 1) : Math.min(list.length - 1, Math.max(0, at + action.by))
          focusItem(list[next])
          break
        }
        case 'open': {
          const link = item?.querySelector<HTMLElement>('[data-kbd-open]') ?? item?.querySelector<HTMLElement>('a[href]')
          if (!link) return
          link.click()
          break
        }
        case 'item': {
          const button = item?.querySelector<HTMLElement>(`[data-kbd-action="${action.key}"]`)
          if (!button || (button as HTMLButtonElement).disabled) return
          button.click()
          break
        }
        case 'submit': {
          const form = (active as HTMLElement | null)?.closest('form')
          if (!form) return
          form.requestSubmit()
          break
        }
      }
      e.preventDefault()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  return help ? <ShortcutHelp targets={targets} onClose={() => setHelp(false)} /> : null
}

function Keys({ children }: { children: string }) {
  return (
    <span className="whitespace-nowrap">
      {children.split(' ').map((k, i) => (
        <span key={i}>
          {i > 0 && ' then '}
          <kbd className="rounded border border-stone-300 bg-stone-50 px-1.5 py-0.5 font-mono text-xs">{k}</kbd>
        </span>
      ))}
    </span>
  )
}

function ShortcutHelp({ targets, onClose }: { targets: GoTarget[]; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    const before = document.activeElement as HTMLElement | null
    dialog?.showModal()
    return () => before?.focus?.()
  }, [])
  const rows: [string, string][] = [
    ['?', 'Show these shortcuts'],
    ['/', 'Go to the search box on this screen'],
    ['n', 'New patient, with a token'],
    ...targets.map((t): [string, string] => [`g ${t.key}`, `Go to ${t.label}`]),
    ['j', 'Next patient or row in a list (↓ also works)'],
    ['k', 'Previous patient or row (↑ also works)'],
    ['Enter', 'Open the row'],
    ['c', 'Today and Doctor: call in'],
    ['d', 'Today and Doctor: done'],
    ['b', 'Today: bill'],
    ['w', 'Doctor: write prescription'],
    ['l', 'Doctor: order lab tests'],
    ['m', 'Pharmacy queue: give medicines'],
    ['Ctrl+Enter', 'Save the form (⌘+Enter on Mac)'],
    ['Esc', 'Close this box'],
  ]
  return (
    <dialog
      ref={ref}
      aria-labelledby="kbd-help-title"
      onClose={onClose}
      className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-lg border border-stone-200 p-0 shadow-[0_8px_24px_rgb(0_0_0/0.06)] backdrop:bg-stone-900/40"
    >
      <div className="max-h-[80vh] overflow-y-auto p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="kbd-help-title" className="text-lg font-semibold">
            Keyboard shortcuts
          </h2>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="min-h-11 rounded-lg px-3 text-sm font-semibold text-brand-700 hover:bg-stone-100"
          >
            Close
          </button>
        </div>
        <p className="mb-3 text-sm text-stone-600">They work when you are not typing in a box. Turn them off in More.</p>
        <table className="w-full text-sm">
          <tbody>
            {rows.map(([k, what]) => (
              <tr key={k + what} className="border-t border-stone-100">
                <td className="py-1.5 pr-3 align-top">
                  <Keys>{k}</Keys>
                </td>
                <td className="py-1.5">{what}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </dialog>
  )
}
