import { ErreurTangara, type Classe, type Commande, type Valeur } from '../langage'
import type { Dessin, EtapeSouris, FichierImage } from '../moteur/protocole'
import { Animation, COMMANDES_ANIMATION, EVENEMENTS, type Sens, SENS } from './animation'
import { COMMANDES_COMMUNES, ObjetSimple } from './commun'
import { lireCouleur } from './couleurs'
import { commandesEvenement } from './evenements'
import { chercherImage } from './images'
import type { Monde } from './monde'

interface Point {
  x: number
  y: number
}

/** Une ligne dessinée dans une image. Ce qui est blanc ou transparent n'en fait pas partie. */
export class Chemin extends ObjetSimple {
  readonly classe: Classe = CLASSE_CHEMIN
  /** Les chemins où un suiveur peut continuer. */
  readonly associes = new Set<Chemin>()
  private fichier: FichierImage | null = null
  private couleurTransparente: string | null = null
  private cache = false

  constructor(monde: Monde, image: string | null) {
    super(monde, 50, 50)
    if (image === null) return
    try {
      this.charger(image)
    } catch (erreur) {
      monde.retirer(this)
      throw erreur
    }
  }

  charger(nom: string) {
    this.fichier = chercherImage(this.monde, nom)
    this.dimensionner(this.fichier.largeur, this.fichier.hauteur)
    // Demandé tout de suite : il sera prêt quand un suiveur en aura besoin.
    this.attend()
  }

  rendreTransparente(couleur: string) {
    this.couleurTransparente = couleur
    this.monde.change = true
    this.attend()
  }

  /** Un chemin caché se suit quand même. */
  montrer(visible: boolean) {
    this.cache = !visible
    this.monde.change = true
  }

  associer(autre: Valeur) {
    const chemin = lireChemin(autre, 'associerChemin')
    if (chemin === this) throw new ErreurTangara('un chemin ne peut pas être associé à lui-même', 'Donne un autre objet Chemin.')
    this.associes.add(chemin)
    chemin.associes.add(this)
  }

  /** Le blanc ne compte jamais. Une couleur transparente ne compte plus non plus. */
  private masques() {
    if (!this.fichier) return []
    return [...new Set(['#ffffff', this.couleurTransparente ?? '#ffffff'])].map((couleur) => this.monde.masque(this.fichier!, couleur))
  }

  /** Vrai tant qu'on ne sait pas où passe le chemin. */
  attend(): boolean {
    return this.masques().includes(null)
  }

  /** Un chemin supprimé ne se suit plus. */
  existe(): boolean {
    return this.monde.chercher(this.id) === this
  }

  passePar(x: number, y: number): boolean {
    return this.fichier !== null && this.masques().every((masque) => masque !== null && masque.plein(x - this.x, y - this.y))
  }

  dessiner(): Dessin {
    return {
      ...this.place(), genre: 'image', fichier: this.cache ? null : this.fichier, couleur: null, transparence: 0, couleurTransparente: this.couleurTransparente,
      encadre: false, zone: null, masque: false, souris: null,
    }
  }
}

function lireChemin(valeur: Valeur, commande: string): Chemin {
  if (valeur instanceof Chemin) return valeur
  throw new ErreurTangara(`${commande} attend un objet Chemin`, 'Crée-le avant : route = new Chemin("route.png");')
}

// Mêmes réglages que l'ancien Tangara.
/** Le suiveur cherche la suite du chemin sur un carré autour de lui, au moins à cette distance. */
const DISTANCE_MIN = 5
/** Sa direction se mesure sur cette longueur, pour ne pas trembler avec le dessin. */
const RECUL = 10
/** Au bout d'une pointe plus étroite que cela, il s'arrête au lieu de revenir sur ses pas. */
const POINTE = Math.PI / 4
const TOUR = 2 * Math.PI
const DIRECTIONS = ['droite', 'haut droite', 'haut', 'haut gauche', 'gauche', 'bas gauche', 'bas', 'bas droite']

/** L'angle d'un déplacement, de 0 à un tour. À l'écran, y grandit vers le bas. */
const angle = (p: Point) => (TOUR + Math.atan2(-p.y, p.x)) % TOUR
/** De combien tourner pour aller de l'angle b à l'angle a, toujours dans le même sens. */
const tourVers = (a: number, b: number) => (TOUR + a - b) % TOUR
const ecart = (a: number, b: number) => Math.min(tourVers(a, b), TOUR - tourVers(a, b))
const entre = (depart: Point, arrivee: Point): Point => ({ x: arrivee.x - depart.x, y: arrivee.y - depart.y })
const approcher = (ici: number, but: number, pas: number) => ici + Math.max(-pas, Math.min(pas, but - ici))

/** Une animation qui reste sur un chemin. */
export class Suiveur extends Animation {
  override readonly classe: Classe = CLASSE_SUIVEUR
  private chemin: Chemin | null = null
  /** Ce qui reste à parcourir, si le mouvement s'arrête tout seul. */
  private distance = 0
  /** Où il va, et où il allait au pas d'avant. */
  private vecteur: Point = { x: 1, y: 0 }
  private vecteurAvant: Point = { x: 0, y: 0 }
  /** Au départ, il se met d'abord sur le chemin. */
  private depart = false
  /** Ses dernières places, la plus récente à la fin. */
  private passees: Point[] = []
  private directionVue = ''
  /** Il allait toujours de l'avant quand le chemin s'est terminé : demiTour le fait repartir. */
  private bout: Sens | null = null
  /** Les chemins qu'il traverse en ce moment : un croisement n'est annoncé qu'une fois. */
  private readonly croises = new Set<Chemin>()

  constructor(monde: Monde, image: string | null) {
    super(monde, image, [...EVENEMENTS, 'croisement'])
  }

  private centre(): Point {
    return { x: this.x + Math.trunc(this.largeur / 2), y: this.y + Math.trunc(this.hauteur / 2) }
  }

  private coin(centre: Point): Point {
    return { x: centre.x - Math.trunc(this.largeur / 2), y: centre.y - Math.trunc(this.hauteur / 2) }
  }

  placerCentre(x: number, y: number) {
    const coin = this.coin({ x, y })
    this.placer(coin.x, coin.y)
  }

  /** Une image d'une autre taille garde le même centre : il reste sur le chemin. */
  override afficher(nom: string) {
    const [avant, premiere] = [this.centre(), this.nomImage() === '']
    super.afficher(nom)
    if (premiere) return
    const { x, y } = this.coin(avant)
    if (x !== this.x || y !== this.y) this.mettre(x, y)
  }

  choisirChemin(valeur: Valeur) {
    this.chemin = lireChemin(valeur, 'définirChemin')
    this.croises.clear()
  }

  lireChemin(): Chemin | null {
    if (!this.chemin) this.monde.ecrire('Ce suiveur n\'a pas encore de chemin.')
    return this.chemin
  }

  // ----- Partir et s'arrêter -----

  private aUnChemin(): boolean {
    if (this.chemin) return true
    this.monde.avertir(`${this.monde.nomDe(this) ?? 'Ce suiveur'} n'a pas de chemin, il ne peut pas avancer.`, 'Choisis-le avant avec définirChemin(route).')
    return false
  }

  private partir(sens: Sens) {
    const [x, y] = SENS[sens]
    this.vecteur = { x, y }
    this.depart = true
    this.suspendue = false
    this.bout = null
    this.tourner(sens)
  }

  override avancerToujours(sens: Sens) {
    if (!this.aUnChemin()) return
    this.toujours = sens
    this.distance = 0
    this.partir(sens)
  }

  override deplacer(dx: number, dy: number) {
    const longueur = Math.abs(dx) + Math.abs(dy)
    if (longueur === 0 || !this.aUnChemin()) return
    this.toujours = null
    this.distance += longueur
    this.partir(dx > 0 ? 'droite' : dx < 0 ? 'gauche' : dy < 0 ? 'haut' : 'bas')
  }

  demiTour() {
    this.vecteur = { x: -this.vecteur.x, y: -this.vecteur.y }
    this.passees = []
    if (this.bout) this.toujours = this.bout
    this.bout = null
  }

  override bouge(): boolean {
    return !this.suspendue && (this.enAttente !== null || this.toujours !== null || this.distance > 0)
  }

  override arreter(bougeait = this.bouge()) {
    this.distance = 0
    this.bout = null
    super.arreter(bougeait)
  }

  override placer(x: number | null, y: number | null) {
    super.placer(x, y)
    this.passees = []
    this.croises.clear()
  }

  /** La souris le tire le long du chemin. */
  override souris(etape: EtapeSouris, x: number, y: number) {
    if (etape !== 'glisse') return super.souris(etape, x, y)
    if (!this.prise) return
    // Comme pour les autres animations, `prise` est l'endroit où on le tient.
    const centre = { x: x - this.prise.x - this.x, y: y - this.prise.y - this.y }
    const [dx, dy] = [Math.round(centre.x), Math.round(centre.y)]
    this.distance = 0
    if (Math.abs(dx) > Math.abs(dy)) this.deplacer(dx, 0)
    else this.deplacer(0, dy)
  }

  // ----- Suivre le chemin -----

  /** Le point du chemin le plus proche, en regardant dans huit directions. */
  private pointProche(chemin: Chemin): Point | null {
    const { x, y } = this.centre()
    const { largeur, hauteur } = this.monde.ecran()
    const loin = Math.max(x, largeur - x, y, hauteur - y)
    for (let d = 0; d < loin; d++) {
      for (const [sx, sy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, 1], [1, -1]] as const) {
        const p = { x: x + sx * d, y: y + sy * d }
        if (chemin.passePar(p.x, p.y)) return p
      }
    }
    return null
  }

  /** Les endroits où le chemin traverse un carré autour de ce point. */
  private suites(centre: Point, chemin: Chemin, distance: number): Point[] {
    const points: Point[] = []
    const essayer = (dx: number, dy: number) => {
      if (chemin.passePar(centre.x + dx, centre.y + dy)) points.push({ x: centre.x + dx, y: centre.y + dy })
    }
    for (let d = -distance; d <= distance; d++) essayer(d, -distance)
    for (let d = 1 - distance; d <= distance; d++) essayer(distance, d)
    for (let d = distance - 1; d >= -distance; d--) essayer(d, distance)
    for (let d = distance - 1; d > -distance; d--) essayer(-distance, d)
    return points
  }

  /** Le point le plus en face, à un quart de tour près. À égalité, celui qui prolonge le virage commencé. */
  private enFace(centre: Point, vers: Point, avant: Point, points: Point[]): Point | null {
    let choisi: Point | null = null
    let meilleur = Math.PI / 2
    let virage = TOUR
    for (const p of points) {
      const direction = angle(entre(centre, p))
      const difference = ecart(angle(vers), direction)
      const suite = tourVers(angle(avant), direction)
      if (difference > meilleur || (difference === meilleur && suite >= virage)) continue
      choisi = p
      meilleur = difference
      virage = suite
    }
    return choisi
  }

  private choisir(centre: Point, chemin: Chemin, points: Point[], distance: number, premier: boolean): Point | null {
    const devant = this.enFace(centre, this.vecteur, this.vecteurAvant, points)
    if (devant || premier) return devant
    // Rien en face : peut-être un virage serré. Il faut regarder un peu plus loin pour ne pas faire demi-tour.
    let choisi: Point | null = null
    let meilleur = Math.PI - POINTE
    for (const p of points) {
      let fin: Point | null = p
      for (let n = 0; n < Math.trunc(RECUL / distance) && fin; n++) {
        const direction = entre(centre, fin)
        fin = this.enFace(fin, direction, direction, this.suites(fin, chemin, distance))
      }
      if (!fin) continue
      const difference = ecart(angle(this.vecteur), angle(entre(centre, fin)))
      if (difference >= meilleur) continue
      choisi = p
      meilleur = difference
    }
    return choisi
  }

  /** Passe sur un chemin associé. Celui qu'il quitte n'est pas un croisement. */
  private changer(chemin: Chemin) {
    if (this.chemin && this.chemin !== chemin) this.croises.add(this.chemin)
    this.chemin = chemin
  }

  protected override voyager() {
    if (!this.bouge() || !this.chemin) return
    const chemins = [this.chemin, ...this.chemin.associes].filter((c) => c.existe())
    if (chemins.some((c) => c.attend())) return
    const premier = this.depart
    if (premier) {
      this.depart = false
      this.passees = []
      for (const chemin of chemins) {
        const proche = this.pointProche(chemin)
        if (!proche) continue
        this.changer(chemin)
        this.poser(proche)
        break
      }
    }
    const centre = this.centre()
    const distance = Math.max(DISTANCE_MIN, this.pas())
    let trouve = false
    for (const chemin of chemins) {
      const points = this.suites(centre, chemin, distance)
      if (points.length === 0) continue
      trouve = true
      const suite = this.choisir(centre, chemin, points, distance, premier)
      if (!suite) continue
      this.changer(chemin)
      const { x, y } = this.coin({ x: approcher(centre.x, suite.x, this.pas()), y: approcher(centre.y, suite.y, this.pas()) })
      if (this.toucher(x, y)) this.enAttente = { x, y }
      else this.arriver(x, y)
      return
    }
    if (trouve) return this.auBout()
    // Il n'est plus sur le chemin, par exemple parce que le chemin a bougé.
    const proche = chemins.includes(this.chemin) ? this.pointProche(this.chemin) : null
    if (proche && (proche.x !== centre.x || proche.y !== centre.y)) return this.poser(proche)
    this.monde.avertir(`${this.monde.nomDe(this) ?? 'Un suiveur'} ne trouve pas son chemin.`, 'Place-le sur le chemin avec définirPositionCentre(x, y).')
    this.arreter()
  }

  private auBout() {
    const sens = this.toujours
    this.arreter()
    this.bout = sens
  }

  private poser(centre: Point) {
    const { x, y } = this.coin(centre)
    this.mettre(x, y)
  }

  protected override arriver(x: number, y: number) {
    const avant = this.centre()
    this.mettre(x, y)
    this.but = { x, y }
    const ici = this.centre()
    this.passees.push(avant)
    const recul = Math.trunc(RECUL / Math.max(DISTANCE_MIN, this.pas()))
    const vecteur = entre(this.passees.at(-1 - recul) ?? avant, ici)
    if (vecteur.x !== 0 || vecteur.y !== 0) {
      this.vecteurAvant = this.vecteur
      this.vecteur = vecteur
    }
    if (this.passees.length > RECUL) this.passees.shift()
    // Une direction compte si elle dure : le dessin d'un chemin n'est jamais parfaitement droit.
    const direction = DIRECTIONS[Math.round((angle(this.vecteur) * DIRECTIONS.length) / TOUR) % DIRECTIONS.length]!
    if (direction === this.directionVue) this.tourner(direction)
    this.directionVue = direction
    this.evenements.declencher('mouvement', this.details())
    this.chercherCroisement(avant, ici)
    if (this.toujours) return
    this.distance = Math.max(0, this.distance - Math.max(Math.abs(ici.x - avant.x), Math.abs(ici.y - avant.y)))
    if (this.distance === 0) this.finir()
  }

  private chercherCroisement(depart: Point, arrivee: Point) {
    if (!this.evenements.ecoute('croisement')) return
    const autres = this.monde.tous().filter((o): o is Chemin => o instanceof Chemin && o !== this.chemin)
    const longueur = Math.max(Math.abs(arrivee.x - depart.x), Math.abs(arrivee.y - depart.y))
    for (const autre of autres) {
      let lieu: Point | null = null
      for (let n = 1; n <= longueur && !lieu; n++) {
        const p = { x: approcher(depart.x, arrivee.x, n), y: approcher(depart.y, arrivee.y, n) }
        if (autre.passePar(p.x, p.y)) lieu = p
      }
      if (!lieu) this.croises.delete(autre)
      else if (!this.croises.has(autre)) {
        this.croises.add(autre)
        this.evenements.declencher('croisement', this.details({ ...lieu, rencontre: autre }))
      }
    }
  }
}

const NOM = [{ nom: 'nom', type: 'texte' as const }]
const CHEMIN = [{ nom: 'chemin', type: 'tout' as const }]

const COMMANDES_CHEMIN: Commande<Chemin>[] = [
  { nom: 'chargerImage', description: 'Choisit l\'image du chemin.', parametres: NOM, exemple: 'chargerImage("route.png")', executer: (c, [nom]) => c.charger(nom) },
  { nom: 'couleurTransparente', description: 'Rend une couleur transparente. Ce qui reste est le chemin.', parametres: [{ nom: 'couleur', type: 'texte' }], exemple: 'couleurTransparente("blanc")', executer: (c, [couleur]) => c.rendreTransparente(lireCouleur(couleur)) },
  { nom: 'associerChemin', description: 'Permet aux suiveurs de passer d\'un chemin à l\'autre.', parametres: CHEMIN, exemple: 'associerChemin(sentier)', executer: (c, [chemin]) => c.associer(chemin) },
  { nom: 'cacher', description: 'Cache le chemin. Les suiveurs le suivent quand même.', parametres: [], exemple: 'cacher()', executer: (c) => c.montrer(false) },
  { nom: 'montrer', description: 'Montre le chemin à nouveau.', parametres: [], exemple: 'montrer()', executer: (c) => c.montrer(true) },
]

export const CLASSE_CHEMIN: Classe = {
  nom: 'Chemin',
  description: 'Une ligne dessinée dans une image, que les suiveurs peuvent suivre.',
  constructeurs: [{ parametres: NOM, exemple: 'new Chemin("route.png")' }, { parametres: [], exemple: 'new Chemin()' }],
  commandes: [...COMMANDES_CHEMIN, ...COMMANDES_COMMUNES],
}

const COMMANDES_SUIVEUR: Commande<Suiveur>[] = [
  { nom: 'définirChemin', description: 'Choisit le chemin à suivre.', parametres: CHEMIN, exemple: 'définirChemin(route)', executer: (s, [chemin]) => s.choisirChemin(chemin) },
  { nom: 'récupérerChemin', description: 'Donne le chemin qu\'il suit.', parametres: [], exemple: 'récupérerChemin()', executer: (s) => s.lireChemin() },
  { nom: 'définirPositionCentre', description: 'Place le milieu du suiveur sur ce point.', parametres: [{ nom: 'x', type: 'entier' }, { nom: 'y', type: 'entier' }], exemple: 'définirPositionCentre(50, 200)', executer: (s, [x, y]) => s.placerCentre(x, y) },
  { nom: 'demiTour', description: 'Repart dans l\'autre sens.', parametres: [], exemple: 'demiTour()', executer: (s) => s.demiTour() },
  { nom: 'estEnArrêt', description: 'Dit s\'il est arrêté.', parametres: [], exemple: 'estEnArrêt()', executer: (s) => !s.bouge() },
  ...commandesEvenement<Suiveur>('siCroisement', 'croisement', 'Quand il croise un autre chemin.', 'tangara.écrire("croisement")'),
]

export const CLASSE_SUIVEUR: Classe = {
  nom: 'Suiveur',
  description: 'Une animation qui suit un chemin, comme une voiture sur une route.',
  constructeurs: [{ parametres: NOM, exemple: 'new Suiveur("voiture.png")' }, { parametres: [], exemple: 'new Suiveur()' }],
  // Il va seulement où passe son chemin : allerA n'aurait pas de sens.
  commandes: [...COMMANDES_SUIVEUR, ...COMMANDES_ANIMATION.filter((c) => c.nom !== 'allerA')],
}
