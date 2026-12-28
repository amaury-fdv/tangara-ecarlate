import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

/** npm install ne télécharge plus Electron. On le fait une fois ici : sinon chaque test lancé en même temps le téléchargerait. */
export default function preparer() {
  if (process.env.TANGARA_LOGICIEL) return
  const dossier = dirname(createRequire(import.meta.url).resolve('electron/package.json'))
  const { status } = spawnSync(process.execPath, [join(dossier, 'install.js')], { stdio: 'inherit' })
  if (status !== 0) throw new Error('Electron n\'a pas pu être téléchargé.')
}
