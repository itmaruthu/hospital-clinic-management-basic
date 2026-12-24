// Sign-out removes the device's offline copy, and asks first if entries haven't synced.
const fb = vi.hoisted(() => ({
  pending: Promise.resolve() as Promise<void>,
  calls: [] as string[],
}))

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }))
vi.mock('firebase/auth', () => ({
  getAuth: () => ({ settings: {} }),
  connectAuthEmulator: vi.fn(),
  signOut: async () => void fb.calls.push('signOut'),
}))
vi.mock('firebase/functions', () => ({ getFunctions: () => ({}), connectFunctionsEmulator: vi.fn() }))
vi.mock('firebase/firestore', () => ({
  initializeFirestore: () => ({}),
  persistentLocalCache: () => ({}),
  persistentMultipleTabManager: () => ({}),
  connectFirestoreEmulator: vi.fn(),
  waitForPendingWrites: () => fb.pending,
  terminate: async () => void fb.calls.push('terminate'),
  clearIndexedDbPersistence: async () => void fb.calls.push('clear'),
}))

describe('signOutAndClearDevice', () => {
  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('VITE_USE_EMULATORS', 'true')
    fb.calls = []
    vi.stubGlobal('location', { assign: (url: string) => fb.calls.push(`go ${url}`) })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('signs out, deletes the offline copy and starts afresh', async () => {
    fb.pending = Promise.resolve()
    const { signOutAndClearDevice } = await import('./firebase')
    expect(await signOutAndClearDevice(() => false)).toBe(true)
    expect(fb.calls).toEqual(['signOut', 'terminate', 'clear', 'go /'])
  })

  it('keeps everything if unsynced entries exist and the user cancels', async () => {
    vi.useFakeTimers()
    fb.pending = new Promise(() => {}) // never syncs
    const { signOutAndClearDevice } = await import('./firebase')
    const confirm = vi.fn(() => false)
    const result = signOutAndClearDevice(confirm)
    await vi.advanceTimersByTimeAsync(3000)
    expect(await result).toBe(false)
    expect(confirm).toHaveBeenCalled()
    expect(fb.calls).toEqual([])
  })
})
