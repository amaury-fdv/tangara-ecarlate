import { estObjet, Tableau } from './valeurs'

/**
 * Nombre de valeurs qu'un programme peut garder en même temps. Au-delà, le navigateur manquerait de mémoire
 * et toute la fenêtre de Tangara tomberait en panne : il vaut mieux arrêter le programme avant.
 */
export const VALEURS_MAX = 5_000_000
const LETTRES_PAR_VALEUR = 8
const TEXTE_LONG = 64
/** Un texte déjà vu est peut-être le même, ou une copie : on compte une petite partie de sa place. */
const PART_COPIE = 1 / 30

/** Place prise par un tableau, avec ce qu'il coûte lui-même. */
export const poidsTableau = (taille: number) => taille + 2
export const poidsTexte = (texte: string) => texte.length / LETTRES_PAR_VALEUR

/** Compte les valeurs que le programme peut encore atteindre. S'arrête dès que la limite est dépassée. */
export function peser(depart: Iterable<unknown>): number {
  const vus = new Set<unknown>()
  const reste: Iterable<unknown>[] = [depart]
  let poids = 0
  for (let valeurs = reste.pop(); valeurs; valeurs = reste.pop()) {
    for (const v of valeurs) {
      if (typeof v === 'string') {
        // Les petits textes comptent comme une valeur.
        if (v.length <= TEXTE_LONG) continue
        poids += poidsTexte(v) * (vus.has(v) ? PART_COPIE : 1)
      } else if (v instanceof Tableau) {
        if (vus.has(v)) continue
        poids += poidsTableau(v.elements.length)
        reste.push(v.elements)
      } else if (estObjet(v)) {
        if (vus.has(v)) continue
        const ranges = v.objetsRanges?.()
        poids += 10 + (ranges?.length ?? 0)
        if (ranges) reste.push(ranges)
      } else continue
      vus.add(v)
      if (poids > VALEURS_MAX) return poids
    }
  }
  return poids
}
