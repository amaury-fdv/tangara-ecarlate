import type { Correctif } from '../langage'
import type { Zone } from '../objets/zone'

/** Ce que l'interface demande au moteur. */
export type Demande =
  /** `images` : numéro de la liste d'images à attendre avant de commencer. */
  | { genre: 'executer'; source: string; numero: number; images?: number }
  | { genre: 'commande'; source: string; numero: number; images?: number }
  /** Les images et les sons que le programme peut utiliser. Les numéros vont en montant. */
  | { genre: 'images'; numero: number; images: FichierImage[]; sons?: FichierSon[] }
  /** Réponse à « enregistrerImage ». */
  | { genre: 'imageEnregistree'; numero: number; image: FichierImage | null; probleme: string | null }
  /** Réponse à « micro » quand il commence. `probleme` : le micro ne marche pas, ou l'élève a refusé. */
  | { genre: 'microOuvert'; numero: number; probleme: string | null }
  /** Réponse à « micro » quand il finit, et à « enregistrerSon ». */
  | { genre: 'sonPret'; numero: number; son: FichierSon | null; probleme: string | null }
  /** L'élève ferme le micro, ou le micro ne répond plus : `probleme` le dit. Ce qui est déjà enregistré est gardé. */
  | { genre: 'fermerMicro'; probleme: string | null }
  /** Le programme est fini, mais sa musique continue : l'élève veut le silence. */
  | { genre: 'couperSons' }
  /** Le moteur répond toujours « arrete » : sans réponse, l'interface le remplace. */
  | { genre: 'arreter' }
  | { genre: 'pause' }
  | { genre: 'reprendre' }
  /** Mode construction : le programme et les animations attendent, mais les objets peuvent être placés. */
  | { genre: 'construire'; actif: boolean }
  | { genre: 'placer'; numero: number; objet: number; x: number; y: number; largeur: number | null; hauteur: number | null }
  | { genre: 'effacerEcran' }
  /** Ce qu'on voit du plan de travail, qui peut dépasser l'écran. Sert seulement à prévenir quand un objet ne se voit plus. */
  | { genre: 'vue'; largeur: number; hauteur: number }
  | { genre: 'clic'; objet: number }
  /** Une touche du clavier, avec le nom que l'élève lui donne : « gauche », « espace », « a ». */
  | { genre: 'touche'; touche: string; appuyee: boolean; /** Null ou absente : l'écran du programme. */ fenetre?: number | null }
  /** L'élève a changé le texte d'une ZoneSaisie. `valide` : il a appuyé sur Entrée. */
  | { genre: 'saisie'; objet: number; texte: string; valide: boolean }
  /** Un trait à la souris sur une feuille : des points « x,y » séparés par des espaces, depuis son coin en haut à gauche. */
  | { genre: 'tracer'; objet: number; points: string }
  /** La souris sur un objet qui l'écoute, à cet endroit de l'écran de Tangara. */
  | { genre: 'souris'; objet: number; etape: EtapeSouris; x: number; y: number }
  /** Réponse à « masque » : voir masque.ts. Null si l'image n'a pas pu être lue. */
  | { genre: 'masqueLu'; numero: number; resume: string | null }
  /** Réponse à « photo ». Null si elle n'a pas pu être prise. */
  | { genre: 'photoPrise'; numero: number; pixels: Pixels | null }
  /** Réponse à « choisirFichier ». Null si l'élève a annulé. */
  | { genre: 'fichierChoisi'; numero: number; choix: FichierChoisi | null }
  /** Réponse à « lireProgramme ». */
  | { genre: 'programmeLu'; numero: number; reponse: ReponseProgramme }
  /** Réponse à « lireVideo ». */
  | { genre: 'videoLue'; numero: number; reponse: ReponseVideo }
  /** L'élève ferme une fenêtre ouverte par le programme, ou clique dedans. */
  | { genre: 'fermerFenetre'; fenetre: number }
  | { genre: 'fenetreDevant'; fenetre: number }
  /** Réponse à « arbre ». */
  | { genre: 'arbreFini'; numero: number; reponse: ReponseArbre }
  /** Le bouton choisi dans la petite fenêtre affichée. */
  | { genre: 'repondre'; dialogue: number; choix: number }
  /** L'interface a fini d'afficher la dernière image : le moteur peut en envoyer une autre. */
  | { genre: 'imageAffichee' }

/** Ce que l'élève fait dans l'écran de Tangara. */
export type Geste = Extract<Demande, { genre: 'clic' | 'touche' | 'saisie' | 'tracer' | 'souris' | 'repondre' | 'fermerFenetre' | 'fenetreDevant' }>

/** Le bouton est appuyé, la souris bouge avec le bouton appuyé, le bouton est relâché. */
export type EtapeSouris = 'appui' | 'glisse' | 'fin'

/** Un programme à lancer dans une autre fenêtre. `noms` : ceux du dossier, pour aider l'élève. `contenu` : null s'il n'existe pas ou ne peut pas être lu. */
export interface ReponseProgramme {
  nom: string
  contenu: string | null
  noms: string[]
}

export interface FichierVideo {
  nom: string
  /** Où la lire. Seul ce qui la montre sait ce que c'est. */
  source: string
  largeur: number
  hauteur: number
  /** En millisecondes. */
  duree: number
}

export interface ReponseVideo {
  /** Null si elle n'existe pas ou ne peut pas être lue. */
  video: FichierVideo | null
  /** Les vidéos du dossier, pour aider l'élève. */
  noms: string[]
  /** Dans un .jar : elle n'a pas pu y être rangée. */
  tropLongue?: true
}

/** Une fenêtre ouverte par le programme, avec son propre écran. `x`, `y`, `largeur` et `hauteur` : ce qu'elle en montre, c'est-à-dire son plus grand Cadre, ou tout. */
export interface FenetreOuverte {
  id: number
  titre: string
  x: number
  y: number
  largeur: number
  hauteur: number
  /** Son programme écoute le clavier. */
  clavier: boolean
  scene: Dessin[]
}

export interface FichierImage {
  /** Depuis le dossier du programme : « chateau.png » ou « Images/chateau.png ». */
  nom: string
  /** Où la lire. Seul ce qui affiche l'image sait ce que c'est : un chemin, une adresse, un nom dans le .jar. */
  source: string
  largeur: number
  hauteur: number
  /** Le fichier existe, mais ce n'est pas une image, ou il en manque une partie. */
  abimee?: true
  /** Une photo dont la fin manque : le début s'affiche quand même. */
  coupee?: true
}

/** Les couleurs d'une photo, ligne par ligne : 0xff0000 est rouge. Le .jar les garde de son côté, car il serait trop lent de les copier. */
export type Pixels = Uint32Array | { lire(x: number, y: number): number; contient(couleur: number): boolean }

export interface ZonePhoto {
  x: number
  y: number
  largeur: number
  hauteur: number
}

export interface FichierChoisi {
  /** Depuis le dossier du programme s'il est dedans, sinon le chemin entier. Toujours avec des « / ». */
  nom: string
  /** Remplis si ce fichier existe et que Tangara peut le montrer ou le faire écouter. */
  image: FichierImage | null
  son: FichierSon | null
  /** Pour enregistrer : les fichiers qui portent déjà ce nom, avec une fin en plus. */
  existants: string[]
}

/** Un fichier .nod à lire, ou à écrire à côté du programme. */
export interface DemandeArbre {
  nom: string
  /** Null pour lire. Sans `remplacer`, un fichier qui existe n'est pas touché. */
  ecrire: { contenu: string; remplacer: boolean } | null
}

export interface ReponseArbre {
  /** Null s'il n'y a pas ce fichier, ou après une écriture. */
  contenu: string | null
  /** Rien n'est écrit : ce fichier existe déjà. */
  existe: boolean
  /** Les fichiers .nod du dossier. */
  noms: string[]
  /** Pourquoi le fichier n'est pas enregistré. */
  probleme: string | null
  /** Écrit par l'ancien Tangara, d'une façon que seul Java comprend. */
  ancien?: true
}

/** En millions d'octets. */
export const SON_MAX_MO = 100
export const CONSEIL_SON_TROP_GROS = `Tangara accepte ${SON_MAX_MO} Mo au maximum. Garde seulement une partie du son avec un logiciel de son, ou choisis un autre fichier.`

export interface FichierSon {
  /** Depuis le dossier du programme : « miaou.wav » ou « Sons/miaou.wav ». Vide si le son vient du micro. */
  nom: string
  /** Où le lire. Seul ce qui fait écouter le son sait ce que c'est. */
  source: string
  /** En millisecondes. */
  duree: number
  /** Le fichier existe, mais Tangara ne sait pas le lire. */
  abimee?: true
  /** Plus de SON_MAX_MO : il n'est jamais lu en entier. */
  tropGros?: true
}

/** Un son qui doit s'entendre en ce moment. */
export interface LectureSon {
  /** Change à chaque fois que le son recommence. */
  numero: number
  source: string
  /** Où il en est, et où il s'arrête, en millisecondes depuis le début du fichier. */
  depuis: number
  fin: number
  /** 1 est le volume normal, 0 ne s'entend pas. */
  volume: number
}

/** Une partie d'un son, à écrire dans un fichier. */
export interface SonAEnregistrer {
  nom: string
  source: string
  debut: number
  fin: number
}

/** Une feuille à transformer en fichier. */
export interface DessinAEnregistrer {
  nom: string
  largeur: number
  hauteur: number
  gestes: string[]
}

/** Une petite fenêtre au milieu de l'écran, qui attend une réponse. */
export interface Dialogue {
  /** La fenêtre qui pose la question. Null ou absente : l'écran du programme. */
  fenetre?: number | null
  id: number
  texte: string
  boutons: string[]
}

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
  /** La ligne fautive, et l'endroit de la faute dans cette ligne. */
  extrait: { texte: string; debut: number; fin: number }
}

export interface MessageConsole {
  /** « message » : écrit par le programme. « commande » : lancée par un objet comme Minuteur. « reponse » : valeur d'une commande essayée. */
  genre: 'message' | 'erreur' | 'info' | 'avertissement' | 'commande' | 'reponse'
  texte: string
  /** Ce que l'élève peut faire. */
  aide?: string
  /** Ligne du programme (à partir de 1), si elle est connue. */
  ligne?: number | null
  /** Pour une erreur : ses détails. */
  erreur?: ErreurAffichee
  /** Où se trouve l'erreur, si elle peut être corrigée à cet endroit. */
  dans?: 'programme' | 'commande' | null
  /** Numéro de la commande essayée qui a donné ce message. Absent pour le programme et ses évènements. */
  essai?: number
}

/** Dessin d'un objet, prêt à être affiché. Les positions sont en pixels de l'écran Tangara. */
export type Dessin = { id: number; nom: string | null; /** Le modèle de l'objet, comme « Personnage ». */ classe: string; x: number; y: number; largeur: number; hauteur: number } & (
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
  /** `moment` : où elle en était quand ce dessin a été fait, en millisecondes. Ensuite, l'interface la fait avancer seule, à cette vitesse, si `marche` est vrai. */
  | { genre: 'video'; video: FichierVideo | null; moment: number; vitesse: number; marche: boolean; boucle: boolean }
  | { genre: 'texte'; texte: string; tailleTexte: number; couleur: string; /** Place prévue pour le texte entier. */ largeurTexte: number; rogne: boolean; main: boolean }
  | { genre: 'figure'; couleur: string; /** Null pour un ovale, sinon les coins, de 0 à 1 dans la largeur et la hauteur. */ coins: [number, number][] | null }
  /** `version` change quand le programme écrit dans la case : l'interface remplace alors ce que l'élève tapait. */
  | { genre: 'saisie'; texte: string; version: number }
  /** Ce qui dépasse de la largeur et de la hauteur est caché. La couleur remplace l'image. */
  | { genre: 'image'; fichier: FichierImage | null; couleur: string | null; /** De 0 (visible) à 100. */ transparence: number; couleurTransparente: string | null; encadre: boolean
      /** Montre en rouge les endroits qui ne sont pas transparents. */
      masque: boolean
      /** Contour rouge, depuis le coin de l'objet. */
      zone: Zone | null
      /** Ce que la souris peut faire : cliquer, ou prendre l'objet pour le déplacer. */
      souris: 'clic' | 'prise' | null
      /** Une croix rouge, depuis le coin de l'objet. */
      repere?: { x: number; y: number }
    }
  /** Une feuille. Chaque geste vaut « outil|couleur|points », « image|source » ou « effacer ». */
  | { genre: 'dessin'; outil: string; couleur: string; gestes: string[] }
  /** Des textes en lignes et en colonnes, sur fond blanc. Si la hauteur ne suffit pas, la molette fait défiler les lignes et les titres restent en haut. */
  | { genre: 'tableau'; titres: string[] | null; lignes: string[][]; /** La largeur de chacune. */ colonnes: number[]; hauteurLigne: number; tailleTexte: number; couleur: string; /** La couleur des traits, ou null. */ grille: string | null; rogne: boolean }
  /** Une liste de couleurs. Le choix de l'élève revient comme le texte d'une saisie. */
  | { genre: 'couleurs'; choisie: string; couleurs: { nom: string; couleur: string }[] }
  /** La forme d'un son. `zoom` : le nombre de pixels pour une seconde. `curseur` et `lecture` : en pixels depuis la gauche. */
  | { genre: 'onde'; son: { source: string; debut: number; fin: number } | null; zoom: number; curseur: number | null; lecture: number | null }
  /** Des traits (des points « x,y » séparés par des espaces) et des ronds, depuis le coin de l'objet. */
  | { genre: 'courbe'; axes: boolean; rayon: number; traits: { couleur: string; points: string }[]; ronds: { x: number; y: number; couleur: string }[] }
  | { genre: 'bouton'; image: FichierImage | null; texte: string; tailleTexte: number; couleur: string | null; actif: boolean }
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
      dialogue: Dialogue | null
      /** Vrai si le programme écoute le clavier. */
      clavier: boolean
      /** Null si rien n'a bougé depuis la dernière image. */
      scene: Dessin[] | null
      /** Change en même temps que `scene`. La dernière est devant. Absente s'il n'y en a pas. */
      fenetres?: FenetreOuverte[]
      /**
       * Tous les sons qui doivent s'entendre : les autres se taisent, ceux qui sont déjà commencés continuent.
       * Null si rien n'a changé.
       */
      sons: LectureSon[] | null
    }
  | { genre: 'arrete' }
  /** Le programme s'est arrêté lui-même avec tangara.quitter(). */
  | { genre: 'quitter' }
  /** Demande où une image est transparente, une fois cette couleur enlevée. */
  | { genre: 'masque'; numero: number; image: FichierImage; couleur: string | null }
  | { genre: 'enregistrerImage'; numero: number; dessin: DessinAEnregistrer }
  /** Une copie d'un morceau de cette scène, comme elle se voit à l'écran. Ce qui est hors de l'écran est noir. */
  | { genre: 'photo'; numero: number; zone: ZonePhoto; scene: Dessin[] }
  /** Un objet va montrer cette photo : elle devient une image, avec cette source. */
  | { genre: 'garderPhoto'; source: string; largeur: number; hauteur: number; pixels: Pixels }
  /** Ouvre la fenêtre de l'ordinateur pour ouvrir ou enregistrer un fichier. */
  | { genre: 'choisirFichier'; numero: number; enregistrer: boolean }
  | { genre: 'arbre'; numero: number; demande: DemandeArbre }
  /** Lit un autre programme du dossier. */
  | { genre: 'lireProgramme'; numero: number; nom: string }
  /** Trouve une vidéo du dossier, et la mesure. */
  | { genre: 'lireVideo'; numero: number; nom: string }
  | { genre: 'enregistrerSon'; numero: number; son: SonAEnregistrer }
  /** Un seul enregistrement à la fois. « abandonner » n'attend pas de réponse. */
  | { genre: 'micro'; numero: number; etape: 'commencer' | 'finir' | 'abandonner' }
  | { genre: 'finProgramme'; numero: number; erreur: ErreurAffichee | null }
  | { genre: 'finCommande'; numero: number; erreur: ErreurAffichee | null }

/** L'écran a cette taille sur tous les ordinateurs : un programme y donne le même résultat. */
export const LARGEUR_ECRAN = 640
export const HAUTEUR_ECRAN = 480

/** Un Cadre qui dépasse agrandit l'écran, pour qu'on voie tout ce que montrera le programme exporté. */
export function etendue(cadres: Iterable<{ x: number; y: number; largeur: number; hauteur: number }>): { largeur: number; hauteur: number } {
  let [largeur, hauteur] = [LARGEUR_ECRAN, HAUTEUR_ECRAN]
  for (const c of cadres) {
    largeur = Math.max(largeur, Math.ceil(c.x + c.largeur))
    hauteur = Math.max(hauteur, Math.ceil(c.y + c.hauteur))
  }
  return { largeur, hauteur }
}
