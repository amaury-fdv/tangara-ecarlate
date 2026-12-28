import { defineConfig } from 'vitest/config'

export default defineConfig({ test: { include: ['tests/unites/**/*.test.ts'], testTimeout: 10_000 } })
