/**
 * À lancer seulement après avoir changé src/export/java. Il faut un JDK (la commande javac).
 * Refait src/export/lecteur.jar : nos classes, et Rhino pris dans l'ancien lecteur.jar ou dans le fichier donné.
 */
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { empreinteJava } from './src/export/empreinte.ts'

const ici = (chemin) => fileURLToPath(new URL(chemin, import.meta.url))
const lecteur = ici('src/export/lecteur.jar')
const rhino = process.argv[2] ?? lecteur
const travail = mkdtempSync(join(tmpdir(), 'tangara-java-'))
try {
  const sources = readdirSync(ici('src/export/java/tangara')).map((nom) => join(ici('src/export/java/tangara'), nom))
  const compiler = (version, fichiers) => execFileSync('javac', ['--release', version, '-Xlint:-options', '-encoding', 'UTF-8', '-cp', rhino, '-d', travail, ...fichiers], { stdio: 'inherit' })
  compiler('8', sources.filter((s) => s.endsWith('Lancer.java')))
  compiler('11', sources.filter((s) => !s.endsWith('Lancer.java')))
  execFileSync('jar', ['xf', rhino, 'org', 'META-INF/services'], { cwd: travail })
  copyFileSync(ici('src/export/LICENCES.txt'), join(travail, 'LICENCES.txt'))
  const nouveau = join(tmpdir(), `lecteur-${process.pid}.jar`)
  execFileSync('jar', ['--create', '--file', nouveau, '--main-class', 'tangara.Lancer', '-C', travail, '.'])
  writeFileSync(lecteur, readFileSync(nouveau))
  rmSync(nouveau)
  writeFileSync(ici('src/export/lecteur.txt'), `${empreinteJava(ici('src/export/java/tangara'))}\n`)
} finally {
  rmSync(travail, { recursive: true, force: true })
}
