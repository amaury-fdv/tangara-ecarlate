/** Tout ce que l'interface peut demander à l'ordinateur. Rien d'autre n'est accessible depuis la page. */
export interface Pont {
  demarrer(): Promise<Demarrage>
  lister(): Promise<Fiche[]>
  /** Trouve un nom de fichier libre, sans rien écrire. */
  proposer(nom: string, pris: string[]): Promise<Fiche>
  choisir(): Promise<Fichier | null>
  lire(chemin: string): Promise<Reponse<Fichier>>
  /** Avec `creer`, n'écrase jamais un fichier existant : un autre nom est choisi si besoin. */
  enregistrer(chemin: string, contenu: string, creer: boolean): Promise<Reponse<Fiche>>
  enregistrerSous(nom: string, contenu: string): Promise<Reponse<Fiche> | null>
  renommer(chemin: string, nom: string, surDisque: boolean): Promise<Reponse<Fiche>>
  montrerDossier(): Promise<void>
  garderSession(session: Session): Promise<void>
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
}

export interface Fichier extends Fiche {
  contenu: string
}

export type Reponse<T> = { ok: true; valeur: T } | { ok: false; message: string }

export interface Reglages {
  theme: 'sombre' | 'clair'
  taille: number
  numeros: boolean
  aide: boolean
  rouvrir: boolean
}

export interface Session {
  reglages: Reglages
  /** `brouillon` garde le texte qui n'a pas pu être écrit dans son fichier. */
  ouverts: { chemin: string; brouillon: string | null; surDisque: boolean }[]
  actif: string | null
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
  /** Vrai si l'interface vient d'être relancée après une panne. */
  apresPanne: boolean
}

export const REGLAGES_DEPART: Reglages = { theme: 'sombre', taille: 16, numeros: true, aide: true, rouvrir: true }
