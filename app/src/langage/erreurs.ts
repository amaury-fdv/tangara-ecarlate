/** Une portion du programme de l'élève : positions dans le texte (fin exclue). */
export interface Zone {
  debut: number
  fin: number
}

/** Correction proposée à l'élève : remplacer la zone par le texte. */
export interface Correctif extends Zone {
  texte: string
}

/**
 * Erreur dans le programme de l'élève.
 * `titre` dit ce qui ne va pas, `aide` dit quoi faire. Les deux s'adressent à un débutant.
 */
export class ErreurTangara extends Error {
  readonly titre: string
  readonly aide: string
  zone: Zone | null
  /** Le modèle d'objet mal utilisé, pour proposer sa fiche. */
  objet: string | null = null
  /** Le texte où se trouve la zone. Null : celui qu'on vient de lancer. */
  source: string | null = null
  readonly correctif: Correctif | null

  constructor(titre: string, aide: string, zone: Zone | null = null, correctif: Correctif | null = null) {
    super(titre)
    this.name = 'ErreurTangara'
    this.titre = titre
    this.aide = aide
    this.zone = zone
    this.correctif = correctif
  }
}

/** Convertit une position en ligne et colonne, à partir de 1. */
export function positionVersLigne(source: string, position: number): { ligne: number; colonne: number } {
  const avant = source.slice(0, Math.max(0, Math.min(position, source.length)))
  const debutLigne = avant.lastIndexOf('\n') + 1
  let ligne = 1
  for (let i = 0; i < avant.length; i++) if (avant[i] === '\n') ligne++
  return { ligne, colonne: avant.length - debutLigne + 1 }
}

/** Retire les accents : `écrire` et `ecrire` désignent la même commande. */
export function sansAccents(texte: string): string {
  // Le programme cherche les mêmes noms des milliers de fois.
  let court = DEJA_VUS.get(texte)
  if (court === undefined) {
    court = texte.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    if (DEJA_VUS.size >= 2000) DEJA_VUS.clear()
    if (texte.length <= 100) DEJA_VUS.set(texte, court)
  }
  return court
}
const DEJA_VUS = new Map<string, string>()

function distance(a: string, b: string): number {
  let precedente = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const ligne = [i]
    for (let j = 1; j <= b.length; j++) {
      const cout = a[i - 1] === b[j - 1] ? 0 : 1
      ligne[j] = Math.min(precedente[j]! + 1, ligne[j - 1]! + 1, precedente[j - 1]! + cout)
    }
    precedente = ligne
  }
  return precedente[b.length]!
}

/** Cherche le nom connu le plus proche de ce que l'élève a écrit, ou null si rien ne ressemble. */
export function nomProche(ecrit: string, connus: Iterable<string>): string | null {
  const cible = sansAccents(ecrit).toLowerCase()
  const limite = cible.length <= 3 ? 1 : cible.length <= 7 ? 2 : 3
  let meilleur: string | null = null
  let meilleureDistance = limite + 1
  for (const nom of connus) {
    const d = distance(cible, sansAccents(nom).toLowerCase())
    if (d < meilleureDistance) {
      meilleur = nom
      meilleureDistance = d
    }
  }
  return meilleur
}
