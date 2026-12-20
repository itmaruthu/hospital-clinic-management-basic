import { defineConfig } from 'vitest/config'

// Firestore security-rules + data-layer tests. They need the Firestore emulator:
//   npm run test:rules
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
  },
})
