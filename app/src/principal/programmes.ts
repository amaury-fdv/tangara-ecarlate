import { promises as fs } from 'node:fs'
import { extname, join } from 'node:path'
import { analyserJetons } from '../langage/lexeur'
import type { ReponseProgramme } from '../moteur/protocole'
import { decoder, listerFichiers } from './fichiers'

/** Les autres programmes du dossier, que l'objet Fenêtre peut lancer. */
const TAILLE_MAX = 1_000_000
const PROGRAMMES_MAX = 200

const simplifier = (nom: string) => nom.trim().replaceAll('\\', '/').normalize().toLowerCase()
const nomSeul = (chemin: string) => chemin.slice(chemin.lastIndexOf('/') + 1)

/** Même règle que chercherFichier dans src/objets/fichiers.ts : la fin du nom et le dossier peuvent manquer. */
export function chercher(noms: string[], nom: string, fins = ['.tgr']): string | undefined {
  const essais = extname(nom) ? [simplifier(nom)] : fins.map((fin) => simplifier(nom) + fin)
  for (const voulu of essais) {
    const trouve = noms.find((n) => simplifier(n) === voulu) ?? noms.find((n) => nomSeul(simplifier(n)) === nomSeul(voulu))
    if (trouve) return trouve
  }
}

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

export async function lireAutreProgramme(dossier: string, nom: string): Promise<ReponseProgramme> {
  if (typeof nom !== 'string') throw new Error('Ce nom ne convient pas.')
  const noms = await listerFichiers(dossier, ['.tgr'])
  const trouve = chercher(noms, nom)
  if (!trouve || (await fs.stat(join(dossier, trouve))).size > TAILLE_MAX) return { nom: trouve ?? nom, contenu: null, noms }
  return { nom: trouve, contenu: decoder(await fs.readFile(join(dossier, trouve))), noms }
}

const APPEL = /(?:Fen[êe]tre|chargerProgramme)\s*\(([^)]*)\)/gi

/**
 * Les programmes à mettre dans le .jar : ceux que ce programme lance dans une Fenêtre, et ceux que ceux-là lancent.
 * Le dossier peut contenir d'autres travaux de l'élève : on ne les met tous que si un nom est fabriqué, comme "niveau" + n.
 * `textes` : tous ces programmes, sans leurs commentaires, pour savoir quelles images et quels sons ils nomment.
 */
export async function programmesPourJar(dossier: string, programme: string): Promise<{ textes: string; entrees: { nom: string; contenu: Buffer }[] }> {
  const pris = new Map<string, string>()
  const aLire = [sansCommentaires(programme)]
  const textes = [...aLire]
  let noms: string[] | null = null
  for (let texte = aLire.pop(); texte !== undefined; texte = aLire.pop()) {
    const { noms: demandes, fabrique } = nomsDemandes(texte, APPEL)
    if (demandes.length === 0 && !fabrique) continue
    noms ??= await listerFichiers(dossier, ['.tgr'])
    const voulus = fabrique ? noms : demandes.map((d) => chercher(noms!, d))
    for (const nom of voulus) {
      if (!nom || pris.has(nom) || pris.size >= PROGRAMMES_MAX) continue
      const { contenu } = await lireAutreProgramme(dossier, nom)
      if (contenu === null) continue
      pris.set(nom, contenu)
      const utile = sansCommentaires(contenu)
      aLire.push(utile)
      textes.push(utile)
    }
  }
  const liste = [...pris].map(([nom], n) => ({ nom, source: `programmes/${n}.tgr` }))
  return {
    textes: textes.join('\n'),
    entrees: [{ nom: 'programmes.json', contenu: Buffer.from(JSON.stringify(liste)) }, ...[...pris.values()].map((texte, n) => ({ nom: `programmes/${n}.tgr`, contenu: Buffer.from(texte) }))],
  }
}
