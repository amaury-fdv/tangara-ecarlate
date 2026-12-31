import { constants, promises as fs, realpath } from 'node:fs'
import { basename, dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CONSEIL_SON_TROP_GROS, SON_MAX_MO } from '../moteur/protocole'
import { ecrireWav, lireWav, type Wav } from './wav'
import { estImage, estSon, estVideo, IMAGES, DISPOSITION_DEPART, type Dossier, type Fiche, type Session } from './pont'
import { rajeunir, REGLAGES_DEPART, verifierReglages } from './reglages'

const EXTENSION = '.tgr'
const TAILLE_MAX = 5_000_000
export const TAILLE_MAX_IMAGE = 30_000_000
export const TAILLE_MAX_SON = SON_MAX_MO * 1_000_000
/** Images d'un côté, sons de l'autre. */
export const POIDS_MAX_JAR = 40_000_000
const FICHIERS_MAX = 3000
const DOSSIERS_MAX = 400
const ENTETE = '//<tangara version="1.0" encoding="UTF-8">//\n'
/** L'ancien Tangara écrivait la première commande juste après, sur la même ligne : elle fait partie du programme. */
const MODELE_ENTETE = /^\/\/<tangara\b[^>\n]*>\/\/(?:\r\n?|\n)?/
const OCCUPE = 'Ce fichier est ouvert dans un autre logiciel. Ferme-le dans ce logiciel, puis réessaie.'
const NOMS_INTERDITS = /^(con|prn|aux|nul|com\d|lpt\d)$/i

/** Les anciens Tangara écrivaient dans l'encodage de l'ordinateur, indiqué sur la première ligne. */
export function decoder(octets: Uint8Array): string {
  // Le Bloc-notes de Windows appelle cet encodage « Unicode ». Ses deux premiers octets le désignent.
  const unicode = octets[0] === 0xff && octets[1] === 0xfe ? 'utf-16le' : octets[0] === 0xfe && octets[1] === 0xff ? 'utf-16be' : null
  if (unicode) return nettoyer(new TextDecoder(unicode).decode(octets))
  const debut = new TextDecoder('windows-1252').decode(octets.subarray(0, 300))
  const annonce = debut.match(/^(?:ï»¿)?\/\/<tangara\b[^>\n]*encoding="([^"]+)"/)?.[1]?.toLowerCase()
  const texte = decoderAvec(octets, annonce === 'macroman' || annonce === 'x-macroman' ? 'macintosh' : annonce)
  return nettoyer(texte)
}

const nettoyer = (texte: string) => texte.replace(MODELE_ENTETE, '').replace(/\r\n?/g, '\n')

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

export function encoder(contenu: string, windows = false): Buffer {
  const texte = ENTETE + contenu
  return Buffer.from(windows ? texte.replaceAll('\n', '\r\n') : texte, 'utf8')
}

/** Vrai si les lignes de ce fichier finissent comme sous Windows. Tangara les garde ainsi, pour les outils qui comparent les fichiers. */
async function finsWindows(chemin: string): Promise<boolean> {
  // En UTF-16, chaque lettre simple est suivie ou précédée d'un zéro.
  const texte = (await fs.readFile(chemin, 'latin1').catch(() => '')).replaceAll('\0', '')
  const nombre = (fin: string) => texte.split(fin).length - 1
  return nombre('\r\n') * 2 > nombre('\n')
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
 * `octets` peut être une fonction, appelée quand c'est le tour de cette écriture.
 */
export function ecrireSurement(chemin: string, octets: Buffer | (() => Promise<Buffer>)): Promise<void> {
  return enFile(chemin, async () => {
    const cible = await fs.realpath(chemin).catch(() => chemin)
    const provisoire = join(dirname(cible), `.${basename(cible)}.${process.pid}.tmp`)
    try {
      await ecrireEtVider(provisoire, typeof octets === 'function' ? await octets() : octets, 'w')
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
      if (!['EPERM', 'EACCES', 'EBUSY'].includes((erreur as NodeJS.ErrnoException).code ?? '')) throw erreur
      if (essai >= 6) {
        // On vient d'écrire juste à côté : si ce fichier n'est pas protégé, c'est qu'un autre logiciel le tient.
        const libre = await fs.access(cible, constants.W_OK).then(() => true, () => false)
        throw libre ? new Error(OCCUPE) : erreur
      }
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

/**
 * Le chemin tel que le disque l'écrit : Windows et macOS acceptent « jeu.tgr » pour « Jeu.tgr », et Windows accepte / pour \\.
 * Sans cela, un même programme pourrait s'ouvrir dans deux onglets qui s'écraseraient. Les raccourcis gardent leur chemin.
 */
export async function vraiChemin(chemin: string): Promise<string> {
  const net = normalize(chemin)
  const dossier = dirname(net)
  if (dossier === net) return net.replace(/^[a-z]:/, (disque) => disque.toUpperCase())
  const reel = await new Promise<string>((suite) => realpath.native(net, (erreur, trouve) => suite(erreur ? net : trouve)))
  const cle = (c: string) => basename(c).normalize().toLowerCase()
  return join(await vraiChemin(dossier), basename(cle(reel) === cle(net) ? reel : net))
}

/** Le programme demandé au lancement. Linux donne parfois une adresse « file:// », et un terminal un nom sans son dossier. */
export function programmeDemande(valeurs: string[], lieu: string): string | undefined {
  for (const valeur of valeurs) {
    if (!/\.tgr$/i.test(valeur) || valeur.startsWith('-')) continue
    try {
      return valeur.startsWith('file://') ? fileURLToPath(valeur) : resolve(lieu, valeur)
    } catch {
      // Une adresse mal écrite, ou d'un autre ordinateur.
    }
  }
}

export const fiche = (chemin: string): Fiche => ({ chemin, nom: basename(chemin) || chemin, dossier: dirname(chemin) })

const existe = (chemin: string) => fs.access(chemin, constants.F_OK).then(() => true, () => false)

export async function lireProgramme(chemin: string): Promise<string> {
  verifier(chemin)
  if ((await fs.stat(chemin)).size > TAILLE_MAX) throw new Error('Ce fichier est trop gros pour être un programme Tangara.')
  return decoder(await fs.readFile(chemin))
}

/** Un fichier que le programme peut utiliser. `nom` : celui que l'élève écrit, comme « images/chat.png ». */
export interface FichierDuProjet {
  nom: string
  chemin: string
}

/** Vrai si `chemin` est dans ce dossier, ou dans un de ses dossiers. */
export function estDans(dossier: string, chemin: string): boolean {
  const ecart = relative(dossier, chemin)
  return ecart.split(sep)[0] !== '..' && !isAbsolute(ecart)
}

/**
 * Les fichiers du projet, des plus proches du programme aux plus lointains : d'abord son dossier et ce qu'il contient,
 * puis le reste du projet, avec leur chemin depuis `racine`. Un programme rangé dans « niveaux » voit donc « images/chat.png ».
 */
export async function listerFichiers(dossier: string, fins: string[], racine = dossier): Promise<FichierDuProjet[]> {
  if (typeof dossier !== 'string' || !isAbsolute(dossier)) return []
  const trouves: FichierDuProjet[] = []
  let restants = DOSSIERS_MAX
  const parcourir = async (depart: string) => {
    // Niveau par niveau : si le projet est trop grand, ce sont les dossiers les plus enfouis qui manquent.
    for (let niveau = [{ chemin: depart, debut: '' }]; niveau.length > 0 && restants > 0 && trouves.length < FICHIERS_MAX;) {
      const lus = niveau.slice(0, restants)
      restants -= lus.length
      const contenus = await enGroupes(lus, (d) => fs.readdir(d.chemin, { withFileTypes: true }).catch(() => []))
      niveau = []
      for (const [n, { chemin, debut }] of lus.entries()) for (const e of contenus[n]!) {
        const place = { nom: debut + e.name, chemin: join(chemin, e.name) }
        if (e.isDirectory()) {
          if (!ignore(e.name) && (depart === dossier || place.chemin !== dossier)) niveau.push({ chemin: place.chemin, debut: `${place.nom}/` })
        } else if (!e.name.startsWith('.') && fins.includes(extname(e.name).toLowerCase())) trouves.push(place)
      }
    }
  }
  await parcourir(dossier)
  if (racine !== dossier && estDans(racine, dossier)) await parcourir(racine)
  return trouves.slice(0, FICHIERS_MAX)
}

/** Comme Promise.all, mais quelques-uns à la fois : un projet peut avoir des milliers de fichiers. */
export async function enGroupes<T, R>(valeurs: T[], action: (valeur: T) => Promise<R>, taille = 32): Promise<R[]> {
  const resultats: R[] = []
  for (let n = 0; n < valeurs.length; n += taille) resultats.push(...(await Promise.all(valeurs.slice(n, n + taille).map(action))))
  return resultats
}

/**
 * Où écrire un fichier que le programme nomme : à côté de lui, ou à l'endroit choisi avec un BoutonFichier.
 * « images/chat.png » va dans le dossier images du projet, si le programme n'en a pas un plus près.
 */
export async function lieuPour(dossier: string, nom: string, racine = dossier): Promise<[dossier: string, nom: string]> {
  if (typeof nom !== 'string' || typeof dossier !== 'string') throw new Error('Ce nom ne convient pas.')
  const net = nom.replaceAll('\\', '/')
  const debut = net.slice(0, net.lastIndexOf('/') + 1)
  const fin = net.slice(debut.length)
  if (!debut) return [dossier, nom]
  if (isAbsolute(debut)) return [debut, fin]
  const [proche, commun] = [join(dossier, debut), join(racine, debut)]
  return [!(await estDossier(proche)) && (await estDossier(commun)) ? commun : proche, fin]
}

/**
 * Pour le .jar : les fichiers que le programme nomme passent avant les autres, qui peuvent être laissés s'ils sont trop lourds.
 * Loin du programme, dans le reste du projet, on ne prend que ceux qu'il nomme, lui ou leur dossier : les autres servent à un autre programme.
 */
export function nommesDAbord<F extends { nom: string }>(fichiers: F[], programme: string, estLoin: (fichier: F) => boolean = () => false): { fichier: F; nomme: boolean }[] {
  const texte = programme.normalize().toLowerCase()
  const cite = (morceau: string) => texte.includes(morceau.normalize().toLowerCase())
  const nomme = ({ nom }: F) => cite(nom.slice(nom.lastIndexOf('/') + 1).replace(/\.[^.]*$/, ''))
  const dossierNomme = ({ nom }: F) => nom.includes('/') && cite(`${nom.split('/').at(-2)}/`)
  return fichiers
    .map((fichier) => ({ fichier, nomme: nomme(fichier) }))
    .filter(({ fichier, nomme }) => nomme || !estLoin(fichier) || dossierNomme(fichier))
    .sort((a, b) => Number(b.nomme) - Number(a.nomme))
}

/** Une image ou un son, prêt à être montré dans la page. */
export async function lireMedia(chemin: string): Promise<string> {
  if (typeof chemin !== 'string' || !isAbsolute(chemin) || !(estImage(chemin) || estSon(chemin))) throw new Error('Tangara ne connaît pas ce genre de fichier.')
  if (estSon(chemin)) {
    // Réécrit : la page n'a qu'un seul genre de son à connaître.
    return `data:audio/wav;base64,${Buffer.from(ecrireWav(await lireSon(chemin))).toString('base64')}`
  }
  if ((await fs.stat(chemin)).size > TAILLE_MAX_IMAGE) throw new Error('Cette image est trop grosse pour être affichée.')
  return `data:${IMAGES[extname(chemin).toLowerCase()]};base64,${(await fs.readFile(chemin)).toString('base64')}`
}

export async function lireSon(chemin: string): Promise<Wav> {
  if (typeof chemin !== 'string' || !isAbsolute(chemin) || !estSon(chemin)) throw new Error('Ce fichier n\'est pas un son que Tangara connaît.')
  const { size } = await fs.stat(chemin)
  if (size > TAILLE_MAX_SON) throw new Error(`Ce son est trop gros : il pèse ${Math.ceil(size / 1_000_000)} Mo. ${CONSEIL_SON_TROP_GROS}`)
  const wav = lireWav(await fs.readFile(chemin))
  if (!wav) throw new Error('Tangara n\'arrive pas à lire ce son.')
  return wav
}

const parNom = (a: string, b: string) => a.localeCompare(b, 'fr', { numeric: true, sensitivity: 'base' })
/** Dossiers du système ou des logiciels : sans intérêt pour l'élève. */
const ignore = (nom: string) => /^[.$]/.test(nom) || nom === 'node_modules' || nom === 'System Volume Information'

/**
 * Lit un dossier et ce qu'il contient, niveau par niveau. `maximum` limite le nombre de dossiers lus :
 * ouvrir un disque entier par erreur ne doit pas bloquer Tangara. Les raccourcis vers des dossiers ne sont pas suivis.
 */
export async function explorerDossier(chemin: string, deplies: string[], maximum = 300): Promise<Dossier> {
  const vide = (c: string): Dossier => ({ ...fiche(c), dossiers: [], fichiers: [], lu: false })
  const racine = vide(chemin)
  const demandes = new Set(deplies)
  let restants = maximum
  const lire = async (dossier: Dossier) => {
    const contenu = await fs.readdir(dossier.chemin, { withFileTypes: true }).catch(() => [])
    const noms = contenu.filter((e) => !ignore(e.name))
    dossier.lu = true
    dossier.dossiers = noms.filter((e) => e.isDirectory()).map((e) => e.name).sort(parNom).map((nom) => vide(join(dossier.chemin, nom)))
    dossier.fichiers = noms.filter((e) => !e.isDirectory() && (extname(e.name).toLowerCase() === EXTENSION || estImage(e.name) || estSon(e.name) || estVideo(e.name))).map((e) => e.name).sort(parNom).map((nom) => fiche(join(dossier.chemin, nom)))
  }
  for (let niveau = [racine]; niveau.length > 0; niveau = niveau.flatMap((d) => d.dossiers)) {
    await Promise.all(niveau.filter((d) => d === racine || demandes.has(d.chemin) || restants-- > 0).map(lire))
  }
  return racine
}

export const estDossier = (chemin: string) => fs.stat(chemin).then((s) => s.isDirectory(), () => false)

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
    await ecrireSurement(chemin, async () => encoder(contenu, await finsWindows(chemin)))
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

/** Un nom accepté par Windows, macOS et Linux : le dossier d'un élève peut passer de l'un à l'autre. */
function verifierNom(nom: string): string {
  const base = nom.trim()
  if (!base) throw new Error('Écris un nom.')
  if (/[\\/:*?"<>|\u0000-\u001f]/.test(base)) throw new Error('Un nom ne peut pas contenir \\ / : * ? " < > |')
  if (/^\.|\.$/.test(base)) throw new Error('Un nom ne peut pas commencer ou finir par un point.')
  if (NOMS_INTERDITS.test(base)) throw new Error('Ce nom est réservé par Windows. Choisis-en un autre.')
  if (base.length > 100) throw new Error('Ce nom est trop long.')
  return base
}

const nomDeFichier = (nom: string) => verifierNom(nom.trim().replace(/\.tgr$/i, '')) + EXTENSION

/** Sans tenir compte des majuscules, comme Windows et macOS. */
async function refuserDoublon(dossier: string, nom: string) {
  const noms = await fs.readdir(dossier).catch(() => [] as string[])
  if (noms.some((n) => n.normalize().toLowerCase() === nom.normalize().toLowerCase())) throw new Error(`${nom} existe déjà dans ce dossier.`)
}

export async function creerDossier(dans: string, nom: string): Promise<Fiche> {
  const base = verifierNom(nom)
  await refuserDoublon(dans, base)
  await fs.mkdir(join(dans, base), { recursive: true })
  return fiche(join(dans, base))
}

export async function creerFichier(dans: string, nom: string): Promise<Fiche> {
  const complet = nomDeFichier(nom)
  await refuserDoublon(dans, complet)
  await fs.mkdir(dans, { recursive: true })
  await ecrireEtVider(join(dans, complet), encoder(''), 'wx')
  return fiche(join(dans, complet))
}

export async function renommerProgramme(chemin: string, nom: string, surDisque: boolean): Promise<Fiche> {
  verifier(chemin)
  const complet = nomDeFichier(nom)
  const cible = join(dirname(chemin), complet)
  if (cible === chemin) return fiche(chemin)
  if (cible.toLowerCase() !== chemin.toLowerCase()) await refuserDoublon(dirname(chemin), complet)
  if (surDisque) await enFile(chemin, () => fs.rename(chemin, cible))
  return fiche(cible)
}

/** Range un fichier du projet dans un autre dossier, sans jamais en remplacer un. */
export async function deplacerFichier(chemin: string, dans: string): Promise<Fiche> {
  const nom = basename(chemin)
  const cible = join(dans, nom)
  if (cible === chemin) return fiche(chemin)
  if (!(await fs.lstat(chemin)).isFile()) throw new Error('Seul un fichier peut être déplacé ici.')
  await refuserDoublon(dans, nom)
  await enFile(chemin, () => fs.rename(chemin, cible))
  return fiche(cible)
}

export function sessionVide(): Session {
  return { reglages: { ...REGLAGES_DEPART }, disposition: { ...DISPOSITION_DEPART }, ouverts: [], actif: null, dossier: null, deplies: [], recents: [], etapesFaites: [] }
}

/** Une session abîmée ou venant d'une autre version ne doit jamais empêcher Tangara de démarrer. */
export function verifierSession(brut: unknown): Session {
  const vide = sessionVide()
  if (typeof brut !== 'object' || brut === null) return vide
  const s = brut as Partial<Record<keyof Session, unknown>>
  const d = (typeof s.disposition === 'object' && s.disposition !== null ? s.disposition : {}) as Record<string, unknown>
  const largeur = (valeur: unknown) => (typeof valeur === 'number' && valeur >= 100 && valeur <= 2000 ? Math.round(valeur) : null)
  const vraiOuFaux = (valeur: unknown, defaut: boolean) => (typeof valeur === 'boolean' ? valeur : defaut)
  const liste = (valeur: unknown): unknown[] => (Array.isArray(valeur) ? valeur : [])
  return {
    reglages: verifierReglages(s.reglages),
    disposition: { mode: d.mode === 'avance' ? 'avance' : 'simplifie', cote: largeur(d.cote), ecran: largeur(d.ecran), range: vraiOuFaux(d.range, false) },
    ouverts: liste(s.ouverts).flatMap((o) => {
      const { chemin, brouillon, surDisque } = (o ?? {}) as Record<string, unknown>
      return estProgramme(chemin) ? [{ chemin, brouillon: typeof brouillon === 'string' ? brouillon : null, surDisque: vraiOuFaux(surDisque, true) }] : []
    }),
    actif: typeof s.actif === 'string' ? s.actif : null,
    dossier: typeof s.dossier === 'string' && isAbsolute(s.dossier) ? s.dossier : null,
    deplies: liste(s.deplies).filter((d): d is string => typeof d === 'string').slice(0, 500),
    recents: liste(s.recents).filter(estProgramme).slice(0, 10),
    etapesFaites: liste(s.etapesFaites).filter((n): n is number => typeof n === 'number'),
  }
}

/** Sur un ordinateur de classe, le mode choisi par un élève ne doit pas rester pour le suivant, des mois après. */
const MODE_GARDE_MS = 60 * 24 * 3600 * 1000

/** `utilise` : la dernière fois que Tangara a servi. Une date absente ou dans le futur ne fait rien oublier. */
/** Change quand les valeurs de départ des réglages changent. */
const INTERFACE = 2

export async function lireSession(chemin: string, maintenant = Date.now()): Promise<Session> {
  try {
    const brut = JSON.parse(await fs.readFile(chemin, 'utf8')) as { utilise?: unknown; interface?: unknown }
    const session = verifierSession(brut)
    if (brut.interface !== INTERFACE) session.reglages = rajeunir(session.reglages)
    if (typeof brut.utilise === 'number' && maintenant - brut.utilise > MODE_GARDE_MS) {
      session.disposition.mode = DISPOSITION_DEPART.mode
      session.reglages.depart = REGLAGES_DEPART.depart
    }
    return session
  } catch {
    return sessionVide()
  }
}

export const ecrireSession = (chemin: string, session: unknown, maintenant = Date.now()) =>
  ecrireSurement(chemin, Buffer.from(JSON.stringify({ ...verifierSession(session), utilise: maintenant, interface: INTERFACE })))

export function messagePourEleve(erreur: unknown): string {
  switch ((erreur as NodeJS.ErrnoException).code) {
    case 'ENOENT': return 'Le fichier ou le dossier n\'existe plus.'
    case 'EACCES': case 'EPERM': case 'EROFS': return 'Tangara n\'a pas le droit d\'écrire à cet endroit.'
    case 'EBUSY': return OCCUPE
    case 'ENOSPC': case 'EDQUOT': return 'Il n\'y a plus de place sur le disque.'
    case undefined: return erreur instanceof Error ? erreur.message : 'Un problème est survenu.'
    default: return 'Le disque ne répond pas.'
  }
}
