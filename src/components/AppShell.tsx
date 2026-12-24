import { NavLink, Outlet } from 'react-router-dom'
import { APP_NAME } from '../config/app'
import { useClinic } from '../features/auth/AuthContext'
import { PlanBanner } from '../features/plan/PlanGate'
import { usePendingWrites } from '../lib/syncStatus'
import { useOnlineStatus } from '../lib/useOnlineStatus'
import { NAV_ITEMS } from './navItems'
import { usePageTitle } from './usePageTitle'

/**
 * Responsive layout:
 * - phones: top bar + bottom tab bar (thumb-friendly)
 * - tablets/desktops (md+): left sidebar, wider content area
 */
export function AppShell() {
  const online = useOnlineStatus()
  const unsynced = usePendingWrites()
  const syncing = online && unsynced
  const { clinic } = useClinic()
  usePageTitle()

  return (
    <div className="flex h-full print:block print:h-auto">
      <aside className="hidden w-60 shrink-0 flex-col border-r border-stone-200 bg-white md:flex print:hidden">
        <div className="flex h-16 items-center gap-2 px-5">
          <img src="/favicon.svg" alt="" className="h-8 w-8" />
          <span className="text-lg font-semibold text-brand-800">{APP_NAME}</span>
        </div>
        <nav aria-label="Main" className="flex flex-col gap-1 px-3">
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                  isActive ? 'bg-brand-50 text-brand-700' : 'text-stone-600 hover:bg-stone-100'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              {label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex print:hidden h-14 items-center justify-between gap-3 border-b border-stone-200 bg-white px-4 md:h-16 md:px-6">
          <span className="truncate text-base font-semibold text-brand-800 md:text-lg md:text-stone-800">{clinic.name}</span>
          <span
            role="status"
            data-sync={!online ? 'offline' : syncing ? 'syncing' : 'online'}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${
              !online ? 'bg-amber-100 text-amber-900' : syncing ? 'bg-sky-50 text-sky-900' : 'text-stone-600'
            }`}
          >
            {/* Quiet while all is well; coloured only when the clinic needs to notice. */}
            <span
              className={`h-2 w-2 rounded-full ${!online ? 'bg-amber-600' : syncing ? 'animate-pulse bg-sky-600' : 'bg-emerald-600'}`}
              aria-hidden
            />
            {!online ? 'Offline – saving on this device' : syncing ? 'Syncing…' : 'Online'}
          </span>
        </header>
        <PlanBanner />

        <main className="flex-1 overflow-y-auto px-4 pt-4 pb-24 md:px-8 md:pt-6 md:pb-8 print:overflow-visible print:p-0">
          <Outlet />
        </main>

        <nav
          aria-label="Main"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-6 border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
        >
          {NAV_ITEMS.map(({ to, label, Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium ${
                  isActive ? 'text-brand-700' : 'text-stone-600'
                }`
              }
            >
              <Icon className="h-6 w-6" />
              {label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
