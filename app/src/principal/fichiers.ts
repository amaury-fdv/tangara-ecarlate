import { constants, promises as fs } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import { REGLAGES_DEPART, type Fiche, type Session } from './pont'

const EXTENSION = '.tgr'
const TAILLE_MAX = 5_000_000
const ENTETE = '//<tangara version="1.0" encoding="UTF-8">//\n'
const MODELE_ENTETE = /^\/\/<tangara\b[^>\n]*>\/\/[^\n]*\r?\n?/
const NOMS_INTERDITS = /^(con|prn|aux|nul|com\d|lpt\d)$/i

/** Les anciens Tangara écrivaient dans l'encodage de l'ordinateur, indiqué sur la première ligne. */
export function decoder(octets: Uint8Array): string {
  const debut = new TextDecoder('windows-1252').decode(octets.subarray(0, 300))
  const annonce = debut.match(/^(?:ï»¿)?\/\/<tangara\b[^>\n]*encoding="([^"]+)"/)?.[1]?.toLowerCase()
  const texte = decoderAvec(octets, annonce === 'macroman' || annonce === 'x-macroman' ? 'macintosh' : annonce)
  return texte.replace(MODELE_ENTETE, '').replace(/\r\n?/g, '\n')
}

function decoderAvec(octets: Uint8Array, encodage: string | undefined): string {
  for (const essai of [encodage, 'utf-8']) {
    if (!essai) continue
    try {
      return new TextDecoder(essai, { fatal: true }).decode(octets)
    } catch {
      // Encodage inconnu ou annonce fausse : on essaie le suivant.
    }
  }
  return new TextDecoder('windows-1252').decode(octets)
}

export function encoder(contenu: string): Buffer {
  return Buffer.from(ENTETE + contenu, 'utf8')
}

const files = new Map<string, Promise<unknown>>()

/** Deux écritures du même fichier ne se mélangent jamais : la deuxième attend la première. */
function enFile<T>(cle: string, action: () => Promise<T>): Promise<T> {
  const suite = (files.get(cle) ?? Promise.resolve()).then(action, action)
  files.set(cle, suite)
  const oublier = () => void (files.get(cle) === suite && files.delete(cle))
  suite.then(oublier, oublier)
  return suite
}

/**
 * Écrit à côté puis remplace d'un seul coup : après une coupure de courant,
 * le fichier contient soit l'ancien texte, soit le nouveau, jamais un mélange.
 */
export function ecrireSurement(chemin: string, octets: Buffer): Promise<void> {
  return enFile(chemin, async () => {
    const cible = await fs.realpath(chemin).catch(() => chemin)
    const provisoire = join(dirname(cible), `.${basename(cible)}.${process.pid}.tmp`)
    try {
      await ecrireEtVider(provisoire, octets, 'w')
      await remplacer(provisoire, cible)
    } catch (erreur) {
      await fs.rm(provisoire, { force: true }).catch(() => undefined)
      throw erreur
    }
  })
}

async function ecrireEtVider(chemin: string, octets: Buffer, mode: 'w' | 'wx') {
  const fichier = await fs.open(chemin, mode)
  try {
    await fichier.writeFile(octets)
    await fichier.sync()
  } finally {
    await fichier.close()
  }
}

/** Sous Windows, un antivirus peut tenir le fichier quelques instants : on insiste un peu. */
async function remplacer(source: string, cible: string) {
  for (let essai = 0; ; essai++) {
    try {
      return await fs.rename(source, cible)
    } catch (erreur) {
      if (essai >= 6 || !['EPERM', 'EACCES', 'EBUSY'].includes((erreur as NodeJS.ErrnoException).code ?? '')) throw erreur
      await new Promise((suite) => setTimeout(suite, 30 * 2 ** essai))
    }
  }
}

export function estProgramme(chemin: unknown): chemin is string {
  return typeof chemin === 'string' && isAbsolute(chemin) && extname(chemin).toLowerCase() === EXTENSION
}

function verifier(chemin: string) {
  if (!estProgramme(chemin)) throw new Error('Ce fichier n\'est pas un programme Tangara.')
}

export const fiche = (chemin: string): Fiche => ({ chemin, nom: basename(chemin) })

const existe = (chemin: string) => fs.access(chemin, constants.F_OK).then(() => true, () => false)

export async function lireProgramme(chemin: string): Promise<string> {
  verifier(chemin)
  if ((await fs.stat(chemin)).size > TAILLE_MAX) throw new Error('Ce fichier est trop gros pour être un programme Tangara.')
  return decoder(await fs.readFile(chemin))
}

export async function listerProgrammes(dossier: string): Promise<Fiche[]> {
  const noms = await fs.readdir(dossier).catch(() => [] as string[])
  return noms
    .filter((nom) => !nom.startsWith('.') && extname(nom).toLowerCase() === EXTENSION)
    .sort((a, b) => a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' }))
    .slice(0, 500)
    .map((nom) => fiche(join(dossier, nom)))
}

/** « jeu.tgr », puis « jeu-2.tgr », « jeu-3.tgr »… */
export async function nomLibre(dossier: string, nom: string, pris: string[] = []): Promise<string> {
  const base = basename(nom, extname(nom))
  const occupes = new Set(pris.map((p) => p.toLowerCase()))
  for (let n = 1; ; n++) {
    const chemin = join(dossier, `${base}${n === 1 ? '' : `-${n}`}${EXTENSION}`)
    if (!occupes.has(chemin.toLowerCase()) && !(await existe(chemin))) return chemin
  }
}

export async function enregistrerProgramme(chemin: string, contenu: string, creer: boolean): Promise<Fiche> {
  verifier(chemin)
  if (!creer) {
    await ecrireSurement(chemin, encoder(contenu))
    return fiche(chemin)
  }
  await fs.mkdir(dirname(chemin), { recursive: true })
  for (;;) {
    const libre = await nomLibre(dirname(chemin), basename(chemin))
    try {
      await ecrireEtVider(libre, encoder(contenu), 'wx')
      return fiche(libre)
    } catch (erreur) {
      if ((erreur as NodeJS.ErrnoException).code !== 'EEXIST') throw erreur
    }
  }
}

export async function renommerProgramme(chemin: string, nom: string, surDisque: boolean): Promise<Fiche> {
  verifier(chemin)
  const base = nom.trim().replace(/\.tgr$/i, '').trim()
  if (!base) throw new Error('Écris un nom pour ton programme.')
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(base) || /^\.|\.$/.test(base) || NOMS_INTERDITS.test(base)) throw new Error('Ce nom contient un signe interdit. Utilise des lettres, des chiffres et des tirets.')
  if (base.length > 100) throw new Error('Ce nom est trop long.')
  const cible = join(dirname(chemin), base + EXTENSION)
  if (cible === chemin) return fiche(chemin)
  if (cible.toLowerCase() !== chemin.toLowerCase() && (await existe(cible))) throw new Error(`${base}${EXTENSION} existe déjà.`)
  if (surDisque) await enFile(chemin, () => fs.rename(chemin, cible))
  return fiche(cible)
}

export function sessionVide(): Session {
  return { reglages: { ...REGLAGES_DEPART }, ouverts: [], actif: null, recents: [], etapesFaites: [] }
}

/** Une session abîmée ou venant d'une autre version ne doit jamais empêcher Tangara de démarrer. */
export function verifierSession(brut: unknown): Session {
  const vide = sessionVide()
  if (typeof brut !== 'object' || brut === null) return vide
  const s = brut as Partial<Record<keyof Session, unknown>>
  const r = (typeof s.reglages === 'object' && s.reglages !== null ? s.reglages : {}) as Record<string, unknown>
  const vraiOuFaux = (valeur: unknown, defaut: boolean) => (typeof valeur === 'boolean' ? valeur : defaut)
  const liste = (valeur: unknown): unknown[] => (Array.isArray(valeur) ? valeur : [])
  return {
    reglages: {
      theme: r.theme === 'clair' ? 'clair' : 'sombre',
      taille: typeof r.taille === 'number' && r.taille >= 10 && r.taille <= 40 ? r.taille : vide.reglages.taille,
      numeros: vraiOuFaux(r.numeros, true), aide: vraiOuFaux(r.aide, true), rouvrir: vraiOuFaux(r.rouvrir, true),
    },
    ouverts: liste(s.ouverts).flatMap((o) => {
      const { chemin, brouillon, surDisque } = (o ?? {}) as Record<string, unknown>
      return estProgramme(chemin) ? [{ chemin, brouillon: typeof brouillon === 'string' ? brouillon : null, surDisque: vraiOuFaux(surDisque, true) }] : []
    }),
    actif: typeof s.actif === 'string' ? s.actif : null,
    recents: liste(s.recents).filter(estProgramme).slice(0, 10),
    etapesFaites: liste(s.etapesFaites).filter((n): n is number => typeof n === 'number'),
  }
}

export async function lireSession(chemin: string): Promise<Session> {
  try {
    return verifierSession(JSON.parse(await fs.readFile(chemin, 'utf8')))
  } catch {
    return sessionVide()
  }
}

export function messagePourEleve(erreur: unknown): string {
  switch ((erreur as NodeJS.ErrnoException).code) {
    case 'ENOENT': return 'Le fichier ou le dossier n\'existe plus.'
    case 'EACCES': case 'EPERM': case 'EROFS': return 'Tangara n\'a pas le droit d\'écrire à cet endroit.'
    case 'ENOSPC': case 'EDQUOT': return 'Il n\'y a plus de place sur le disque.'
    case undefined: return erreur instanceof Error ? erreur.message : 'Un problème est survenu.'
    default: return 'Le disque ne répond pas.'
  }
}
