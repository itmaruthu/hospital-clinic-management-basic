import type { ReactNode } from 'react'

const COLS: Record<number, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-2 md:grid-cols-4',
}

const TONE = { good: 'text-emerald-800', bad: 'text-red-700', warn: 'text-amber-800' } as const

/**
 * A row of key numbers in one bordered panel with hairline dividers.
 * One panel instead of separate cards keeps the numbers compact on phones,
 * so the list below (queue, sales, entries) starts higher on the screen.
 */
export function Stats({ count, children, className = '' }: { count: 2 | 3 | 4; children: ReactNode; className?: string }) {
  return (
    <dl className={`grid gap-px overflow-hidden rounded-lg border border-stone-200 bg-stone-200 ${COLS[count]} ${className}`}>{children}</dl>
  )
}

interface StatProps {
  label: string
  value: ReactNode
  tone?: keyof typeof TONE
  /** Stable name for tests when the label changes with the date. Defaults to the label. */
  name?: string
  children?: ReactNode
}

export function Stat({ label, value, tone, name = label, children }: StatProps) {
  return (
    <div className="min-w-0 bg-white px-3 py-2.5" data-stat={name}>
      <dt className="truncate text-xs text-stone-600">{label}</dt>
      <dd className={`text-xl font-semibold tabular-nums md:text-2xl ${tone ? TONE[tone] : ''}`}>{value}</dd>
      {children && <dd className="truncate text-xs text-stone-600">{children}</dd>}
    </div>
  )
}
