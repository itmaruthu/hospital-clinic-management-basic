import { useEffect, useState } from 'react'

/** Current time, refreshed every `ms` (default 1 minute) so sessions roll over on their own. */
export function useNow(ms = 60_000): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}
