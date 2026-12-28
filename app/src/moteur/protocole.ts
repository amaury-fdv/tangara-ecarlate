import type { Correctif } from '../langage'

/** Ce que l'interface demande au moteur. */
export type Demande =
  | { genre: 'executer'; source: string; numero: number }
  | { genre: 'commande'; source: string; numero: number }
  /** Le moteur répond toujours « arrete » : sans réponse, l'interface le remplace. */
  | { genre: 'arreter' }
  | { genre: 'pause' }
  | { genre: 'reprendre' }
  /** Mode construction : le programme et les animations attendent, mais les objets peuvent être placés. */
  | { genre: 'construire'; actif: boolean }
  | { genre: 'placer'; numero: number; objet: number; x: number; y: number; largeur: number | null; hauteur: number | null }
  | { genre: 'effacerEcran' }
  | { genre: 'clic'; objet: number }
  /** L'interface a fini d'afficher la dernière image : le moteur peut en envoyer une autre. */
  | { genre: 'imageAffichee' }

export type EtatMoteur = 'repos' | 'encours' | 'pause'

export interface ErreurAffichee {
  titre: string
  aide: string
  /** Ligne à partir de 1. */
  ligne: number
  debut: number
  fin: number
  correctif: Correctif | null
  /** Le modèle d'objet mal utilisé, pour proposer sa fiche. */
  objet: string | null
}

export interface MessageConsole {
  genre: 'message' | 'erreur' | 'info'
  texte: string
}

/** Dessin d'un objet, prêt à être affiché. Les positions sont en pixels de l'écran Tangara. */
export type Dessin = { id: number; nom: string | null; x: number; y: number; largeur: number; hauteur: number } & (
  | {
      genre: 'personnage'
      modele: string
      margeGauche: number
      margeHaut: number
      /** Cache ce qui dépasse de la largeur et de la hauteur. */
      rogne: boolean
      brasGauche: number
      brasDroit: number
      queue: number
      torse: number
    }
  | { genre: 'cadre'; couleur: string | null }
  | { genre: 'texte'; texte: string; tailleTexte: number; couleur: string; /** Place prévue pour le texte entier. */ largeurTexte: number; rogne: boolean; main: boolean }
  | { genre: 'bouton'; texte: string; tailleTexte: number; couleur: string | null; actif: boolean }
)

/** Ce que le moteur annonce à l'interface. */
export type Annonce =
  | {
      genre: 'image'
      /** Numéro du dernier programme lancé : l'interface ignore les images d'un programme précédent. */
      programme: number
      /** Numéro du dernier « placer » reçu : une image plus ancienne ferait reculer l'objet que l'élève déplace. */
      placement: number
      etat: EtatMoteur
      messages: MessageConsole[]
      /** Ligne où le programme attend (à partir de 1), pour la montrer dans l'éditeur. */
      ligne: number | null
      /** Titre choisi par le programme, ou null. */
      titre: string | null
      /** Null si rien n'a bougé depuis la dernière image. */
      scene: Dessin[] | null
    }
  | { genre: 'arrete' }
  | { genre: 'finProgramme'; numero: number; erreur: ErreurAffichee | null }
  | { genre: 'finCommande'; numero: number; erreur: ErreurAffichee | null }

/** L'écran a toujours cette taille : un programme donne le même résultat sur tous les ordinateurs. */
export const LARGEUR_ECRAN = 640
export const HAUTEUR_ECRAN = 480
