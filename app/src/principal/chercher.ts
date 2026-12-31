import { sansAccents } from '../langage'

export interface LigneTrouvee {
  ligne: number
  /** La place du mot dans la ligne, en comptant à partir de 0. */
  debut: number
  fin: number
  texte: string
}

export const LIGNES_MAX = 1000
const LONGUEUR_MAX = 300

const simple = (texte: string) => sansAccents(texte.normalize().toLowerCase())

/** Les lignes qui contiennent ce texte, sans tenir compte des accents ni des majuscules. */
export function lignesAvec(contenu: string, cherche: string): LigneTrouvee[] {
  const voulu = simple(cherche)
  if (!voulu) return []
  const trouvees: LigneTrouvee[] = []
  for (const [n, brute] of contenu.split(/\r\n?|\n/).entries()) {
    const nette = simple(brute)
    const place = nette.indexOf(voulu)
    if (place < 0) continue
    // Un accent écrit à part, comme sur certains Mac, décale les places : on montre toute la ligne.
    const [debut, fin] = nette.length === brute.length ? [place, place + voulu.length] : [0, 0]
    trouvees.push({ ligne: n + 1, debut, fin, texte: brute.slice(0, Math.max(LONGUEUR_MAX, fin)) })
    if (trouvees.length >= LIGNES_MAX) break
  }
  return trouvees
}
