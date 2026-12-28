import { ErreurTangara, nomProche, sansAccents } from '../langage'

/** Mêmes couleurs que l'ancien Tangara. */
const COULEURS: Record<string, string> = {
  noir: '#000000', bleu: '#0000ff', cyan: '#00ffff', jaune: '#ffff00', blanc: '#ffffff', rouge: '#ff0000', rose: '#ffafaf',
  orange: '#ffc800', magenta: '#ff00ff', 'gris clair': '#c0c0c0', vert: '#00ff00', gris: '#808080', 'gris sombre': '#404040',
}

export const NOMS_COULEURS = Object.keys(COULEURS)

/** « #ff8000 » devient 0xff8000. */
export const enNombre = (couleur: string) => parseInt(couleur.slice(1), 16)

export const lireCouleur = (nom: string): string => COULEURS[nomDeCouleur(nom)]!

/** Le nom de cette couleur, écrit comme dans la liste. */
export function nomDeCouleur(nom: string): string {
  const cle = sansAccents(nom.trim().toLowerCase())
  if (Object.hasOwn(COULEURS, cle)) return cle
  const proche = nomProche(nom, NOMS_COULEURS)
  throw new ErreurTangara(`la couleur "${nom}" n'existe pas`, proche ? `Tu voulais peut-être écrire "${proche}".` : `Choisis parmi ${NOMS_COULEURS.join(', ')}.`)
}
