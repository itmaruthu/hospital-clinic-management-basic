import { defineConfig } from 'vitest/config'

// The patient self-token Cloud Functions, run in the Functions + Firestore emulators:
//   npm run test:functions
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/functions/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
})
