/** Today's date in India as YYYY-MM-DD. Money entries must be dated near the server's own day. */
export function istDate(daysFromToday = 0): string {
  return new Date(Date.now() + 330 * 60_000 + daysFromToday * 86_400_000).toISOString().slice(0, 10)
}
export const TODAY = istDate()
