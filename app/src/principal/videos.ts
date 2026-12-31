import { createHash } from 'node:crypto'
import { createReadStream, promises as fs } from 'node:fs'
import { extname, isAbsolute, join } from 'node:path'
import { Readable } from 'node:stream'
import { ecrireSurement, estDans, fiche, listerFichiers, type FichierDuProjet } from './fichiers'
import type { Entree } from './jar'
import { estVideo, VIDEOS, type Fiche, type VideoPourJar, type VideoTrouvee } from './pont'
import { nomsDemandes } from './programmes'
import { trouver } from '../objets/noms'

/** Les vidéos que la page a le droit de lire : celles que Tangara lui a données. */
const permises = new Map<string, string>()
export const ADRESSE_VIDEOS = 'tangara://app/videos/'

/** Trop grosse pour être envoyée d'un coup : la page la lit morceau par morceau. L'adresse change si le fichier change. */
export async function adresseVideo(chemin: string): Promise<string> {
  if (typeof chemin !== 'string' || !isAbsolute(chemin) || !estVideo(chemin)) throw new Error('Tangara ne connaît pas ce genre de fichier.')
  const { mtimeMs, size } = await fs.stat(chemin)
  const cle = createHash('sha256').update(`${chemin}|${mtimeMs}|${size}`).digest('hex').slice(0, 24)
  permises.set(cle, chemin)
  return ADRESSE_VIDEOS + cle
}

export const videoPermise = (adresse: string): string | null => (adresse.startsWith(ADRESSE_VIDEOS) ? permises.get(adresse.slice(ADRESSE_VIDEOS.length)) ?? null : null)

/** Répond à la page. `demande` : la partie voulue, comme « bytes=1000- ». Sans ces parties, on ne pourrait pas aller où on veut dans la vidéo. */
export async function servirVideo(chemin: string, demande: string | null): Promise<Response> {
  const taille = await fs.stat(chemin).then((s) => s.size, () => 0)
  if (taille === 0) return new Response(null, { status: 404 })
  const entetes = { 'Content-Type': VIDEOS[extname(chemin).toLowerCase()] ?? 'video/mp4', 'Accept-Ranges': 'bytes' }
  const [, de, a] = /^bytes=(\d*)-(\d*)$/.exec(demande ?? '') ?? []
  // « bytes=-500 » : les 500 derniers.
  const debut = de ? Number(de) : a ? Math.max(0, taille - Number(a)) : 0
  const fin = de && a ? Math.min(taille - 1, Number(a)) : taille - 1
  if (debut > fin) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${taille}` } })
  const corps = Readable.toWeb(createReadStream(chemin, { start: debut, end: fin })) as ReadableStream
  return new Response(corps, { status: demande ? 206 : 200, headers: { ...entetes, 'Content-Length': String(fin - debut + 1), ...(demande ? { 'Content-Range': `bytes ${debut}-${fin}/${taille}` } : {}) } })
}

const FINS = Object.keys(VIDEOS)
const chercher = (videos: FichierDuProjet[], nom: string) => trouver(videos, (v) => v.nom, nom, FINS.map((fin) => fin.slice(1)))

export async function trouverVideo(dossier: string, nom: string, racine = dossier): Promise<VideoTrouvee> {
  if (typeof nom !== 'string') throw new Error('Ce nom ne convient pas.')
  // Choisie avec un BoutonFichier, elle peut être ailleurs que dans le dossier.
  if (isAbsolute(nom) && estVideo(nom) && (await fs.stat(nom).catch(() => null))?.isFile()) return { nom, source: await adresseVideo(nom), noms: [nom] }
  const videos = await listerFichiers(dossier, FINS, racine)
  const trouvee = chercher(videos, nom)
  return { nom: trouvee?.nom ?? nom, source: trouvee ? await adresseVideo(trouvee.chemin) : null, noms: videos.map((v) => v.nom) }
}

export async function copierVideo(dossier: string, nom: string, octets: Uint8Array): Promise<Fiche> {
  if (typeof nom !== 'string' || !estVideo(nom) || /[\\/:*?"<>|]/.test(nom) || nom.startsWith('.')) throw new Error('Ce nom ne convient pas pour une vidéo.')
  if (typeof dossier !== 'string' || !isAbsolute(dossier) || !(octets instanceof Uint8Array)) throw new Error('Cette vidéo ne peut pas être copiée.')
  await fs.mkdir(dossier, { recursive: true })
  const chemin = join(dossier, nom)
  if (!(await fs.stat(chemin).catch(() => null))) await ecrireSurement(chemin, Buffer.from(octets))
  return fiche(chemin)
}

const APPEL = /(?:Projecteur|chargerVid[ée]o)\s*\(([^)]*)\)/gi

/** Les vidéos dont ces programmes ont besoin. Toutes celles du dossier si un nom est fabriqué, comme "film" + n. */
export async function videosDemandees(dossier: string, textes: string, racine = dossier): Promise<{ nom: string; source: string }[]> {
  const { noms: demandes, fabrique } = nomsDemandes(textes, APPEL)
  if (demandes.length === 0 && !fabrique) return []
  const videos = await listerFichiers(dossier, FINS, racine)
  const voulues = [...new Set([...demandes.map((d) => chercher(videos, d)), ...(fabrique ? videos.filter((v) => estDans(dossier, v.chemin)) : [])])].filter((v) => v !== undefined)
  return Promise.all(voulues.map(async ({ nom, chemin }) => ({ nom, source: await adresseVideo(chemin) })))
}

/** Les vidéos préparées par la page, et le nom de celles qui sont trop longues. */
export function videosEnEntrees(videos: VideoPourJar[], laissees: string[]): Entree[] {
  const liste = videos.map(({ images: _, son, ...video }, n) => ({ ...video, source: `videos/${n}`, son: son ? `videos/${n}.wav` : null }))
  return [
    { nom: 'videos.json', contenu: Buffer.from(JSON.stringify([...liste, ...laissees.map((nom) => ({ nom, tropLongue: true }))])) },
    ...videos.flatMap(({ images, son }, n) => [{ nom: `videos/${n}`, contenu: Buffer.from(images), serre: false }, ...(son ? [{ nom: `videos/${n}.wav`, contenu: Buffer.from(son) }] : [])]),
  ]
}
