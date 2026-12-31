import { ErreurTangara, type Lancement, type Objet } from '../langage'
import { etendue, HAUTEUR_ECRAN, LARGEUR_ECRAN, type DemandeArbre, type Dessin, type DessinAEnregistrer, type Dialogue, type EtapeSouris, type FenetreOuverte, type FichierChoisi, type FichierImage, type FichierSon, type Pixels, type ReponseArbre, type ReponseProgramme, type ReponseVideo, type SonAEnregistrer, type ZonePhoto } from '../moteur/protocole'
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
  /** L'élève ne veut plus rien entendre. */
  couper?(): void
}

/** Un objet qui agit de lui-même à un moment choisi, comme Minuteur. */
export interface Minuterie {
  /** Dans le temps du monde, ou null si elle est arrêtée. */
  reveil: number | null
  sonner(): void
}

/** Une petite fenêtre qui attend une réponse. */
export interface FenetreMonde extends Omit<Dialogue, 'fenetre'> {
  repondre(choix: number): void
}

export interface Clavier {
  appuyer(touche: string): void
  relacher(touche: string): void
}

const OBJETS_MAX = 500
const MINUTERIES_MAX = 200
const PHOTOS_MAX = 200
const FENETRES_MAX = 10

/** Ce que le moteur fait pour les objets. `monde` : la fenêtre de l'objet qui le demande. */
export interface Services {
  ecrire(texte: string): void
  /** Le programme continue, mais quelque chose risque de surprendre l'élève. */
  avertir(texte: string, aide: string): void
  reinitialiser(): void
  /** Lance des commandes, par exemple celles d'un minuteur. `afficher` les écrit aussi pour l'élève. `avant` est appelée juste avant la première. */
  lancer(monde: Monde, commandes: string[], afficher: boolean, avant?: () => void): void
  /** Lance ces commandes l'une après l'autre. Renvoie de quoi savoir si elles sont toutes finies. */
  enchainer(monde: Monde, commandes: string[]): () => boolean
  /** Écrit une feuille dans un fichier. `suite` est appelée même si cela n'a pas marché. */
  enregistrer(dessin: DessinAEnregistrer, suite: () => void): void
  /** Nom donné par l'élève à cet objet. */
  nomDe(objet: Objet): string | null
  lireMasque(image: FichierImage, couleur: string | null, suite: (resume: string | null) => void): void
  /** Ces trois suites sont appelées même si cela n'a pas marché : l'élève a alors déjà reçu l'explication. */
  enregistrerSon(son: SonAEnregistrer, suite: (fichier: FichierSon | null) => void): void
  photographier(monde: Monde, zone: ZonePhoto, suite: (pixels: Pixels | null) => void): void
  garderPhoto(nom: string, largeur: number, hauteur: number, pixels: Pixels): FichierImage
  choisirFichier(enregistrer: boolean, suite: (choix: FichierChoisi | null) => void): void
  lireProgramme(nom: string, suite: (reponse: ReponseProgramme) => void): void
  lireVideo(nom: string, suite: (reponse: ReponseVideo) => void): void
  /** Lance un programme entier. Renvoie de quoi savoir s'il est fini. */
  charger(monde: Monde, nom: string, source: string): () => boolean
  /** Le programme veut finir tout de suite. */
  quitter(): void
  /** Un programme à exécuter à la place de la commande qui le demande. */
  inclure(nom: string, source: string): Lancement
  /** Arrête tout ce qui s'exécute dans cette fenêtre. */
  abandonner(monde: Monde): void
  /** Lit ou écrit un fichier .nod. */
  fichierArbre(demande: DemandeArbre, suite: (reponse: ReponseArbre) => void): void
  ouvrirMicro(suite: (ouvert: boolean) => void): void
  /** Sans suite, ce qui a été enregistré est oublié. */
  fermerMicro(suite: ((fichier: FichierSon | null) => void) | null): void
}

/** Un objet qui se sert du micro. */
export interface Enregistreur extends Objet {
  readonly monde: Monde
  /** Ferme le micro et garde ce qu'il a entendu. */
  finir(): void
}

/** Ce que l'écran du programme et les fenêtres qu'il ouvre ont en commun. */
class Partage {
  prochain = 1
  change = true
  fige = false
  temps = 0
  photos = 0
  images: FichierImage[] = []
  sons: FichierSon[] = []
  micro: Enregistreur | null = null
  readonly imagesEnPlus = new Map<string, FichierImage>()
  readonly sonsEnPlus = new Map<string, FichierSon>()
  readonly endroits = new Map<string, string[]>()
  readonly arbres = new Set<string>()
  readonly gardes = new Set<string>()
  readonly ecoutes = new Ecoutes()
  readonly masques = new Map<string, Masque | null>()
  dialogues: { monde: Monde; fenetre: FenetreMonde }[] = []
  /** Les fenêtres ouvertes par le programme. La dernière est devant. */
  ouvertes: Monde[] = []
  readonly principal: Monde

  constructor(principal: Monde) {
    this.principal = principal
  }
}

/**
 * Tout ce qui se trouve dans un écran, et ce que ses objets peuvent demander au moteur.
 * Il y en a un pour le programme, et un de plus pour chaque Fenêtre. Les images, les sons et le temps leur sont communs.
 */
export class Monde {
  readonly id: number
  private readonly partage: Partage
  private readonly services: Services
  private readonly objets = new Map<number, ObjetVisible>()
  /** Titre choisi avec tangara.définirTitre. */
  titre: string | null = null
  /** Le dossier du dernier programme chargé ici, depuis celui que l'élève a lancé : ses images y sont peut-être. */
  lieu = ''
  readonly claviers = new Set<Clavier>()
  /** Les cadres du programme, visibles ou non. */
  readonly cadres = new Set<Cadre>()
  /** Ce que l'élève voit du plan de travail. */
  vue = { largeur: 0, hauteur: 0 }
  private readonly minuteries = new Set<Minuterie>()
  private paire = false
  /** Les photos et les fichiers choisis avec un BoutonFichier : ils ne sont pas dans la liste du dossier. */
  readonly imagesEnPlus: Map<string, FichierImage>
  readonly sonsEnPlus: Map<string, FichierSon>
  /** Les endroits choisis pour enregistrer, et les fichiers qui portent déjà ce nom avec une fin en plus. */
  readonly endroits: Map<string, string[]>
  /** Les fichiers .nod que ce programme a lus ou écrits. */
  readonly arbres: Set<string>
  /** Ceux que l'élève a voulu garder : même relus ensuite, ils ne sont plus jamais remplacés sans question. */
  readonly gardes: Set<string>
  readonly ecoutes: Ecoutes
  readonly ecrire: Services['ecrire']
  readonly avertir: Services['avertir']
  readonly reinitialiser: Services['reinitialiser']
  readonly inclure: Services['inclure']
  readonly quitter: Services['quitter']
  readonly enregistrer: Services['enregistrer']
  readonly nomDe: Services['nomDe']
  readonly enregistrerSon: Services['enregistrerSon']
  readonly fichierArbre: Services['fichierArbre']
  readonly lireProgramme: Services['lireProgramme']
  readonly lireVideo: Services['lireVideo']
  readonly ouvrirMicro: Services['ouvrirMicro']
  readonly fermerMicro: Services['fermerMicro']

  constructor(services: Services, partage?: Partage) {
    this.services = services
    this.partage = partage ?? new Partage(this)
    this.id = partage ? this.numero() : 0
    this.imagesEnPlus = this.partage.imagesEnPlus
    this.sonsEnPlus = this.partage.sonsEnPlus
    this.endroits = this.partage.endroits
    this.arbres = this.partage.arbres
    this.gardes = this.partage.gardes
    this.ecoutes = this.partage.ecoutes
    this.ecrire = services.ecrire
    this.avertir = services.avertir
    this.reinitialiser = services.reinitialiser
    this.inclure = services.inclure
    this.quitter = services.quitter
    this.enregistrer = services.enregistrer
    this.nomDe = services.nomDe
    this.enregistrerSon = services.enregistrerSon
    this.fichierArbre = services.fichierArbre
    this.lireProgramme = services.lireProgramme
    this.lireVideo = services.lireVideo
    this.ouvrirMicro = services.ouvrirMicro
    this.fermerMicro = services.fermerMicro
  }

  /** Vrai si l'écran ou une fenêtre doit être redessiné. */
  get change() { return this.partage.change }
  set change(change: boolean) { this.partage.change = change }
  /** Vrai après tangara.pause() : les objets ne bougent plus. */
  get fige() { return this.partage.fige }
  set fige(fige: boolean) {
    // Les vidéos s'arrêtent aussi.
    if (fige !== this.partage.fige) this.partage.change = true
    this.partage.fige = fige
  }
  /** Temps passé en millisecondes, sans compter les pauses. */
  get temps() { return this.partage.temps }
  /** Les images du dossier du programme. */
  get images() { return this.partage.images }
  set images(images: FichierImage[]) { this.partage.images = images }
  get sons() { return this.partage.sons }
  set sons(sons: FichierSon[]) { this.partage.sons = sons }
  /** L'objet qui enregistre, ou null si le micro est fermé. */
  get micro() { return this.partage.micro }
  set micro(micro: Enregistreur | null) { this.partage.micro = micro }

  lancer(commandes: string[], afficher: boolean, avant?: () => void) {
    if (this.ouverte) this.services.lancer(this, commandes, afficher, avant)
  }

  enchainer(commandes: string[]): () => boolean {
    return this.ouverte ? this.services.enchainer(this, commandes) : () => true
  }

  charger(nom: string, source: string): () => boolean {
    return this.services.charger(this, nom, source)
  }

  photographier(zone: ZonePhoto, suite: (pixels: Pixels | null) => void) {
    this.services.photographier(this, zone, suite)
  }

  // ----- Fenêtres -----

  /** Tous les écrans : celui du programme, puis les fenêtres. */
  private get mondes(): Monde[] {
    return [this.partage.principal, ...this.partage.ouvertes]
  }

  get ouverte(): boolean {
    return this === this.partage.principal || this.partage.ouvertes.includes(this)
  }

  /** Elle ne se voit pas avant `montrer`. */
  nouvelleFenetre(): Monde {
    return Object.assign(new Monde(this.services, this.partage), { lieu: this.lieu })
  }

  /** Ouvre la fenêtre, ou la ramène devant les autres. */
  montrer() {
    const { partage } = this
    if (this === partage.principal || partage.ouvertes.at(-1) === this) return
    if (!this.ouverte && partage.ouvertes.length >= FENETRES_MAX) throw new ErreurTangara('il y a trop de fenêtres ouvertes', `Tangara en accepte ${FENETRES_MAX}. Vérifie que ton programme ne s'ouvre pas lui-même.`)
    partage.ouvertes = [...partage.ouvertes.filter((m) => m !== this), this]
    this.change = true
  }

  /** Ferme la fenêtre et arrête tout ce qu'elle contient. */
  fermer() {
    const { partage } = this
    if (this === partage.principal || !this.ouverte) return
    partage.ouvertes = partage.ouvertes.filter((m) => m !== this)
    this.services.abandonner(this)
    this.immobiliser()
    this.claviers.clear()
    this.ecoutes.arreterDe(this)
    if (this.micro?.monde === this) {
      this.fermerMicro(null)
      this.micro = null
    }
    // Ses questions sont fermées sans choisir, comme avec leur croix : un autre programme attend peut-être la réponse.
    const sans = partage.dialogues.filter((d) => d.monde === this)
    partage.dialogues = partage.dialogues.filter((d) => d.monde !== this)
    for (const { fenetre } of sans) fenetre.repondre(fenetre.boutons.length - 1)
    this.change = true
  }

  fenetre(id: number): Monde | undefined {
    return this.partage.ouvertes.find((m) => m.id === id)
  }

  /** Les fenêtres à dessiner. `nommer` ajoute à chaque dessin le nom de son objet. */
  fenetres(nommer: (monde: Monde) => Dessin[]): FenetreOuverte[] {
    return this.partage.ouvertes.map((m) => {
      // Comme dans le .jar, le plus grand Cadre décide.
      const cadre = [...m.cadres].filter((c) => c.visible).map((c) => c.dessiner()).reduce<Dessin | null>((a, b) => (a && a.largeur * a.hauteur >= b.largeur * b.hauteur ? a : b), null)
      const { x, y, largeur, hauteur } = cadre ?? { x: 0, y: 0, largeur: LARGEUR_ECRAN, hauteur: HAUTEUR_ECRAN }
      return { id: m.id, titre: m.titre ?? this.nomDeFenetre(m), x, y, largeur, hauteur, clavier: m.claviers.size > 0, scene: nommer(m) }
    })
  }

  private nomDeFenetre(monde: Monde): string {
    return `Fenêtre ${this.partage.ouvertes.map((m) => m.id).sort((a, b) => a - b).indexOf(monde.id) + 1}`
  }

  /** Où cette image est transparente. Null pendant qu'on la lit. */
  masque(image: FichierImage, couleur: string | null): Masque | null {
    const cle = `${couleur}|${image.source}`
    const { masques } = this.partage
    const connu = masques.get(cle)
    if (connu !== undefined) return connu
    masques.set(cle, null)
    this.services.lireMasque(image, couleur, (resume) => masques.set(cle, new Masque(image.largeur, image.hauteur, resume)))
    return null
  }

  /** Une photo devient une image. Renvoie le nom à donner à l'objet qui doit la montrer. */
  garderPhoto(largeur: number, hauteur: number, pixels: Pixels): string {
    if (this.partage.photos >= PHOTOS_MAX) throw new ErreurTangara('il y a trop de photos', `Un programme peut montrer ${PHOTOS_MAX} photos. Vérifie que ta boucle s'arrête bien.`)
    // Deux points : aucun fichier de Windows ne peut porter ce nom.
    const nom = `photo:${++this.partage.photos}`
    this.imagesEnPlus.set(nom, this.services.garderPhoto(nom, largeur, hauteur, pixels))
    return nom
  }

  /** La suite reçoit le nom du fichier choisi, ou null si l'élève a annulé. */
  choisirFichier(enregistrer: boolean, suite: (nom: string | null) => void) {
    this.services.choisirFichier(enregistrer, (choix) => {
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
    return this.partage.prochain++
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
    const { masques } = this.partage
    for (const cle of [...masques.keys()]) if (cle.endsWith(`|${source}`)) masques.delete(cle)
  }

  tous(): ObjetVisible[] {
    return [...this.objets.values()]
  }

  /** Dans toutes les fenêtres : deux objets n'ont jamais le même numéro. */
  chercher(id: number): ObjetVisible | undefined {
    for (const m of this.mondes) if (m.objets.has(id)) return m.objets.get(id)
  }

  /** Enlève ce qui se voit. Les minuteurs et le clavier continuent. */
  effacer() {
    this.objets.clear()
    this.cadres.clear()
    this.change = true
  }

  /** Remet tout à zéro, et ferme les fenêtres. */
  vider() {
    for (const m of [...this.partage.ouvertes]) m.fermer()
    this.effacer()
    this.arreter()
    this.claviers.clear()
    this.partage.masques.clear()
    this.imagesEnPlus.clear()
    this.sonsEnPlus.clear()
    this.endroits.clear()
    this.arbres.clear()
    this.gardes.clear()
    this.partage.photos = 0
    this.fige = false
  }

  /** Plus rien ne se passe tout seul. */
  arreter() {
    for (const m of this.mondes) m.immobiliser()
    this.ecoutes.vider()
    if (this.micro) this.fermerMicro(null)
    this.micro = null
    this.partage.dialogues = []
    this.change = true
  }

  private immobiliser() {
    this.minuteries.clear()
    for (const objet of this.objets.values()) objet.immobiliser?.()
  }

  /** À appeler quand une minuterie démarre. Elle est oubliée d'elle-même quand elle s'arrête. */
  surveiller(minuterie: Minuterie) {
    if (this.minuteries.size >= MINUTERIES_MAX && !this.minuteries.has(minuterie)) {
      throw new ErreurTangara('il y a trop de minuteurs en marche', `Tangara en accepte ${MINUTERIES_MAX}. Vérifie que ta boucle s'arrête bien.`)
    }
    this.minuteries.add(minuterie)
  }

  passer(ms: number) {
    if (!this.fige) this.partage.temps += ms
  }

  sonner() {
    if (this.fige) return
    for (const { minuteries } of this.mondes) for (const m of [...minuteries]) {
      if (m.reveil !== null && m.reveil <= this.temps) m.sonner()
      if (m.reveil === null) minuteries.delete(m)
    }
  }

  /** Délai avant la prochaine minuterie, ou null. */
  prochainReveil(): number | null {
    if (this.fige) return null
    const moments = this.mondes.flatMap((monde) => [...monde.minuteries]).flatMap((m) => m.reveil ?? [])
    return moments.length === 0 ? null : Math.max(0, Math.min(...moments) - this.temps)
  }

  /** Arrête les sons et les vidéos. */
  couperSons() {
    this.ecoutes.vider()
    for (const m of this.mondes) for (const objet of m.objets.values()) objet.couper?.()
  }

  /** Affiche la question dès que les précédentes sont fermées. */
  ouvrir(fenetre: FenetreMonde) {
    this.partage.dialogues.push({ monde: this, fenetre })
    this.change = true
  }

  estOuverte(fenetre: FenetreMonde): boolean {
    return this.partage.dialogues.some((d) => d.fenetre === fenetre)
  }

  repondre(id: number, choix: number) {
    const fenetre = this.partage.dialogues[0]?.fenetre
    if (fenetre?.id !== id) return
    this.partage.dialogues.shift()
    this.change = true
    fenetre.repondre(choix)
  }

  dialogue(): Dialogue | null {
    const premier = this.partage.dialogues[0]
    if (!premier) return null
    const { monde, fenetre: { id, texte, boutons } } = premier
    return { id, texte, boutons, fenetre: this.partage.ouvertes.includes(monde) ? monde.id : null }
  }

  /** Appelée vingt fois par seconde. */
  animer() {
    if (this.fige) return
    for (const m of this.mondes) m.pas()
  }

  private pas() {
    this.paire = !this.paire
    for (const objet of this.tous()) {
      if (this.paire && objet.animer?.()) this.change = true
      if (objet.enMarche?.()) objet.bouger?.()
    }
    for (const objet of this.tous()) objet.suivre?.()
  }

  aDesAnimations(): boolean {
    if (this.fige) return false
    return this.mondes.some((m) => m.tous().some((objet) => objet.animer || objet.enMarche?.()))
  }

  dessiner(): Dessin[] {
    const dessins = [...this.objets.values()].filter((o) => o.visible).map((o) => o.dessiner())
    // Un cadre est un fond : il ne cache jamais les autres objets.
    return [...dessins.filter((d) => d.genre === 'cadre'), ...dessins.filter((d) => d.genre !== 'cadre')]
  }
}
