import { promises as fs } from 'node:fs'
import { analyserJetons } from '../langage/lexeur'
import type { ReponseProgramme } from '../moteur/protocole'
import { situer, dossierDe, trouver } from '../objets/noms'
import { lignesAvec } from './chercher'
import type { ProgrammeTrouve } from './pont'
import { decoder, enGroupes, estDans, listerFichiers, type FichierDuProjet } from './fichiers'

/** Les autres programmes du dossier, que l'objet Fenêtre peut lancer. */
const TAILLE_MAX = 1_000_000
const PROGRAMMES_MAX = 200

const chercher = (programmes: FichierDuProjet[], nom: string) => trouver(programmes, (p) => p.nom, nom, ['tgr'])

/** Les noms de fichiers donnés à une commande. `fabrique` : au moins un n'est pas écrit en entier, comme "niveau" + n. */
export function nomsDemandes(programme: string, appel: RegExp): { noms: string[]; fabrique: boolean } {
  const demandes = [...programme.normalize().matchAll(appel)].map((m) => m[1]!.trim()).filter(Boolean)
  const entiers = demandes.flatMap((d) => /^\\?"([^"\\]*)\\?"$/.exec(d)?.[1] ?? [])
  return { noms: entiers, fabrique: entiers.length < demandes.length }
}

/** Un fichier cité dans un commentaire ne sert pas au programme. */
export function sansCommentaires(programme: string): string {
  try {
    return analyserJetons(programme).map((j) => programme.slice(j.debut, j.fin)).join(' ')
  } catch {
    // Un programme mal écrit s'exporte quand même : on garde tout, pour n'oublier aucun fichier.
    return programme
  }
}

/** `chemin` : où il est sur le disque, ou null s'il ne peut pas être lu. */
export async function lireAutreProgramme(dossier: string, nom: string, racine = dossier): Promise<ReponseProgramme & { chemin: string | null }> {
  if (typeof nom !== 'string') throw new Error('Ce nom ne convient pas.')
  const programmes = await listerFichiers(dossier, ['.tgr'], racine)
  const noms = programmes.map((p) => p.nom)
  const trouve = chercher(programmes, nom)
  const contenu = trouve ? await lire(trouve) : null
  return { nom: trouve?.nom ?? nom, contenu, noms, chemin: contenu === null ? null : trouve!.chemin }
}

export async function chercherDansProgrammes(dossier: string, texte: string, ouverts: string[]): Promise<ProgrammeTrouve[]> {
  if (typeof texte !== 'string' || !texte.trim()) return []
  const fichiers = (await listerFichiers(dossier, ['.tgr'])).filter((f) => !ouverts.includes(f.chemin))
  const lus = await enGroupes(fichiers, async (f) => ({ ...f, lignes: lignesAvec((await lire(f).catch(() => null)) ?? '', texte) }))
  return lus.filter((f) => f.lignes.length > 0)
}

const lire = async ({ chemin }: FichierDuProjet) => ((await fs.stat(chemin)).size > TAILLE_MAX ? null : decoder(await fs.readFile(chemin)))

const APPEL = /(?:Fen[êe]tre|chargerProgramme)\s*\(([^)]*)\)/gi

/**
 * Les programmes à mettre dans le .jar : ceux que ce programme lance, et ceux que ceux-là lancent.
 * Le dossier peut contenir d'autres travaux de l'élève : on ne les met tous que si un nom est fabriqué, comme "niveau" + n.
 * `textes` : tous ces programmes, sans leurs commentaires, pour savoir quelles images et quels sons ils nomment.
 */
export async function programmesPourJar(dossier: string, programme: string, racine = dossier): Promise<{ textes: string; entrees: { nom: string; contenu: Buffer }[] }> {
  const pris = new Map<string, string>()
  const aLire = [{ texte: sansCommentaires(programme), lieu: '' }]
  const textes = [aLire[0]!.texte]
  let programmes: FichierDuProjet[] | null = null
  for (let suivant = aLire.pop(); suivant !== undefined; suivant = aLire.pop()) {
    const { texte, lieu } = suivant
    const { noms: demandes, fabrique } = nomsDemandes(texte, APPEL)
    if (demandes.length === 0 && !fabrique) continue
    programmes ??= await listerFichiers(dossier, ['.tgr'], racine)
    const voulus = [...demandes.map((d) => chercher(programmes!, situer(lieu, d))), ...(fabrique ? programmes.filter((p) => estDans(dossier, p.chemin)) : [])]
    for (const voulu of voulus) {
      if (!voulu || pris.has(voulu.nom) || pris.size >= PROGRAMMES_MAX) continue
      const contenu = await lire(voulu).catch(() => null)
      if (contenu === null) continue
      pris.set(voulu.nom, contenu)
      const utile = sansCommentaires(contenu)
      aLire.push({ texte: utile, lieu: dossierDe(voulu.nom) })
      textes.push(utile)
    }
  }
  const liste = [...pris].map(([nom], n) => ({ nom, source: `programmes/${n}.tgr` }))
  return {
    textes: textes.join('\n'),
    entrees: [{ nom: 'programmes.json', contenu: Buffer.from(JSON.stringify(liste)) }, ...[...pris.values()].map((texte, n) => ({ nom: `programmes/${n}.tgr`, contenu: Buffer.from(texte) }))],
  }
}
