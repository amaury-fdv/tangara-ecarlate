import type { Classe, Commande } from '../langage'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { lireCouleur } from './couleurs'
import type { Monde } from './monde'

type Coin = [number, number]

abstract class Figure extends ObjetSimple {
  /** Comme dans l'ancien Tangara : blanc, avec un trait noir. */
  private couleur = '#ffffff'
  protected coins: Coin[] | null = null

  constructor(monde: Monde) {
    super(monde, 50, 50)
  }

  colorier(couleur: string) {
    this.couleur = couleur
    this.monde.change = true
  }

  /** Place la figure pour que ses coins soient exactement là. */
  protected etendre(sommets: Coin[]) {
    const [xs, ys] = [sommets.map(([x]) => x), sommets.map(([, y]) => y)]
    this.placer(Math.min(...xs), Math.min(...ys))
    this.dimensionner(Math.max(...xs) - this.x + 1, Math.max(...ys) - this.y + 1)
  }

  dessiner() {
    return { ...this.place(), genre: 'figure' as const, couleur: this.couleur, coins: this.coins }
  }
}

export class Cercle extends Figure {
  readonly classe = CLASSE_CERCLE

  constructor(monde: Monde, valeurs: number[]) {
    super(monde)
    const [x, y, rayon] = valeurs
    if (rayon === undefined) return
    this.definirRayon(rayon)
    this.centrer(x!, y!)
  }

  /** Le coin en haut à gauche ne bouge pas, comme dans l'ancien Tangara. */
  definirRayon(rayon: number) {
    this.dimensionner(Math.max(0, rayon) * 2 + 1, Math.max(0, rayon) * 2 + 1)
  }

  centrer(x: number, y: number) {
    this.placer(x - Math.trunc((this.largeur - 1) / 2), y - Math.trunc((this.hauteur - 1) / 2))
  }
}

export class Rectangle extends Figure {
  readonly classe = CLASSE_RECTANGLE

  constructor(monde: Monde, valeurs: number[]) {
    super(monde)
    this.coins = [[0, 0], [1, 0], [1, 1], [0, 1]]
    if (valeurs.length > 0) this.definirSommets(valeurs)
  }

  definirSommets([x1, y1, x2, y2]: number[]) {
    this.etendre([[x1!, y1!], [x2!, y2!]])
  }
}

export class Triangle extends Figure {
  readonly classe = CLASSE_TRIANGLE

  constructor(monde: Monde, valeurs: number[]) {
    super(monde)
    this.definirSommets(valeurs.length > 0 ? valeurs : [0, 0, 25, 25, 50, 0])
  }

  definirSommets([x1, y1, x2, y2, x3, y3]: number[]) {
    const sommets: Coin[] = [[x1!, y1!], [x2!, y2!], [x3!, y3!]]
    this.etendre(sommets)
    // Trois points alignés donnent une largeur ou une hauteur nulle.
    this.coins = sommets.map(([x, y]) => [(x - this.x) / Math.max(1, this.largeur - 1), (y - this.y) / Math.max(1, this.hauteur - 1)])
  }
}

const entiers = (...noms: string[]) => noms.map((nom) => ({ nom, type: 'entier' as const }))

const COMMANDES_FIGURE: Commande<Figure>[] = [
  { nom: 'définirCouleur', description: 'Change la couleur.', parametres: [{ nom: 'couleur', type: 'texte' }], exemple: 'définirCouleur("rouge")', executer: (f, [couleur]) => f.colorier(lireCouleur(couleur)) },
]
const COMMANDES_PLACE = [
  // Ici rien n'est caché : la figure s'étire.
  ...COMMANDES_TAILLE.map((c) => ({ ...c, description: c.nom.endsWith('Largeur') ? 'Change la largeur.' : 'Change la hauteur.' })),
  ...COMMANDES_COMMUNES,
]

export const CLASSE_CERCLE: Classe = {
  nom: 'Cercle',
  description: 'Un disque de couleur.',
  constructeurs: [{ parametres: entiers('x du centre', 'y du centre', 'rayon'), exemple: 'new Cercle(200, 240, 80)' }, { parametres: [], exemple: 'new Cercle()' }],
  commandes: [
    ...COMMANDES_FIGURE,
    { nom: 'définirRayon', description: 'Change la distance du centre au bord.', parametres: entiers('rayon'), exemple: 'définirRayon(60)', executer: (c: Cercle, [rayon]) => c.definirRayon(rayon) },
    { nom: 'définirPositionCentre', description: 'Place le centre sur ce point.', parametres: entiers('x', 'y'), exemple: 'définirPositionCentre(320, 240)', executer: (c: Cercle, [x, y]) => c.centrer(x, y) },
    ...COMMANDES_PLACE,
  ],
}

const DEUX_COINS = entiers('x1', 'y1', 'x2', 'y2')
export const CLASSE_RECTANGLE: Classe = {
  nom: 'Rectangle',
  description: 'Un rectangle de couleur.',
  constructeurs: [{ parametres: DEUX_COINS, exemple: 'new Rectangle(100, 120, 300, 240)' }, { parametres: [], exemple: 'new Rectangle()' }],
  commandes: [
    ...COMMANDES_FIGURE,
    { nom: 'définirPositionsSommets', description: 'Choisit deux coins opposés.', parametres: DEUX_COINS, exemple: 'définirPositionsSommets(40, 40, 600, 440)', executer: (r: Rectangle, valeurs) => r.definirSommets(valeurs) },
    ...COMMANDES_PLACE,
  ],
}

const TROIS_COINS = entiers('x1', 'y1', 'x2', 'y2', 'x3', 'y3')
export const CLASSE_TRIANGLE: Classe = {
  nom: 'Triangle',
  description: 'Un triangle de couleur.',
  constructeurs: [{ parametres: TROIS_COINS, exemple: 'new Triangle(320, 60, 160, 220, 480, 220)' }, { parametres: [], exemple: 'new Triangle()' }],
  commandes: [
    ...COMMANDES_FIGURE,
    { nom: 'définirPositionsSommets', description: 'Choisit les trois sommets.', parametres: TROIS_COINS, exemple: 'définirPositionsSommets(200, 60, 160, 220, 480, 220)', executer: (t: Triangle, valeurs) => t.definirSommets(valeurs) },
    ...COMMANDES_PLACE,
  ],
}
