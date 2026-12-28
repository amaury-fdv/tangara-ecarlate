import { defineConfig } from '@playwright/test'

export default defineConfig({ testDir: 'tests/application', globalSetup: './tests/application/preparer.ts', outputDir: 'resultats', timeout: 30_000, workers: 3, fullyParallel: true, reporter: 'list' })
