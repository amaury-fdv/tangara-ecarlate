import { promises as fs } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import type { FichierSon } from '../moteur/protocole'
import { ecrireSurement, enGroupes, estDans, lireSon, listerFichiers, nommesDAbord, POIDS_MAX_JAR, TAILLE_MAX_SON } from './fichiers'
import type { Entree } from './jar'
import { estSon } from './pont'
import { ecrireWav, mesurerWav, type Wav } from './wav'

/** La durée est écrite au début du fichier. Certains logiciels mettent d'abord un titre, ou une image. */
const DEBUT_LU = 1024 * 1024

/** Les sons du projet que ce programme peut utiliser. */
export async function sonsDuDossier(dossier: string, racine = dossier): Promise<FichierSon[]> {
  const lus = await enGroupes(await listerFichiers(dossier, ['.wav'], racine), ({ nom, chemin }) => mesurer(nom, chemin).catch(() => null), 16)
  return lus.filter((s) => s !== null)
}

/** Null si ce n'est pas un son que Tangara peut faire écouter. */
export const sonSeul = (dossier: string, nom: string) => (estSon(nom) ? mesurer(nom, join(dossier, nom)).catch(() => null) : null)

async function mesurer(nom: string, source: string): Promise<FichierSon> {
  const fichier = await fs.open(source, 'r')
  try {
    const { size } = await fichier.stat()
    const { buffer, bytesRead } = await fichier.read(Buffer.alloc(Math.min(size, DEBUT_LU)), 0, Math.min(size, DEBUT_LU), 0)
    const duree = mesurerWav(buffer.subarray(0, bytesRead), size)
    return duree === null ? { nom, source, duree: 0, abimee: true } : { nom, source, duree, ...(size > TAILLE_MAX_SON ? { tropGros: true as const } : {}) }
  } finally {
    await fichier.close()
  }
}

/** Écrit un son envoyé par la page : la voix de l'élève, ou un son d'une démo. */
export async function enregistrerSon(dossier: string, nom: string, wav: Wav, remplacer: boolean): Promise<FichierSon> {
  if (typeof nom !== 'string' || !/^[^\\/:*?"<>|.][^\\/:*?"<>|]*\.wav$/i.test(nom)) throw new Error('Ce nom ne convient pas pour un son.')
  if (typeof dossier !== 'string' || !isAbsolute(dossier)) throw new Error('Ce dossier n\'existe pas.')
  if (!(wav?.mesures instanceof Int16Array) || wav.mesures.length === 0) throw new Error('Ce son ne peut pas être enregistré.')
  await fs.mkdir(dossier, { recursive: true })
  const chemin = join(dossier, nom)
  if (remplacer || !(await fs.stat(chemin).catch(() => null))) await ecrireSurement(chemin, Buffer.from(ecrireWav(wav).buffer))
  return mesurer(nom, chemin)
}

const sonsNommes = async (dossier: string, programme: string, racine: string) => nommesDAbord(await sonsDuDossier(dossier, racine), programme, (s) => !estDans(dossier, s.source))

/** Les sons à mettre dans le .jar, tous réécrits de la même façon : Java n'a qu'un seul genre de son à connaître. */
export async function sonsPourJar(dossier: string, programme: string, racine = dossier): Promise<Entree[]> {
  const entrees: Entree[] = []
  const liste: FichierSon[] = []
  let poids = 0
  for (const { fichier, nomme } of await sonsNommes(dossier, programme, racine)) {
    if (fichier.abimee || fichier.tropGros) {
      liste.push({ ...fichier, source: '' })
      continue
    }
    const contenu = Buffer.from(ecrireWav(await lireSon(fichier.source)).buffer)
    if (!nomme && poids + contenu.length > POIDS_MAX_JAR) continue
    poids += contenu.length
    const source = `sons/${entrees.length}.wav`
    entrees.push({ nom: source, contenu })
    liste.push({ ...fichier, source })
  }
  return [{ nom: 'sons.json', contenu: Buffer.from(JSON.stringify(liste)) }, ...entrees]
}

/** Les sons dont le programme parle, et que le .jar n'aura pas. */
export async function sonsLaisses(dossier: string, programme: string, racine = dossier): Promise<string[]> {
  return (await sonsNommes(dossier, programme, racine)).filter(({ fichier, nomme }) => nomme && fichier.tropGros).map(({ fichier }) => fichier.nom)
}
