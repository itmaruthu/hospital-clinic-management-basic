import type { ReactNode } from 'react'

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3 md:mb-6">
      <div>
        <h1 className="text-xl font-semibold md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/** Placeholder card for screens built in later steps. */
export function ComingSoon({ step, children }: { step: number; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-slate-300 bg-white p-5 text-sm text-slate-600">
      <p className="mb-1 text-xs font-semibold tracking-wide text-brand-700 uppercase">Built in step {step}</p>
      {children}
    </div>
  )
}
