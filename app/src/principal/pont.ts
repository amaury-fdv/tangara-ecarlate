import type { LigneTrouvee } from './chercher'
import type { FichierChoisi, FichierImage, FichierSon, ReponseArbre, ReponseProgramme } from '../moteur/protocole'
import type { Reglages } from './reglages'
import type { Wav } from './wav'

/** Tout ce que l'interface peut demander à l'ordinateur. Rien d'autre n'est accessible depuis la page. */
/** Un programme qui contient le texte cherché. `nom` : avec ses dossiers. */
export interface ProgrammeTrouve {
  nom: string
  chemin: string
  lignes: LigneTrouvee[]
}

export interface Pont {
  demarrer(): Promise<Demarrage>
  /** Lit le dossier ouvert. Les dossiers dépliés sont toujours lus, même dans un très grand dossier. */
  explorer(deplies: string[]): Promise<Exploration>
  /** Montre la fenêtre de choix du système. Faux si l'élève a annulé. */
  choisirDossier(): Promise<boolean>
  /** Ouvre la fenêtre du système pour un BoutonFichier. Null si l'élève a annulé. */
  choisirFichier(dossier: string | null, enregistrer: boolean): Promise<FichierChoisi | null>
  creerDossier(dans: string, nom: string): Promise<Reponse<Fiche>>
  /** Crée un programme vide. Refuse un nom déjà pris. */
  creerFichier(dans: string, nom: string): Promise<Reponse<Fiche>>
  /** Trouve un nom de fichier libre, sans rien écrire. */
  proposer(dans: string, nom: string, pris: string[]): Promise<Fiche>
  lire(chemin: string): Promise<Reponse<Fichier>>
  /** Donne une image ou un son prêt à être montré dans la page. */
  lireMedia(chemin: string): Promise<Reponse<Media>>
  /** Les images qu'un programme de ce dossier peut utiliser : les siennes, puis celles du reste du projet. */
  images(dossier: string): Promise<FichierImage[]>
  sons(dossier: string): Promise<FichierSon[]>
  /** Comment un programme de ce dossier doit écrire le nom de ce fichier. Null s'il n'est pas dans le même projet. */
  nommer(dossier: string, chemin: string): Promise<string | null>
  lireSon(chemin: string): Promise<Reponse<Wav>>
  /** `adresse` : l'image elle-même, dans une adresse « data: ». Sans `remplacer`, une image déjà là est gardée. */
  enregistrerImage(dossier: string, nom: string, adresse: string, remplacer: boolean): Promise<Reponse<FichierImage>>
  enregistrerSon(dossier: string, nom: string, wav: Wav, remplacer: boolean): Promise<Reponse<FichierSon>>
  /** Une vidéo de ce dossier. */
  trouverVideo(dossier: string, nom: string): Promise<Reponse<VideoTrouvee>>
  /** Copie la vidéo d'une démo. Une vidéo déjà là est gardée. */
  copierVideo(dossier: string, nom: string, octets: Uint8Array): Promise<Reponse<Fiche>>
  /** Un autre programme du projet. `chemin` : où il est, s'il peut être lu. */
  lireAutreProgramme(dossier: string, nom: string): Promise<Reponse<ReponseProgramme & { chemin: string | null }>>
  /** Les fichiers .nod, qui gardent les arbres des objets NoeudTexte et NoeudTableau. */
  lireArbre(dossier: string, nom: string): Promise<Reponse<ReponseArbre>>
  ecrireArbre(dossier: string, nom: string, contenu: string, remplacer: boolean): Promise<Reponse<ReponseArbre>>
  /** Avec `creer`, n'écrase jamais un fichier existant : un autre nom est choisi si besoin. */
  enregistrer(chemin: string, contenu: string, creer: boolean): Promise<Reponse<Fiche>>
  enregistrerSous(dossier: string, nom: string, contenu: string): Promise<Reponse<Fiche> | null>
  /** Demande où ranger le .jar. Faux si l'élève a annulé. */
  choisirJar(dossier: string, nom: string): Promise<boolean>
  /** Les vidéos que ce programme montre : seule la page sait les lire, elle les prépare pour le .jar. */
  videosDemandees(dossier: string, contenu: string): Promise<{ nom: string; source: string }[]>
  /** Fabrique, à l'endroit choisi avec choisirJar, une petite application Java qui lance ce programme. `laissees` : les vidéos trop longues. */
  exporter(contenu: string, dossier: string, videos: VideoPourJar[], laissees: string[]): Promise<Reponse<Fiche & { laisses: string[] }>>
  renommer(chemin: string, nom: string, surDisque: boolean): Promise<Reponse<Fiche>>
  /**
   * Les lignes des programmes du dossier ouvert qui contiennent ce texte. Pas dans `ouverts` : la page a leur dernier texte.
   * Null si le dossier est trop grand pour être lu en entier.
   */
  chercher(texte: string, ouverts: string[]): Promise<ProgrammeTrouve[] | null>
  /** Range un fichier du dossier ouvert dans un autre de ses dossiers. */
  deplacer(chemin: string, dans: string): Promise<Reponse<Fiche>>
  copier(texte: string): Promise<void>
  montrerDossier(): Promise<void>
  garderSession(session: Session): Promise<void>
  /** Agrandit la page, et donne aux boutons de la fenêtre les couleurs du thème et la hauteur de la barre. */
  habiller(theme: Reglages['theme'], zoom: Reglages['zoom']): void
  /** L'interface est affichée et prend les touches : la fenêtre peut apparaître. */
  pret(): void
  quitter(): void
  /** L'élève a choisi une ligne dans les menus du Mac. */
  surMenu(suite: (cle: string) => void): void
  surFichier(suite: (chemin: string) => void): void
  /** Tangara va se fermer : l'interface enregistre tout, puis la promesse se termine. */
  surFermeture(suite: () => Promise<void>): void
}

export interface Fiche {
  chemin: string
  nom: string
  /** Chemin du dossier qui le contient. */
  dossier: string
}

export interface Dossier extends Fiche {
  dossiers: Dossier[]
  fichiers: Fiche[]
  /** Faux si le contenu n'a pas été lu : il le sera quand l'élève dépliera ce dossier. */
  lu: boolean
}

export interface Exploration {
  racine: Dossier
  probleme: string | null
}

export interface Fichier extends Fiche {
  contenu: string
}

export interface Media extends Fiche {
  /** Adresse « data: », ou une adresse de Tangara pour une vidéo. */
  source: string
}

/** Images montrées dans l'explorateur, avec leur type pour l'affichage. */
export const IMAGES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.bmp': 'image/bmp', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
export const estImage = (nom: string) => Object.hasOwn(IMAGES, /\.[^.]*$/.exec(nom)?.[0].toLowerCase() ?? '')

export const estSon = (nom: string) => /\.wav$/i.test(nom)

export const VIDEOS: Record<string, string> = { '.mov': 'video/mp4', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm' }
export const estVideo = (nom: string) => Object.hasOwn(VIDEOS, /\.[^.]*$/.exec(nom)?.[0].toLowerCase() ?? '')

/** `source` : l'adresse à lire, ou null si elle n'existe pas. */
export interface VideoTrouvee {
  nom: string
  source: string | null
  noms: string[]
}

/** Toutes les vidéos d'un .jar, ensemble, en secondes. Une minute pèse environ 40 Mo. */
export const FILM_MAX_S = 120

/** Une vidéo devenue une suite de photos, l'une derrière l'autre dans `images`. */
export interface VideoPourJar {
  nom: string
  largeur: number
  hauteur: number
  duree: number
  imagesParSeconde: number
  /** Le nombre d'octets de chaque photo. */
  tailles: number[]
  images: Uint8Array
  /** Un fichier .wav. */
  son: Uint8Array | null
}

export type Reponse<T> = { ok: true; valeur: T } | { ok: false; message: string }

/** « simplifie » : l'écran en grand, la console et les commandes. « avance » : tout. */
export type Mode = 'simplifie' | 'avance'

export interface Disposition {
  mode: Mode
  /** Largeurs choisies en pixels, ou null pour celles de départ. */
  cote: number | null
  ecran: number | null
  /** L'écran est rangé dans la colonne de droite. */
  range: boolean
}

export interface Session {
  reglages: Reglages
  disposition: Disposition
  /** `brouillon` garde le texte qui n'a pas pu être écrit dans son fichier. */
  ouverts: { chemin: string; brouillon: string | null; surDisque: boolean }[]
  actif: string | null
  /** Dossier ouvert dans l'explorateur. Null : le dossier habituel. */
  dossier: string | null
  deplies: string[]
  recents: string[]
  etapesFaites: number[]
}

export interface Demarrage {
  session: Session
  /** Programmes à rouvrir, déjà lus. */
  fichiers: (Fichier & { surDisque: boolean; modifie: boolean })[]
  /** Programme sur lequel l'élève a cliqué deux fois pour lancer Tangara. */
  demande: string | null
  mac: boolean
  /** Vrai si le dossier de la dernière fois n'existe plus. */
  dossierPerdu: boolean
  /** Vrai si l'interface vient d'être relancée après une panne. */
  apresPanne: boolean
}

export const DISPOSITION_DEPART: Disposition = { mode: 'simplifie', cote: null, ecran: null, range: false }
