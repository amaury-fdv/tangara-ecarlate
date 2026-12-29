import type { Etat } from './application'

/**
 * La place de chaque carte de la fenêtre, calculée ici et non par la page. Le même élément passe donc d'un mode à l'autre
 * en glissant, et l'éditeur connaît tout de suite sa taille finale : il ne se redessine pas à chaque image du mouvement.
 */
export interface Place {
  x: number
  y: number
  l: number
  h: number
  cachee?: boolean
}

export interface Disposition {
  /** La barre d'activité et la colonne de gauche. */
  gauche: Place
  /** Largeur de la colonne ouverte. Fermée, elle garde sa largeur pendant qu'elle disparaît. */
  colonne: number
  editeur: Place
  ecran: Place
  /** Ce qui reste de l'écran rangé. */
  rail: Place
  panneau: Place
  atelier: Place
  /** Jusqu'où chaque bord peut être tiré. */
  max: { cote: number; ecran: number; bas: number }
}

export const HAUTEUR_TITRE = 38
export const HAUTEUR_PIED = 24
export const HAUTEUR_TETE = 35
/** Entre deux cartes. */
const ECART = 4
const ACTIVITES = 44
const RAIL = 34
const ATELIER = 292
export const LARGEURS = { cote: { min: 190, max: 520 }, ecran: { min: 280, max: 1000 } }
export const HAUTEUR_BAS_MIN = 130

const borne = (min: number, valeur: number, max: number) => Math.round(Math.max(min, Math.min(Math.max(min, max), valeur)))

type Choix = Pick<Etat, 'construction' | 'largeurCote' | 'largeurEcran' | 'ecranRange' | 'tailleBas' | 'hauteurBas'> & { largeur: number; hauteur: number; simple: boolean; surProgramme: boolean; ouverte: boolean }

export function disposer(c: Choix): Disposition {
  const { largeur: L, simple } = c
  const y = HAUTEUR_TITRE
  const h = c.hauteur - HAUTEUR_TITRE - HAUTEUR_PIED
  // Le programme doit toujours se voir : l'éditeur garde au moins cette place.
  const editeurMin = L < 1000 ? 230 : 330
  const libre = L - 3 * ECART - ACTIVITES
  const ecranVoulu = c.surProgramme && !c.ecranRange
  const { cote, ecran } = LARGEURS

  const colonne = borne(cote.min, c.largeurCote ?? 248, Math.min(cote.max, libre - editeurMin - (ecranVoulu ? ecran.min + ECART : 0)))
  const ouverte = c.ouverte ? colonne : 0
  const largeurEcran = borne(ecran.min, c.largeurEcran ?? Math.min(500, L * 0.335), Math.min(ecran.max, libre - ouverte - editeurMin - ECART))

  const panneauVisible = simple || c.surProgramme
  const basMax = Math.round(h * 0.78)
  const bas = c.tailleBas === 'replie' ? HAUTEUR_TETE : c.tailleBas === 'grand' ? basMax
    : borne(HAUTEUR_BAS_MIN, c.hauteurBas ?? (simple ? borne(170, h * 0.27, 290) : borne(170, h * 0.36, 310)), basMax)
  const hautes = h - (panneauVisible ? bas + ECART : 0)

  const x = ECART + ACTIVITES + ouverte + ECART
  const droite = L - x - ECART
  const atelier = c.construction ? ATELIER + ECART : 0
  return {
    gauche: { x: simple ? -(ACTIVITES + ouverte + 14) : ECART, y, l: ACTIVITES + ouverte, h, cachee: simple },
    colonne,
    editeur: { x, y, l: droite - (ecranVoulu ? largeurEcran + ECART : c.surProgramme ? RAIL + ECART : 0), h: hautes, cachee: simple },
    ecran: simple ? { x: ECART, y, l: L - 2 * ECART - atelier, h: hautes } : { x: ecranVoulu ? L - ECART - largeurEcran : L + 8, y, l: largeurEcran, h: hautes, cachee: !ecranVoulu },
    rail: { x: simple || !c.surProgramme || !c.ecranRange ? L + 8 : L - ECART - RAIL, y, l: RAIL, h: hautes, cachee: simple || !c.surProgramme || !c.ecranRange },
    panneau: { x: simple ? ECART : x, y: panneauVisible ? y + h - bas : c.hauteur + 6, l: simple ? L - 2 * ECART : droite, h: bas, cachee: !panneauVisible },
    atelier: { x: c.construction ? L - ECART - ATELIER : L + 8, y, l: ATELIER, h: hautes, cachee: !c.construction },
    max: {
      cote: Math.min(cote.max, libre - editeurMin - (ecranVoulu ? largeurEcran + ECART : 0)),
      ecran: Math.min(ecran.max, libre - ouverte - editeurMin - ECART),
      bas: basMax,
    },
  }
}
