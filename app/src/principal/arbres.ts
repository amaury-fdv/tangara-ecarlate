import { promises as fs } from 'node:fs'
import { basename, isAbsolute, join } from 'node:path'
import type { ReponseArbre } from '../moteur/protocole'
import { ecrireSurement, listerFichiers, nommesDAbord } from './fichiers'

/** Les fichiers .nod des objets NoeudTexte et NoeudTableau. Le moteur les écrit et les relit, voir noeuds.ts. */
const TAILLE_MAX = 5_000_000
const POIDS_MAX_JAR = 20_000_000

const simplifier = (nom: string) => nom.trim().replaceAll('\\', '/').normalize().toLowerCase()
const nomSeul = (chemin: string) => chemin.slice(chemin.lastIndexOf('/') + 1)

export async function lireArbre(dossier: string, nom: string): Promise<ReponseArbre> {
  if (typeof nom !== 'string' || !/\.nod$/i.test(nom)) throw new Error('Ce nom ne convient pas pour un arbre.')
  const noms = await listerFichiers(dossier, ['.nod'])
  const voulu = simplifier(nom)
  // Un ancien programme peut garder le chemin d'un autre ordinateur : le nom du fichier suffit.
  const trouve = noms.find((n) => simplifier(n) === voulu) ?? noms.find((n) => nomSeul(simplifier(n)) === nomSeul(voulu))
  const absolu = isAbsolute(nom) && (await fs.stat(nom).catch(() => null))?.isFile()
  if (!absolu && !trouve) return { contenu: null, existe: false, noms, probleme: null }
  const chemin = absolu ? nom : join(dossier, trouve!)
  if ((await fs.stat(chemin)).size > TAILLE_MAX) return { contenu: '', existe: false, noms, probleme: null }
  const octets = await fs.readFile(chemin)
  // Java commence ainsi les objets qu'il écrit : c'est ce que faisait l'ancien Tangara.
  const ancien = octets.length > 1 && octets.readUInt16BE(0) === 0xaced
  return { contenu: ancien ? null : octets.toString('utf8'), existe: false, noms, probleme: null, ...(ancien ? { ancien } : {}) }
}

/** Sans `remplacer`, ne touche pas à un fichier qui existe, et le dit. */
export async function ecrireArbre(dossier: string, nom: string, contenu: string, remplacer: boolean): Promise<ReponseArbre> {
  if (typeof nom !== 'string' || !/^[^\\/:*?"<>|.][^\\/:*?"<>|]*\.nod$/i.test(nom)) throw new Error('Ce nom ne convient pas pour un arbre.')
  if (typeof dossier !== 'string' || !isAbsolute(dossier)) throw new Error('Ce dossier n\'existe pas.')
  if (typeof contenu !== 'string' || Buffer.byteLength(contenu) > TAILLE_MAX) throw new Error('Cet arbre est trop gros.')
  const chemin = join(dossier, nom)
  const reponse = { contenu: null, noms: [], probleme: null }
  if (!remplacer && (await fs.stat(chemin).catch(() => null))) return { ...reponse, existe: true }
  await fs.mkdir(dossier, { recursive: true })
  await ecrireSurement(chemin, Buffer.from(contenu))
  return { ...reponse, existe: false }
}

/** Les arbres à mettre dans le .jar, avec leur nom d'origine dans arbres.json. */
export async function arbresPourJar(dossier: string, programme: string): Promise<{ nom: string; contenu: Buffer }[]> {
  const entrees: { nom: string; contenu: Buffer }[] = []
  const liste: { nom: string; source: string }[] = []
  let poids = 0
  for (const { fichier: { nom } } of nommesDAbord((await listerFichiers(dossier, ['.nod'])).map((n) => ({ nom: n })), programme)) {
    const chemin = join(dossier, nom)
    const { size } = await fs.stat(chemin)
    if (size > TAILLE_MAX || poids + size > POIDS_MAX_JAR) continue
    poids += size
    const source = `arbres/${entrees.length}.nod`
    entrees.push({ nom: source, contenu: await fs.readFile(chemin) })
    liste.push({ nom: basename(nom), source })
  }
  return [{ nom: 'arbres.json', contenu: Buffer.from(JSON.stringify(liste)) }, ...entrees]
}
