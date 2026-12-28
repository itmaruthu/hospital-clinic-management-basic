import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button } from '../ui/Button'

const CHECK_EVERY = 60 * 60 * 1000

/**
 * Caches the app for offline use and, when a new version is published, asks
 * before switching — the app is often left open all day mid-entry.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      // Clinics keep the app open for hours; look for updates every hour.
      if (registration) setInterval(() => void registration.update().catch(() => undefined), CHECK_EVERY)
    },
  })

  if (!needRefresh) return null
  return (
    <div
      role="status"
      className="fixed inset-x-3 bottom-20 z-30 mx-auto flex max-w-md items-center gap-3 rounded-lg bg-stone-900 p-3 text-sm text-white shadow-[0_4px_16px_rgb(0_0_0/0.06)] md:bottom-6 print:hidden"
    >
      <span className="flex-1">A new version of the app is ready.</span>
      <Button variant="secondary" onClick={() => setNeedRefresh(false)}>
        Later
      </Button>
      <Button onClick={() => void updateServiceWorker(true)}>Update</Button>
    </div>
  )
}
