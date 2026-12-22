import type { ReactNode } from 'react'
import { APP_NAME } from '../config/app'

/** Centered single-column layout for sign-in, onboarding and status screens. */
export function FullScreen({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-full bg-stone-100 px-4 py-8 md:py-14">
      <div className={`mx-auto ${wide ? 'max-w-xl' : 'max-w-sm'}`}>
        <header className="mb-6">
          {/* Back to the public page; a plain link so this layout also works outside the router. */}
          <a href="/" className="inline-flex items-center gap-2">
            <img src="/favicon.svg" alt="" width={36} height={36} className="h-9 w-9" />
            <span className="text-xl font-semibold text-brand-800">{APP_NAME}</span>
          </a>
        </header>
        <main>{children}</main>
      </div>
    </div>
  )
}

export function LoadingScreen({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex h-full items-center justify-center" role="status">
      <span className="h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" aria-hidden />
      <span className="sr-only">{label}</span>
    </div>
  )
}
