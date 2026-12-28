import { promises as fs } from 'node:fs'
import { basename, dirname, isAbsolute, relative } from 'node:path'
import type { FichierChoisi } from '../moteur/protocole'
import { imageSeule } from './images'
import { sonSeul } from './sons'

/** Ce qu'un programme doit savoir d'un fichier choisi avec un BoutonFichier. */
export async function decrireChoix(chemin: string, dossier: string | null): Promise<FichierChoisi> {
  const [lieu, fin] = [dirname(chemin), basename(chemin)]
  const depuis = dossier && relative(dossier, chemin)
  const nom = (depuis && !depuis.startsWith('..') && !isAbsolute(depuis) ? depuis : chemin).replaceAll('\\', '/')
  const [image, son, voisins] = await Promise.all([imageSeule(lieu, fin), sonSeul(lieu, fin), fs.readdir(lieu).catch((): string[] => [])])
  const debut = `${fin.normalize().toLowerCase()}.`
  return { nom, image: image && { ...image, nom }, son: son && { ...son, nom }, existants: voisins.filter((v) => v.normalize().toLowerCase().startsWith(debut)).sort() }
}
