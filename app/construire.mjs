/** Fabrique Tangara dans dist/ : `interface` pour la page, `principal` pour la partie qui parle à l'ordinateur. */
import react from '@vitejs/plugin-react'
import { copyFileSync, rmSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { jarSansProgramme } from './construire-export.mjs'

const ici = (chemin) => fileURLToPath(new URL(chemin, import.meta.url))
rmSync(ici('dist'), { recursive: true, force: true })

await Promise.all([
  build({
    configFile: false, logLevel: 'warn', root: ici('src/interface'), base: './', plugins: [react()], worker: { format: 'es' },
    build: { outDir: ici('dist/interface'), emptyOutDir: false, target: 'esnext', chunkSizeWarningLimit: 8000 },
  }),
  ...['principal', 'passerelle'].map((nom) =>
    build({
      configFile: false, logLevel: 'warn', publicDir: false,
      build: { ssr: ici(`src/principal/${nom}.ts`), outDir: ici('dist/principal'), emptyOutDir: false, target: 'node24', rollupOptions: { external: ['electron'], output: { format: 'cjs', entryFileNames: `${nom}.cjs` } } },
    }),
  ),
])

writeFileSync(ici('dist/principal/lecteur.jar'), await jarSansProgramme())

// Icône de la fenêtre sous Linux.
copyFileSync(ici('src/ressources/icone.png'), ici('dist/interface/tangara.png'))
