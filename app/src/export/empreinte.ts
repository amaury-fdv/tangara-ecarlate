import { createHash } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Dit si lecteur.jar correspond aux sources Java, sans avoir besoin de Java. */
export function empreinteJava(dossier: string): string {
  const total = createHash('sha256')
  for (const nom of readdirSync(dossier).sort()) total.update(nom).update(readFileSync(join(dossier, nom), 'utf8').replaceAll('\r\n', '\n'))
  return total.digest('hex')
}
