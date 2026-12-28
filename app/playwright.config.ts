import { defineConfig } from '@playwright/test'

export default defineConfig({ testDir: 'tests/application', outputDir: 'resultats', timeout: 30_000, workers: 3, fullyParallel: true, reporter: 'list' })
