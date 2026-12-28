import { ErreurTangara, type Objet } from '../langage'
import { etendue, type DemandeArbre, type Dessin, type DessinAEnregistrer, type Dialogue, type EtapeSouris, type FichierChoisi, type FichierImage, type FichierSon, type Pixels, type ReponseArbre, type SonAEnregistrer, type ZonePhoto } from '../moteur/protocole'
import type { Cadre } from './cadre'
import { Ecoutes } from './ecoutes'
import { Masque } from './masque'

/** Un objet visible à l'écran. */
export interface ObjetVisible extends Objet {
  readonly id: number
  visible: boolean
  dessiner(): Dessin
  /** Avance l'animation d'un pas (dix fois par seconde). Renvoie vrai si le dessin a changé. */
  animer?(): boolean
  /** Commandes à lancer quand on clique sur l'objet. */
  clic?(): string[]
  /** L'élève a écrit dans l'objet. */
  saisir?(texte: string, valide: boolean): void
  /** L'élève a dessiné sur l'objet. */
  tracer?(points: string): void
  /** Un pas de mouvement, vingt fois par seconde, tant que `enMarche` répond vrai. */
  bouger?(): void
  enMarche?(): boolean
  /** Appelée vingt fois par seconde, une fois que tous les autres ont bougé. */
  suivre?(): void
  /** L'élève a arrêté le programme. */
  immobiliser?(): void
  souris?(etape: EtapeSouris, x: number, y: number): void
}

/** Un objet qui agit de lui-même à un moment choisi, comme Minuteur. */
export interface Minuterie {
  /** Dans le temps du monde, ou null si elle est arrêtée. */
  reveil: number | null
  sonner(): void
}

/** Une petite fenêtre qui attend une réponse. */
export interface FenetreMonde extends Dialogue {
  repondre(choix: number): void
}

export interface Clavier {
  appuyer(touche: string): void
  relacher(touche: string): void
}

const OBJETS_MAX = 500
const MINUTERIES_MAX = 200
const PHOTOS_MAX = 200

/** Ce que le moteur fait pour les objets. */
export interface Services {
  ecrire(texte: string): void
  /** Le programme continue, mais quelque chose risque de surprendre l'élève. */
  avertir(texte: string, aide: string): void
  reinitialiser(): void
  /** Lance des commandes, par exemple celles d'un minuteur. `afficher` les écrit aussi pour l'élève. `avant` est appelée juste avant la première. */
  lancer(commandes: string[], afficher: boolean, avant?: () => void): void
  /** Lance ces commandes l'une après l'autre. Renvoie de quoi savoir si elles sont toutes finies. */
  enchainer(commandes: string[]): () => boolean
  /** Écrit une feuille dans un fichier. `suite` est appelée même si cela n'a pas marché. */
  enregistrer(dessin: DessinAEnregistrer, suite: () => void): void
  /** Nom donné par l'élève à cet objet. */
  nomDe(objet: Objet): string | null
  lireMasque(image: FichierImage, couleur: string | null, suite: (resume: string | null) => void): void
  /** Ces trois suites sont appelées même si cela n'a pas marché : l'élève a alors déjà reçu l'explication. */
  enregistrerSon(son: SonAEnregistrer, suite: (fichier: FichierSon | null) => void): void
  photographier(zone: ZonePhoto, suite: (pixels: Pixels | null) => void): void
  garderPhoto(nom: string, largeur: number, hauteur: number, pixels: Pixels): FichierImage
  choisirFichier(enregistrer: boolean, suite: (choix: FichierChoisi | null) => void): void
  /** Lit ou écrit un fichier .nod. */
  fichierArbre(demande: DemandeArbre, suite: (reponse: ReponseArbre) => void): void
  ouvrirMicro(suite: (ouvert: boolean) => void): void
  /** Sans suite, ce qui a été enregistré est oublié. */
  fermerMicro(suite: ((fichier: FichierSon | null) => void) | null): void
}

/** Un objet qui se sert du micro. */
export interface Enregistreur extends Objet {
  /** Ferme le micro et garde ce qu'il a entendu. */
  finir(): void
}

/** Tout ce qui se trouve à l'écran, et ce que les objets peuvent demander au moteur. */
export class Monde {
  private readonly objets = new Map<number, ObjetVisible>()
  private prochain = 1
  /** Vrai si l'écran doit être redessiné. */
  change = true
  /** Vrai après tangara.pause() : les objets ne bougent plus. */
  fige = false
  /** Titre choisi avec tangara.définirTitre. */
  titre: string | null = null
  /** Temps passé en millisecondes, sans compter les pauses. */
  temps = 0
  readonly claviers = new Set<Clavier>()
  /** Les images du dossier du programme. */
  images: FichierImage[] = []
  sons: FichierSon[] = []
  /** Les photos et les fichiers choisis avec un BoutonFichier : ils ne sont pas dans la liste du dossier. */
  readonly imagesEnPlus = new Map<string, FichierImage>()
  readonly sonsEnPlus = new Map<string, FichierSon>()
  /** Les endroits choisis pour enregistrer, et les fichiers qui portent déjà ce nom avec une fin en plus. */
  readonly endroits = new Map<string, string[]>()
  private photos = 0
  /** Les fichiers .nod que ce programme a lus ou écrits. */
  readonly arbres = new Set<string>()
  readonly ecoutes = new Ecoutes()
  /** L'objet qui enregistre, ou null si le micro est fermé. */
  micro: Enregistreur | null = null
  /** Les cadres du programme, visibles ou non. */
  readonly cadres = new Set<Cadre>()
  /** Ce que l'élève voit du plan de travail. */
  vue = { largeur: 0, hauteur: 0 }
  private readonly minuteries = new Set<Minuterie>()
  private fenetres: FenetreMonde[] = []
  /** Null tant que la réponse n'est pas arrivée. */
  private readonly masques = new Map<string, Masque | null>()
  private paire = false
  readonly ecrire: Services['ecrire']
  readonly avertir: Services['avertir']
  readonly reinitialiser: Services['reinitialiser']
  readonly lancer: Services['lancer']
  readonly enchainer: Services['enchainer']
  readonly enregistrer: Services['enregistrer']
  readonly nomDe: Services['nomDe']
  private readonly lireMasque: Services['lireMasque']
  readonly enregistrerSon: Services['enregistrerSon']
  readonly photographier: Services['photographier']
  private readonly garder: Services['garderPhoto']
  private readonly choisir: Services['choisirFichier']
  readonly fichierArbre: Services['fichierArbre']
  readonly ouvrirMicro: Services['ouvrirMicro']
  readonly fermerMicro: Services['fermerMicro']

  constructor(services: Services) {
    this.ecrire = services.ecrire
    this.avertir = services.avertir
    this.reinitialiser = services.reinitialiser
    this.lancer = services.lancer
    this.enchainer = services.enchainer
    this.enregistrer = services.enregistrer
    this.nomDe = services.nomDe
    this.lireMasque = services.lireMasque
    this.enregistrerSon = services.enregistrerSon
    this.photographier = services.photographier
    this.garder = services.garderPhoto
    this.choisir = services.choisirFichier
    this.fichierArbre = services.fichierArbre
    this.ouvrirMicro = services.ouvrirMicro
    this.fermerMicro = services.fermerMicro
  }

  /** Où cette image est transparente. Null pendant qu'on la lit. */
  masque(image: FichierImage, couleur: string | null): Masque | null {
    const cle = `${couleur}|${image.source}`
    const connu = this.masques.get(cle)
    if (connu !== undefined) return connu
    this.masques.set(cle, null)
    this.lireMasque(image, couleur, (resume) => this.masques.set(cle, new Masque(image.largeur, image.hauteur, resume)))
    return null
  }

  /** Une photo devient une image. Renvoie le nom à donner à l'objet qui doit la montrer. */
  garderPhoto(largeur: number, hauteur: number, pixels: Pixels): string {
    if (this.photos >= PHOTOS_MAX) throw new ErreurTangara('il y a trop de photos', `Un programme peut montrer ${PHOTOS_MAX} photos. Vérifie que ta boucle s'arrête bien.`)
    // Deux points : aucun fichier de Windows ne peut porter ce nom.
    const nom = `photo:${++this.photos}`
    this.imagesEnPlus.set(nom, this.garder(nom, largeur, hauteur, pixels))
    return nom
  }

  /** La suite reçoit le nom du fichier choisi, ou null si l'élève a annulé. */
  choisirFichier(enregistrer: boolean, suite: (nom: string | null) => void) {
    this.choisir(enregistrer, (choix) => {
      if (choix?.image) this.imagesEnPlus.set(choix.nom, choix.image)
      if (choix?.son) this.sonsEnPlus.set(choix.nom, choix.son)
      if (choix && enregistrer) this.endroits.set(choix.nom, choix.existants)
      suite(choix?.nom ?? null)
    })
  }

  nommer(titre: string) {
    this.titre = titre.slice(0, 200)
    this.change = true
  }

  numero(): number {
    return this.prochain++
  }

  ajouter(objet: ObjetVisible) {
    if (this.objets.size >= OBJETS_MAX) {
      throw new ErreurTangara('il y a trop d\'objets à l\'écran', `Tangara en accepte ${OBJETS_MAX}. Vérifie que ta boucle s'arrête bien.`)
    }
    this.objets.set(objet.id, objet)
    this.change = true
  }

  /** La taille de l'écran, agrandie par un Cadre qui dépasse. */
  ecran() {
    return etendue([...this.cadres].filter((c) => c.visible).map((c) => c.dessiner()))
  }

  retirer(objet: ObjetVisible) {
    this.objets.delete(objet.id)
    this.cadres.delete(objet as Cadre)
    this.change = true
  }

  /** Le fichier de cette image a changé. */
  oublierMasques(source: string) {
    for (const cle of [...this.masques.keys()]) if (cle.endsWith(`|${source}`)) this.masques.delete(cle)
  }

  tous(): ObjetVisible[] {
    return [...this.objets.values()]
  }

  chercher(id: number): ObjetVisible | undefined {
    return this.objets.get(id)
  }

  /** Enlève ce qui se voit. Les minuteurs et le clavier continuent. */
  effacer() {
    this.objets.clear()
    this.cadres.clear()
    this.change = true
  }

  vider() {
    this.effacer()
    this.arreter()
    this.claviers.clear()
    this.masques.clear()
    this.imagesEnPlus.clear()
    this.sonsEnPlus.clear()
    this.endroits.clear()
    this.arbres.clear()
    this.photos = 0
    this.fige = false
  }

  /** Plus rien ne se passe tout seul. */
  arreter() {
    this.minuteries.clear()
    this.ecoutes.vider()
    if (this.micro) this.fermerMicro(null)
    this.micro = null
    for (const objet of this.objets.values()) objet.immobiliser?.()
    this.fenetres = []
    this.change = true
  }

  /** À appeler quand une minuterie démarre. Elle est oubliée d'elle-même quand elle s'arrête. */
  surveiller(minuterie: Minuterie) {
    if (this.minuteries.size >= MINUTERIES_MAX && !this.minuteries.has(minuterie)) {
      throw new ErreurTangara('il y a trop de minuteurs en marche', `Tangara en accepte ${MINUTERIES_MAX}. Vérifie que ta boucle s'arrête bien.`)
    }
    this.minuteries.add(minuterie)
  }

  passer(ms: number) {
    if (!this.fige) this.temps += ms
  }

  sonner() {
    if (this.fige) return
    for (const m of [...this.minuteries]) {
      if (m.reveil !== null && m.reveil <= this.temps) m.sonner()
      if (m.reveil === null) this.minuteries.delete(m)
    }
  }

  /** Délai avant la prochaine minuterie, ou null. */
  prochainReveil(): number | null {
    if (this.fige) return null
    const moments = [...this.minuteries].flatMap((m) => m.reveil ?? [])
    return moments.length === 0 ? null : Math.max(0, Math.min(...moments) - this.temps)
  }

  /** Affiche la fenêtre dès que les précédentes sont fermées. */
  ouvrir(fenetre: FenetreMonde) {
    this.fenetres.push(fenetre)
    this.change = true
  }

  estOuverte(fenetre: FenetreMonde): boolean {
    return this.fenetres.includes(fenetre)
  }

  repondre(id: number, choix: number) {
    const fenetre = this.fenetres[0]
    if (fenetre?.id !== id) return
    this.fenetres.shift()
    this.change = true
    fenetre.repondre(choix)
  }

  dialogue(): Dialogue | null {
    const f = this.fenetres[0]
    return f ? { id: f.id, texte: f.texte, boutons: f.boutons } : null
  }

  /** Appelée vingt fois par seconde. */
  animer() {
    if (this.fige) return
    this.paire = !this.paire
    for (const objet of this.tous()) {
      if (this.paire && objet.animer?.()) this.change = true
      if (objet.enMarche?.()) objet.bouger?.()
    }
    for (const objet of this.tous()) objet.suivre?.()
  }

  aDesAnimations(): boolean {
    if (this.fige) return false
    for (const objet of this.objets.values()) if (objet.animer || objet.enMarche?.()) return true
    return false
  }

  dessiner(): Dessin[] {
    const dessins = [...this.objets.values()].filter((o) => o.visible).map((o) => o.dessiner())
    // Un cadre est un fond : il ne cache jamais les autres objets.
    return [...dessins.filter((d) => d.genre === 'cadre'), ...dessins.filter((d) => d.genre !== 'cadre')]
  }
}
