import { stockLevel, type Medicine } from '../../domain/stock'

/** "140 left", amber when running low, red when out (or below 0, which needs a count). */
export function StockCount({ medicine, className = '' }: { medicine: Pick<Medicine, 'stock' | 'lowAt'>; className?: string }) {
  const level = stockLevel(medicine)
  const tone =
    level === 'out'
      ? 'bg-red-50 text-red-800 ring-red-200'
      : level === 'low'
        ? 'bg-amber-50 text-amber-900 ring-amber-200'
        : 'bg-stone-50 text-stone-700 ring-stone-200'
  const text =
    medicine.stock < 0
      ? `${medicine.stock} · count needed`
      : medicine.stock === 0
        ? 'Out of stock'
        : `${medicine.stock} left${level === 'low' ? ' · low' : ''}`
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-sm font-medium tabular-nums ring-1 ${tone} ${className}`}
    >
      {text}
    </span>
  )
}
