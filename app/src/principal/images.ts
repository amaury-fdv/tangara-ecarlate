import { promises as fs } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'
import { extname, isAbsolute, join } from 'node:path'
import type { FichierImage } from '../moteur/protocole'
import { ecrireSurement, TAILLE_MAX_IMAGE } from './fichiers'
import type { Entree } from './jar'

/** Les images qu'un programme peut utiliser : Java sait aussi les lire, pour le .jar. */
const UTILISABLES = ['.png', '.jpg', '.jpeg', '.gif', '.bmp']
const IMAGES_MAX = 500
/** Une photo garde parfois une petite copie d'elle-même au début du fichier : sa taille est écrite après. */
const DEBUT_LU = 512 * 1024
const POIDS_MAX_JAR = 40_000_000

export interface ImageDuDossier extends FichierImage {
  /** Orientation notée par l'appareil photo, de 1 (à l'endroit) à 8. */
  orientation: number
}

/** Lit la taille d'une image au début du fichier. Null si ce n'en est pas une. */
export function mesurerImage(o: Buffer): { largeur: number; hauteur: number; orientation: number } | null {
  try {
    if (o.readUInt32BE(0) === 0x89504e47) return { largeur: o.readUInt32BE(16), hauteur: o.readUInt32BE(20), orientation: 1 }
    if (o.toString('latin1', 0, 4) === 'GIF8') return { largeur: o.readUInt16LE(6), hauteur: o.readUInt16LE(8), orientation: 1 }
    if (o.toString('latin1', 0, 2) === 'BM') return { largeur: Math.abs(o.readInt32LE(18)), hauteur: Math.abs(o.readInt32LE(22)), orientation: 1 }
    return o.readUInt16BE(0) === 0xffd8 ? mesurerPhoto(o) : null
  } catch {
    // Fichier coupé avant l'endroit où la taille est écrite.
    return null
  }
}

function mesurerPhoto(o: Buffer) {
  let orientation = 1
  for (let place = 2; ; place += 2 + o.readUInt16BE(place + 2)) {
    // Des octets de remplissage peuvent séparer deux parties.
    while (o[place] === 0xff && o[place + 1] === 0xff) place++
    if (o[place] !== 0xff) return null
    const genre = o[place + 1]!
    if (genre === 0xe1 && o.toString('latin1', place + 4, place + 8) === 'Exif') orientation = lireOrientation(o.subarray(place + 10)) ?? orientation
    if (genre < 0xc0 || genre > 0xcf || [0xc4, 0xc8, 0xcc].includes(genre)) continue
    const [hauteur, largeur] = [o.readUInt16BE(place + 5), o.readUInt16BE(place + 7)]
    return orientation > 4 ? { largeur: hauteur, hauteur: largeur, orientation } : { largeur, hauteur, orientation }
  }
}

function lireOrientation(o: Buffer): number | null {
  try {
    const petit = o.toString('latin1', 0, 2) === 'II'
    const court = (n: number) => (petit ? o.readUInt16LE(n) : o.readUInt16BE(n))
    const debut = petit ? o.readUInt32LE(4) : o.readUInt32BE(4)
    for (let n = 0; n < court(debut); n++) {
      const ligne = debut + 2 + n * 12
      if (court(ligne) !== 0x0112) continue
      const valeur = court(ligne + 8)
      return valeur >= 1 && valeur <= 8 ? valeur : null
    }
  } catch {
    // Informations abîmées : la photo reste comme elle est.
  }
  return null
}

/** Un .png finit toujours par une partie IEND. S'il a été coupé, rien ne s'affiche : mieux vaut le dire. */
async function pngEntier(fichier: FileHandle, taille: number): Promise<boolean> {
  const entete = Buffer.alloc(8)
  for (let place = 8; place + 12 <= taille; place += 12 + entete.readUInt32BE(0)) {
    await fichier.read(entete, 0, 8, place)
    if (entete.toString('latin1', 4, 8) === 'IEND') return true
  }
  return false
}

/** Le début du fichier, ou null si l'image est coupée. */
async function lireDebut(chemin: string): Promise<Buffer | null> {
  const fichier = await fs.open(chemin, 'r')
  try {
    const { buffer, bytesRead } = await fichier.read(Buffer.alloc(DEBUT_LU), 0, DEBUT_LU, 0)
    const lu = buffer.subarray(0, bytesRead)
    return lu.length >= 8 && lu.readUInt32BE(0) === 0x89504e47 && !(await pngEntier(fichier, (await fichier.stat()).size)) ? null : lu
  } finally {
    await fichier.close()
  }
}

/** Les images rangées à côté du programme, ou dans un dossier juste à côté, comme « Images ». */
export async function imagesDuDossier(dossier: string): Promise<ImageDuDossier[]> {
  if (typeof dossier !== 'string' || !isAbsolute(dossier)) return []
  const lister = (chemin: string) => fs.readdir(chemin, { withFileTypes: true }).catch(() => [])
  const utile = (nom: string) => !nom.startsWith('.') && UTILISABLES.includes(extname(nom).toLowerCase())
  const contenu = await lister(dossier)
  const noms = contenu.filter((e) => !e.isDirectory() && utile(e.name)).map((e) => e.name)
  for (const d of contenu.filter((e) => e.isDirectory() && !/^[.$]/.test(e.name) && e.name !== 'node_modules').slice(0, 50)) {
    if (noms.length >= IMAGES_MAX) break
    noms.push(...(await lister(join(dossier, d.name))).filter((e) => !e.isDirectory() && utile(e.name)).map((e) => `${d.name}/${e.name}`))
  }
  const lues = await Promise.all(noms.slice(0, IMAGES_MAX).map((nom) => lire(dossier, nom).catch(() => null)))
  return lues.filter((i) => i !== null)
}

async function lire(dossier: string, nom: string): Promise<ImageDuDossier> {
  const source = join(dossier, nom)
  const debut = await lireDebut(source)
  const mesure = debut && mesurerImage(debut)
  return mesure && mesure.largeur > 0 && mesure.hauteur > 0 ? { nom, source, ...mesure } : { nom, source, largeur: 0, hauteur: 0, orientation: 1, abimee: true }
}

/** Écrit une image envoyée par la page : un dessin de l'élève, ou une image d'une démo. */
export async function enregistrerImage(dossier: string, nom: string, adresse: string, remplacer: boolean): Promise<FichierImage> {
  if (typeof nom !== 'string' || !UTILISABLES.includes(extname(nom).toLowerCase()) || /[\\/:*?"<>|]/.test(nom) || nom.startsWith('.')) throw new Error('Ce nom ne convient pas pour une image.')
  if (typeof dossier !== 'string' || !isAbsolute(dossier)) throw new Error('Ce dossier n\'existe pas.')
  const octets = Buffer.from(String(adresse).replace(/^data:[^,]*,/, ''), 'base64')
  if (octets.length > TAILLE_MAX_IMAGE || !mesurerImage(octets)) throw new Error('Cette image ne peut pas être enregistrée.')
  await fs.mkdir(dossier, { recursive: true })
  const chemin = join(dossier, nom)
  if (remplacer || !(await fs.stat(chemin).catch(() => null))) await ecrireSurement(chemin, octets)
  const image = await lire(dossier, nom)
  if (image.abimee) throw new Error('Cette image ne peut pas être lue.')
  return image
}

/**
 * Les images à mettre dans le .jar. Le programme peut fabriquer un nom, comme "carte" + n + ".png" : on les met
 * donc toutes. Si elles sont trop lourdes, celles que le programme nomme passent d'abord.
 */
export async function imagesPourJar(dossier: string, programme: string): Promise<Entree[]> {
  const images = await imagesDuDossier(dossier)
  const texte = programme.normalize().toLowerCase()
  const nommee = (i: ImageDuDossier) => texte.includes(i.nom.slice(i.nom.lastIndexOf('/') + 1).replace(/\.[^.]*$/, '').normalize().toLowerCase())
  const entrees: Entree[] = []
  const liste: FichierImage[] = []
  let poids = 0
  for (const image of [...images.filter(nommee), ...images.filter((i) => !nommee(i))]) {
    if (image.abimee) {
      const { nom, largeur, hauteur, abimee } = image
      liste.push({ nom, source: '', largeur, hauteur, abimee })
      continue
    }
    const contenu = await fs.readFile(image.source)
    if (!nommee(image) && poids + contenu.length > POIDS_MAX_JAR) continue
    poids += contenu.length
    const { nom, largeur, hauteur, orientation } = image
    // Le nom d'origine peut contenir n'importe quelle lettre : dans le .jar, un numéro suffit.
    const source = `images/${entrees.length}${orientation > 1 ? `-${orientation}` : ''}${extname(nom).toLowerCase()}`
    entrees.push({ nom: source, contenu })
    liste.push({ nom, source, largeur, hauteur })
  }
  return [{ nom: 'images.json', contenu: Buffer.from(JSON.stringify(liste)) }, ...entrees]
}
