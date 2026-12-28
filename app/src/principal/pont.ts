import type { FichierChoisi, FichierImage, FichierSon, ReponseArbre, ReponseProgramme } from '../moteur/protocole'
import type { Reglages } from './reglages'
import type { Wav } from './wav'

/** Tout ce que l'interface peut demander à l'ordinateur. Rien d'autre n'est accessible depuis la page. */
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
  /** Les images qu'un programme de ce dossier peut utiliser. */
  images(dossier: string): Promise<FichierImage[]>
  sons(dossier: string): Promise<FichierSon[]>
  lireSon(chemin: string): Promise<Reponse<Wav>>
  /** `adresse` : l'image elle-même, dans une adresse « data: ». Sans `remplacer`, une image déjà là est gardée. */
  enregistrerImage(dossier: string, nom: string, adresse: string, remplacer: boolean): Promise<Reponse<FichierImage>>
  enregistrerSon(dossier: string, nom: string, wav: Wav, remplacer: boolean): Promise<Reponse<FichierSon>>
  /** Un programme de ce dossier, à lancer dans une Fenêtre. */
  lireAutreProgramme(dossier: string, nom: string): Promise<Reponse<ReponseProgramme>>
  /** Les fichiers .nod, qui gardent les arbres des objets NoeudTexte et NoeudTableau. */
  lireArbre(dossier: string, nom: string): Promise<Reponse<ReponseArbre>>
  ecrireArbre(dossier: string, nom: string, contenu: string, remplacer: boolean): Promise<Reponse<ReponseArbre>>
  /** Avec `creer`, n'écrase jamais un fichier existant : un autre nom est choisi si besoin. */
  enregistrer(chemin: string, contenu: string, creer: boolean): Promise<Reponse<Fiche>>
  enregistrerSous(nom: string, contenu: string): Promise<Reponse<Fiche> | null>
  /** Fabrique une petite application Java qui lance ce programme. Null si l'élève a annulé. */
  exporter(nom: string, contenu: string, dossier: string): Promise<Reponse<Fiche & { laisses: string[] }> | null>
  renommer(chemin: string, nom: string, surDisque: boolean): Promise<Reponse<Fiche>>
  copier(texte: string): Promise<void>
  montrerDossier(): Promise<void>
  garderSession(session: Session): Promise<void>
  /** L'interface est affichée et prend les touches : la fenêtre peut apparaître. */
  pret(): void
  pleinEcran(actif: boolean): void
  quitter(): void
  surPleinEcran(suite: (actif: boolean) => void): void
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
  /** Adresse « data: », la seule que la page a le droit d'afficher. */
  source: string
}

/** Images montrées dans l'explorateur, avec leur type pour l'affichage. */
export const IMAGES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.bmp': 'image/bmp', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
export const estImage = (nom: string) => Object.hasOwn(IMAGES, /\.[^.]*$/.exec(nom)?.[0].toLowerCase() ?? '')

export const estSon = (nom: string) => /\.wav$/i.test(nom)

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
