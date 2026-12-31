import { ErreurTangara, nomProche, type Classe, type Commande, type Valeur } from '../langage'
import type { Dessin, EtapeSouris, FichierImage } from '../moteur/protocole'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { lireCouleur } from './couleurs'
import { COMMANDES_EVENEMENTS, commandesEvenement, Evenements, lireTemoin, TEMOIN, type Details, type Temoin } from './evenements'
import { chercherImage, lireTransparence, memeImage } from './images'
import { Liste } from './liste'
import type { Monde } from './monde'
import { chevauche, type Zone } from './zone'

// Mêmes réglages que l'ancien Tangara, pour un pas de 50 ms.
const PAS_MAX = 30
const PAS_MIN = 0.05
export const EVENEMENTS = ['clic', 'arrêtClic', 'collision', 'horsEcran', 'mouvement', 'arrêt', 'changementDirection', 'changementImage']

export type Sens = 'droite' | 'gauche' | 'haut' | 'bas'
export const SENS: Record<Sens, [number, number]> = { droite: [1, 0], gauche: [-1, 0], haut: [0, -1], bas: [0, 1] }

/** Transforme une vitesse de 0 à 100 en pixels par pas. Plus petite que 1, elle fait attendre plusieurs pas. */
export function versPas(monde: Monde, vitesse: number): number {
  if (vitesse > 100) monde.ecrire('La plus grande vitesse est 100.')
  return PAS_MIN + ((Math.min(100, vitesse) - 1) * (PAS_MAX - PAS_MIN)) / 99
}

/** Le chemin à faire pour aller de `ici` vers `but`, sans dépasser. */
const pasVers = (ici: number, but: number, pas: number) => Math.max(-pas, Math.min(pas, but - ici))

export class Animation extends ObjetSimple {
  readonly classe: Classe = CLASSE_ANIMATION
  readonly evenements: Evenements
  boucler = true
  protected suspendue = false
  /** Sens d'un mouvement qui ne s'arrête pas tout seul. */
  protected toujours: Sens | null = null
  protected but = { x: 0, y: 0 }
  /** Prochaine place : elle attend que les commandes de la collision aient pu l'annuler. */
  protected enAttente: { x: number; y: number } | null = null
  private vitesse: number
  private elan: number
  private direction = 'haut'
  private directionAvant = 'haut'
  private images: { nom: string; fichier: FichierImage }[] = []
  private affichee: string | null = null
  private transparence = 0
  private couleurTransparente: string | null = null
  private zone: Zone | null = null
  private zoneVisible = false
  private suitSouris = false
  protected prise: { x: number; y: number } | null = null
  private dehors = false
  /** Ce qu'elle touche en ce moment : une collision n'est annoncée qu'une fois. */
  private readonly contacts = new Set<Animation>()
  private derniere: Details | null = null

  constructor(monde: Monde, image: string | null, evenements = EVENEMENTS) {
    super(monde, 50, 50)
    this.evenements = new Evenements(monde, evenements)
    this.vitesse = this.elan = versPas(monde, 50)
    if (image === null) return
    try {
      this.ajouterImage(image, image)
      this.afficher(image)
    } catch (erreur) {
      monde.retirer(this)
      throw erreur
    }
  }

  protected details(plus: Partial<Details> = {}): Details {
    return { objet: this, x: this.x, y: this.y, ...plus }
  }

  // ----- Se déplacer -----

  bouge(): boolean {
    return !this.suspendue && (this.enAttente !== null || this.toujours !== null || this.but.x !== this.x || this.but.y !== this.y)
  }

  enMarche(): boolean {
    return this.bouge()
  }

  /** Un pas, vingt fois par seconde. */
  bouger() {
    if (this.enAttente) {
      const { x, y } = this.enAttente
      this.enAttente = null
      this.arriver(x, y)
    } else if (this.elan >= 1) {
      this.elan = this.vitesse
      this.voyager()
    } else this.elan += this.vitesse
  }

  protected pas(): number {
    return Math.max(1, Math.trunc(this.vitesse))
  }

  protected prochaine(): { x: number; y: number } {
    const pas = this.pas()
    if (this.toujours) return { x: this.x + SENS[this.toujours][0] * pas, y: this.y + SENS[this.toujours][1] * pas }
    return { x: this.x + pasVers(this.x, this.but.x, pas), y: this.y + pasVers(this.y, this.but.y, pas) }
  }

  protected voyager() {
    if (!this.bouge()) return
    const { x, y } = this.prochaine()
    if (this.toucher(x, y)) this.enAttente = { x, y }
    else this.arriver(x, y)
  }

  protected arriver(x: number, y: number) {
    this.mettre(x, y)
    if (this.toujours) this.but = { x, y }
    this.evenements.declencher('mouvement', this.details())
    if (!this.toujours && this.but.x === x && this.but.y === y) this.finir()
  }

  protected finir() {
    this.evenements.declencher('arrêt', this.details())
  }

  protected mettre(x: number, y: number) {
    this.x = x
    this.y = y
    this.monde.change = true
    const ecran = this.monde.ecran()
    const dehors = x + this.largeur < 0 || y + this.hauteur < 0 || x > ecran.largeur || y > ecran.hauteur
    if (dehors && !this.dehors) this.evenements.declencher('horsEcran', this.details())
    this.dehors = dehors
  }

  protected tourner(direction: string) {
    if (direction === this.direction) return
    this.directionAvant = this.direction
    this.direction = direction
    this.evenements.declencher('changementDirection', this.details({ direction, directionAvant: this.directionAvant }))
  }

  aller(x: number, y: number) {
    this.toujours = null
    this.suspendue = false
    this.but = { x, y }
    const direction = [y < this.y ? 'haut' : y > this.y ? 'bas' : '', x < this.x ? 'gauche' : x > this.x ? 'droite' : ''].filter(Boolean).join(' ')
    if (direction) this.tourner(direction)
  }

  override deplacer(dx: number, dy: number) {
    this.toujours = null
    this.suspendue = false
    this.but = { x: this.but.x + dx, y: this.but.y + dy }
    const sens = (Object.keys(SENS) as Sens[]).find((s) => SENS[s][0] === Math.sign(dx) && SENS[s][1] === Math.sign(dy))
    if (sens) this.tourner(sens)
  }

  avancerToujours(sens: Sens) {
    this.toujours = sens
    this.suspendue = false
    this.tourner(sens)
  }

  override placer(x: number | null, y: number | null) {
    const bougeait = this.bouge()
    this.mettre(x ?? this.x, y ?? this.y)
    this.but = { x: this.x, y: this.y }
    if (bougeait) this.arreter(true)
  }

  arreter(bougeait = this.bouge()) {
    this.toujours = null
    this.enAttente = null
    this.but = { x: this.x, y: this.y }
    this.oublierContacts()
    if (bougeait) this.finir()
  }

  immobiliser() {
    this.arreter(false)
  }

  suspendre() {
    const bougeait = this.bouge()
    this.suspendue = true
    this.enAttente = null
    this.oublierContacts()
    if (bougeait) this.finir()
  }

  reprendre() {
    this.suspendue = false
  }

  choisirVitesse(vitesse: number) {
    if (vitesse <= 0) return this.arreter()
    this.vitesse = this.elan = versPas(this.monde, vitesse)
  }

  lireDirection(avant: boolean): string {
    return avant ? this.directionAvant : this.direction
  }

  // ----- Souris -----

  suivreSouris(actif: boolean) {
    this.suitSouris = actif
    this.prise = null
    this.monde.change = true
  }

  souris(etape: EtapeSouris, x: number, y: number) {
    if (etape === 'glisse') {
      if (this.prise) this.placer(Math.round(x - this.prise.x), Math.round(y - this.prise.y))
      return
    }
    this.prise = etape === 'appui' && this.suitSouris ? { x: x - this.x, y: y - this.y } : null
    this.evenements.declencher(etape === 'appui' ? 'clic' : 'arrêtClic', this.details({ x: Math.round(x), y: Math.round(y) }))
  }

  // ----- Images -----

  private rang(nom: string): number {
    const exact = this.images.findIndex((i) => i.nom === nom)
    return exact >= 0 ? exact : this.images.findIndex((i) => memeImage(i.nom, nom))
  }

  private imageAbsente(nom: string): ErreurTangara {
    const noms = this.images.map((i) => i.nom)
    const proche = nomProche(nom, noms)
    return new ErreurTangara(`cet objet n'a pas d'image "${nom}"`, proche ? `Tu voulais peut-être écrire "${proche}".` : `Ajoute-la d'abord avec ajouterImage("${nom}").`)
  }

  ajouterImage(fichier: string, nom: string) {
    const image = { nom, fichier: chercherImage(this.monde, fichier) }
    const rang = this.images.findIndex((i) => i.nom === nom)
    if (rang < 0) this.images.push(image)
    else this.images[rang] = image
    this.monde.change = true
  }

  afficher(nom: string) {
    const image = this.images[this.rang(nom)]
    if (!image) throw this.imageAbsente(nom)
    this.visible = true
    this.monde.change = true
    if (image.nom === this.affichee) return
    const imageAvant = this.affichee ?? ''
    this.affichee = image.nom
    this.dimensionner(image.fichier.largeur, image.fichier.hauteur)
    this.evenements.declencher('changementImage', this.details({ image: image.nom, imageAvant }))
  }

  /** `sens` : 1 pour l'image suivante, -1 pour la précédente. */
  afficherVoisine(sens: 1 | -1) {
    const { length } = this.images
    if (length === 0) throw new ErreurTangara('cet objet n\'a pas d\'image', 'Ajoute-en une avec ajouterImage("etoile.gif").')
    if (this.affichee === null) return this.afficher(this.images[0]!.nom)
    const rang = this.images.findIndex((i) => i.nom === this.affichee) + sens
    if (this.boucler || (rang >= 0 && rang < length)) this.afficher(this.images[(rang + length) % length]!.nom)
  }

  supprimerImage(nom: string) {
    const rang = this.rang(nom)
    if (rang < 0) throw this.imageAbsente(nom)
    if (this.images[rang]!.nom === this.affichee) this.affichee = null
    this.images.splice(rang, 1)
    this.monde.change = true
  }

  nomImage(): string {
    return this.affichee ?? ''
  }

  rendreTransparente(couleur: string) {
    this.couleurTransparente = couleur
    this.monde.change = true
  }

  definirTransparence(valeur: number) {
    this.transparence = lireTransparence(valeur)
    this.monde.change = true
  }

  montrer(visible: boolean) {
    this.visible = visible
    this.monde.change = true
  }

  // ----- Collisions -----

  definirZone(zone: Zone) {
    this.zone = zone
    this.monde.change = true
  }

  definirMarges(haut: number, bas: number, gauche: number, droite: number) {
    this.definirZone({ forme: 'rectangle', x: gauche, y: haut, largeur: this.largeur - gauche - droite, hauteur: this.hauteur - haut - bas })
  }

  montrerZone(visible: boolean) {
    this.zoneVisible = visible
    this.monde.change = true
  }

  /** La zone qui compte, depuis le coin de l'objet. */
  protected zoneLocale(): Zone {
    return this.zone ?? { forme: 'rectangle', x: 0, y: 0, largeur: this.largeur, hauteur: this.hauteur }
  }

  private zoneEn(x: number, y: number): Zone {
    const zone = this.zoneLocale()
    return { ...zone, x: zone.x + x, y: zone.y + y }
  }

  /** Ce qu'elle toucherait à cet endroit. Un objet caché ne touche rien. */
  private touches(x: number, y: number): Animation[] {
    if (!this.visible) return []
    const zone = this.zoneEn(x, y)
    return this.monde.tous().filter((o): o is Animation => o instanceof Animation && o !== this && o.visible && chevauche(zone, o.zoneEn(o.x, o.y)))
  }

  /** Annonce les nouvelles collisions. Renvoie vrai si des commandes sont lancées. */
  protected toucher(x: number, y: number): boolean {
    const touches = this.touches(x, y)
    for (const c of [...this.contacts]) if (!touches.includes(c)) this.separer(c)
    let lancees = false
    for (const autre of touches) {
      if (this.contacts.has(autre)) continue
      this.contacts.add(autre)
      autre.contacts.add(this)
      if (this.annoncerCollision(autre, x, y)) lancees = true
      if (autre.annoncerCollision(this, x, y)) lancees = true
    }
    return lancees
  }

  private annoncerCollision(autre: Animation, x: number, y: number): boolean {
    const details = this.details({ x, y, rencontre: autre })
    this.derniere = details
    const retenir = () => void (this.derniere = details)
    const precise = this.evenements.declencher(`collision:${autre.id}`, details, retenir)
    return this.evenements.declencher('collision', details, retenir) || precise
  }

  private separer(autre: Animation) {
    this.contacts.delete(autre)
    autre.contacts.delete(this)
  }

  protected oublierContacts() {
    for (const c of [...this.contacts]) this.separer(c)
  }

  siCollisionAvec(avec: Valeur, commande: string, temoin: Temoin | null) {
    const objets = avec instanceof Liste ? avec.objets : [avec]
    for (const o of objets) {
      if (!(o instanceof Animation)) throw new ErreurTangara('seuls les objets Animation, Promeneur et Suiveur peuvent se toucher', 'Donne un de ces objets, ou une Liste qui en contient.')
      this.evenements.ajouter(`collision:${o.id}`, commande, temoin)
    }
  }

  derniereCollision(): Details | null {
    if (!this.derniere) this.monde.ecrire('Cet objet n\'a encore rien touché.')
    return this.derniere
  }

  rangerTouches(liste: Valeur) {
    if (!(liste instanceof Liste)) throw new ErreurTangara('récupérerObjetsChevauchés attend une Liste', 'Crée-la avant : liste = new Liste();')
    liste.objets = this.touches(this.x, this.y)
  }

  dessiner(): Dessin {
    const zone = this.zoneVisible ? this.zoneLocale() : null
    const clic = this.evenements.ecoute('clic') || this.evenements.ecoute('arrêtClic')
    return {
      ...this.place(), genre: 'image', fichier: this.images.find((i) => i.nom === this.affichee)?.fichier ?? null, couleur: null, transparence: this.transparence,
      couleurTransparente: this.couleurTransparente, encadre: false, masque: false, zone, souris: this.suitSouris ? 'prise' : clic ? 'clic' : null,
    }
  }
}

const NOM = { nom: 'nom', type: 'texte' as const }
const OUI = { nom: 'oui ou non', type: 'booleen' as const }
const entier = (nom: string) => ({ nom, type: 'entier' as const })
const simple = (nom: string, description: string, executer: (a: Animation) => Valeur | void): Commande<Animation> => ({ nom, description, parametres: [], exemple: `${nom}()`, executer })
const ouiNon = (nom: string, description: string, executer: (a: Animation, actif: boolean) => void): Commande<Animation> => ({ nom, description, parametres: [OUI], exemple: `${nom}(true)`, executer: (a, [actif]) => executer(a, actif) })

/** Comme dans l'ancien Tangara, une image qui manque à une animation est signalée, et le programme continue : elle a déjà les autres. */
function sansArreter({ monde }: Animation, action: () => void) {
  try {
    action()
  } catch (erreur) {
    if (!(erreur instanceof ErreurTangara)) throw erreur
    monde.avertir(`${erreur.titre[0]!.toUpperCase()}${erreur.titre.slice(1)}.`, erreur.aide)
  }
}

export const COMMANDES_ANIMATION: Commande<Animation>[] = [
  { nom: 'allerA', description: 'Va jusqu\'à ce point.', parametres: [entier('x'), entier('y')], exemple: 'allerA(300, 200)', executer: (a, [x, y]) => a.aller(x, y) },
  simple('avancerToujours', 'Avance sans s\'arrêter.', (a) => a.avancerToujours('droite')),
  simple('reculerToujours', 'Recule sans s\'arrêter.', (a) => a.avancerToujours('gauche')),
  simple('monterToujours', 'Monte sans s\'arrêter.', (a) => a.avancerToujours('haut')),
  simple('descendreToujours', 'Descend sans s\'arrêter.', (a) => a.avancerToujours('bas')),
  simple('arrêter', 'S\'arrête.', (a) => a.arreter()),
  simple('suspendre', 'Fait une pause.', (a) => a.suspendre()),
  simple('reprendre', 'Repart après une pause.', (a) => a.reprendre()),
  { nom: 'définirVitesse', description: 'Choisit la vitesse, de 0 (immobile) à 100 (très rapide). Au départ, elle est de 50.', parametres: [entier('vitesse')], exemple: 'définirVitesse(80)', executer: (a, [vitesse]) => a.choisirVitesse(vitesse) },
  ouiNon('suivreSouris', 'Permet de déplacer l\'objet à la souris.', (a, actif) => a.suivreSouris(actif)),
  simple('récupérerDirection', 'Donne "haut", "bas", "gauche", "droite", ou un mélange comme "haut gauche".', (a) => a.lireDirection(false)),
  simple('récupérerDirectionPrécédente', 'Donne la direction d\'avant le dernier changement.', (a) => a.lireDirection(true)),
  { nom: 'ajouterImage', description: 'Ajoute une image. Elle porte le nom de son fichier.', parametres: [NOM], exemple: 'ajouterImage("soleil.png")', executer: (a, [nom]) => sansArreter(a, () => a.ajouterImage(nom, nom)) },
  { nom: 'ajouterImage', description: 'Ajoute une image et lui donne un nom.', parametres: [{ nom: 'fichier', type: 'texte' }, NOM], exemple: 'ajouterImage("soleil.png", "jour")', executer: (a, [fichier, nom]) => sansArreter(a, () => a.ajouterImage(fichier, nom)) },
  { nom: 'afficherImage', description: 'Montre l\'image qui porte ce nom.', parametres: [NOM], exemple: 'afficherImage("jour")', executer: (a, [nom]) => sansArreter(a, () => a.afficher(nom)) },
  simple('afficherImageSuivante', 'Montre l\'image suivante.', (a) => a.afficherVoisine(1)),
  simple('afficherImagePrécédente', 'Montre l\'image précédente.', (a) => a.afficherVoisine(-1)),
  ouiNon('bouclerImages', 'Avec true, la première image vient après la dernière.', (a, actif) => void (a.boucler = actif)),
  { nom: 'supprimerImage', description: 'Retire une image.', parametres: [NOM], exemple: 'supprimerImage("jour")', executer: (a, [nom]) => sansArreter(a, () => a.supprimerImage(nom)) },
  simple('récupérerNomImage', 'Donne le nom de l\'image affichée.', (a) => a.nomImage()),
  { nom: 'couleurTransparente', description: 'Rend une couleur des images transparente.', parametres: [{ nom: 'couleur', type: 'texte' }], exemple: 'couleurTransparente("blanc")', executer: (a, [couleur]) => a.rendreTransparente(lireCouleur(couleur)) },
  { nom: 'définirTransparence', description: 'Rend l\'image transparente, de 0 (visible) à 100 (invisible).', parametres: [entier('transparence')], exemple: 'définirTransparence(50)', executer: (a, [valeur]) => a.definirTransparence(valeur) },
  simple('cacher', 'Cache l\'objet. Il ne touche plus les autres.', (a) => a.montrer(false)),
  simple('montrer', 'Montre l\'objet à nouveau.', (a) => a.montrer(true)),
  ...commandesEvenement<Animation>('siClic', 'clic', 'Quand on clique dessus.', 'tangara.écrire("clic")'),
  ...commandesEvenement<Animation>('siArrêtClic', 'arrêtClic', 'Quand on relâche le bouton de la souris.', 'tangara.écrire("fini")'),
  ...commandesEvenement<Animation>('siCollision', 'collision', 'Quand l\'objet touche une autre animation ou un promeneur.', 'tangara.écrire("aïe")'),
  { nom: 'siCollisionAvec', description: 'Quand il touche cet objet, ou un objet de cette Liste.', parametres: [{ nom: 'objet', type: 'tout' }, { nom: 'commande', type: 'texte' }], exemple: 'siCollisionAvec(mur, "tangara.écrire("aïe")")', executer: (a, [objet, commande]) => a.siCollisionAvec(objet, commande, null) },
  { nom: 'siCollisionAvec', description: 'Quand il touche cet objet, ou un objet de cette Liste. Le témoin garde les détails.', parametres: [{ nom: 'objet', type: 'tout' }, { nom: 'commande', type: 'texte' }, TEMOIN], exemple: 'siCollisionAvec(mur, "tangara.écrire("aïe")", témoin)', executer: (a, [objet, commande, temoin]) => a.siCollisionAvec(objet, commande, lireTemoin(temoin)) },
  ...commandesEvenement<Animation>('siHorsEcran', 'horsEcran', 'Quand l\'objet sort de l\'écran.', 'tangara.écrire("sorti")'),
  ...commandesEvenement<Animation>('siMouvement', 'mouvement', 'Quand l\'objet bouge.', 'tangara.écrire("je bouge")'),
  ...commandesEvenement<Animation>('siArrêt', 'arrêt', 'Quand l\'objet s\'arrête.', 'tangara.écrire("arrivé")'),
  ...commandesEvenement<Animation>('siChangementDirection', 'changementDirection', 'Quand l\'objet change de direction.', 'tangara.écrire("je tourne")'),
  ...commandesEvenement<Animation>('siChangementImage', 'changementImage', 'Quand son image change.', 'tangara.écrire("nouvelle image")'),
  ...COMMANDES_EVENEMENTS,
  ...['afficherZoneCollision', 'afficherMarges'].map((nom) => ouiNon(nom, 'Montre la zone qui compte pour les collisions.', (a, actif) => a.montrerZone(actif))),
  { nom: 'définirMarges', description: 'Rétrécit la zone qui compte pour les collisions.', parametres: [entier('haut'), entier('bas'), entier('gauche'), entier('droite')], exemple: 'définirMarges(5, 10, 20, 30)', executer: (a, [haut, bas, gauche, droite]) => a.definirMarges(haut, bas, gauche, droite) },
  { nom: 'définirRectangleCollision', description: 'Choisit un rectangle pour les collisions : son coin, sa largeur et sa hauteur.', parametres: [entier('x'), entier('y'), entier('largeur'), entier('hauteur')], exemple: 'définirRectangleCollision(0, 0, 100, 80)', executer: (a, [x, y, largeur, hauteur]) => a.definirZone({ forme: 'rectangle', x, y, largeur, hauteur }) },
  { nom: 'définirEllipseCollision', description: 'Choisit un ovale pour les collisions : son centre, sa largeur et sa hauteur.', parametres: [entier('x'), entier('y'), entier('largeur'), entier('hauteur')], exemple: 'définirEllipseCollision(50, 40, 100, 80)', executer: (a, [x, y, largeur, hauteur]) => a.definirZone({ forme: 'ovale', x: x - largeur / 2, y: y - hauteur / 2, largeur, hauteur }) },
  simple('récupérerObjetRencontré', 'Donne le dernier objet touché.', (a) => a.derniereCollision()?.rencontre ?? null),
  simple('récupérerCoordonnéeCollisionX', 'Donne l\'endroit de la dernière collision, vers la droite.', (a) => a.derniereCollision()?.x ?? 0),
  simple('récupérerCoordonnéeCollisionY', 'Donne l\'endroit de la dernière collision, vers le bas.', (a) => a.derniereCollision()?.y ?? 0),
  { nom: 'récupérerObjetsChevauchés', description: 'Range dans une Liste tous les objets touchés.', parametres: [{ nom: 'liste', type: 'tout' }], exemple: 'récupérerObjetsChevauchés(liste)', executer: (a, [liste]) => a.rangerTouches(liste) },
  simple('récupérerCoordonnéeX', 'Donne la place de l\'objet, vers la droite.', (a) => a.x),
  simple('récupérerCoordonnéeY', 'Donne la place de l\'objet, vers le bas.', (a) => a.y),
  ...COMMANDES_TAILLE,
  ...COMMANDES_COMMUNES,
]

export const CLASSE_ANIMATION: Classe = {
  nom: 'Animation',
  description: 'Des images qui se déplacent toutes seules et réagissent.',
  constructeurs: [{ parametres: [NOM], exemple: 'new Animation("etoile.gif")' }, { parametres: [], exemple: 'new Animation()' }],
  commandes: COMMANDES_ANIMATION,
}
