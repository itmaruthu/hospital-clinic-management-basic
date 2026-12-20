import { Link } from 'react-router-dom'

export function NotFoundPage() {
  return (
    <div className="py-16 text-center">
      <p className="text-lg font-semibold">Page not found</p>
      <Link to="/" className="mt-3 inline-block text-brand-700 underline">Go to Today</Link>
    </div>
  )
}
