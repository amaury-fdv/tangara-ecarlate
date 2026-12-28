import { ErreurTangara, nomProche, type Classe } from '../langage'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { lireCouleur } from './couleurs'
import type { Monde } from './monde'

interface Point {
  x: number
  y: number
  couleur: string
}

const STYLES = ['lignes', 'points', 'lignes et points', 'boucle']
const POINTS_MAX = 2000
const TAILLE_MAX = 50

/** Des points reliés, avec deux axes au milieu. L'échelle s'adapte pour que tous les points se voient. */
export class Courbe extends ObjetSimple {
  readonly classe = CLASSE_COURBE
  private points: Point[] = []
  private couleur = '#ff0000'
  private style = STYLES[0]!
  private axes = true
  private rayon = 2

  constructor(monde: Monde) {
    super(monde, 480, 480)
  }

  /** `place` : avant quel point, à partir de 1. Null pour l'ajouter à la fin. */
  ajouter(x: number, y: number, place: number | null) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) throw new ErreurTangara('ce point n\'a pas de place sur la courbe', 'Un des deux nombres n\'existe pas, par exemple après une division par zéro.')
    if (this.points.length >= POINTS_MAX) throw new ErreurTangara('cette courbe a trop de points', `Tangara en accepte ${POINTS_MAX}. Vérifie que ta boucle s'arrête bien.`)
    if (place !== null && (place < 1 || place > this.points.length + 1)) throw new ErreurTangara(`il n'y a pas de place ${place}`, `Choisis un nombre de 1 à ${this.points.length + 1}.`)
    this.points.splice(place === null ? this.points.length : place - 1, 0, { x, y, couleur: this.couleur })
    this.monde.change = true
  }

  retirerDernier() {
    this.points.pop()
    this.monde.change = true
  }

  vider() {
    this.points = []
    this.monde.change = true
  }

  nombre() {
    return this.points.length
  }

  lire(numero: number): Point {
    const point = this.points[numero - 1]
    if (!point) throw new ErreurTangara(`il n'y a pas de point ${numero}`, this.points.length ? `Choisis un nombre de 1 à ${this.points.length}.` : 'La courbe n\'a encore aucun point.')
    return point
  }

  choisirStyle(nom: string) {
    const voulu = nom.trim().toLowerCase()
    if (!STYLES.includes(voulu)) {
      const proche = nomProche(nom, STYLES)
      throw new ErreurTangara(`le style "${nom}" n'existe pas`, proche ? `Tu voulais peut-être écrire "${proche}".` : `Choisis parmi ${STYLES.join(', ')}.`)
    }
    this.style = voulu
    this.monde.change = true
  }

  choisirCouleur(couleur: string) {
    this.couleur = couleur
  }

  grossir(rayon: number) {
    this.rayon = Math.max(1, Math.min(TAILLE_MAX, rayon))
    this.monde.change = true
  }

  montrerAxes(visibles: boolean) {
    this.axes = visibles
    this.monde.change = true
  }

  dessiner() {
    let bord = 1
    for (const { x, y } of this.points) bord = Math.max(bord, Math.floor(Math.max(Math.abs(x), Math.abs(y))) + 1)
    const arrondi = (n: number) => Math.round(n * 10) / 10
    const places = this.points.map(({ x, y, couleur }) => ({ x: arrondi((this.largeur * (x / bord + 1)) / 2), y: arrondi((this.hauteur * (1 - y / bord)) / 2), couleur }))
    const seul = places.length === 1
    const ronds = seul || this.style.includes('points') ? places : []
    // Chaque trait a la couleur du point où il arrive.
    const traits: { couleur: string; points: string }[] = []
    if (!seul && this.style !== 'points') {
      const arrivees = this.style === 'boucle' && places.length > 0 ? [...places, places[0]!] : places
      for (let n = 1; n < arrivees.length; n++) {
        const [de, a] = [arrivees[n - 1]!, arrivees[n]!]
        const dernier = traits.at(-1)
        if (dernier?.couleur === a.couleur) dernier.points += ` ${a.x},${a.y}`
        else traits.push({ couleur: a.couleur, points: `${de.x},${de.y} ${a.x},${a.y}` })
      }
    }
    return { ...this.place(), genre: 'courbe' as const, axes: this.axes, rayon: this.rayon, traits, ronds }
  }
}

const NUMERO = { nom: 'numéro', type: 'entier' as const }
const POINT = [{ nom: 'x', type: 'nombre' as const }, { nom: 'y', type: 'nombre' as const }]

export const CLASSE_COURBE: Classe = {
  nom: 'Courbe',
  description: 'Des points reliés, pour un graphique ou une forme.',
  constructeurs: [{ parametres: [], exemple: 'new Courbe()' }],
  commandes: [
    { nom: 'ajouterPoint', description: 'Ajoute un point à la fin. Le point 0, 0 est au milieu, et y compte vers le haut.', parametres: POINT, exemple: 'ajouterPoint(3, 5)', executer: (c: Courbe, [x, y]) => c.ajouter(x, y, null) },
    { nom: 'insérerPoint', description: 'Ajoute un point avant celui qui porte ce numéro.', parametres: [...POINT, NUMERO], exemple: 'insérerPoint(2, 4, 1)', executer: (c: Courbe, [x, y, numero]) => c.ajouter(x, y, numero) },
    { nom: 'effacerDernierPoint', description: 'Retire le dernier point.', parametres: [], exemple: 'effacerDernierPoint()', executer: (c: Courbe) => c.retirerDernier() },
    { nom: 'effacerPoints', description: 'Retire tous les points.', parametres: [], exemple: 'effacerPoints()', executer: (c: Courbe) => c.vider() },
    { nom: 'récupérerNombreDePoints', description: 'Donne le nombre de points.', parametres: [], exemple: 'récupérerNombreDePoints()', executer: (c: Courbe) => c.nombre() },
    { nom: 'récupérerCoordonnéeX', description: 'Donne le premier nombre d\'un point.', parametres: [NUMERO], exemple: 'récupérerCoordonnéeX(1)', executer: (c: Courbe, [numero]) => c.lire(numero).x },
    { nom: 'récupérerCoordonnéeY', description: 'Donne le second nombre d\'un point.', parametres: [NUMERO], exemple: 'récupérerCoordonnéeY(1)', executer: (c: Courbe, [numero]) => c.lire(numero).y },
    { nom: 'définirStyle', description: `Choisit le tracé : ${STYLES.join(', ')}.`, parametres: [{ nom: 'style', type: 'texte' }], exemple: 'définirStyle("points")', executer: (c: Courbe, [style]) => c.choisirStyle(style) },
    { nom: 'définirCouleur', description: 'Choisit la couleur des prochains points.', parametres: [{ nom: 'couleur', type: 'texte' }], exemple: 'définirCouleur("bleu")', executer: (c: Courbe, [couleur]) => c.choisirCouleur(lireCouleur(couleur)) },
    { nom: 'définirTaillePoint', description: 'Change la taille des points.', parametres: [{ nom: 'taille', type: 'entier' }], exemple: 'définirTaillePoint(6)', executer: (c: Courbe, [taille]) => c.grossir(taille) },
    { nom: 'montrerAxes', description: 'Avec true, montre les axes. Avec false, les cache.', parametres: [{ nom: 'visibles', type: 'booleen' }], exemple: 'montrerAxes(false)', executer: (c: Courbe, [visibles]) => c.montrerAxes(visibles) },
    ...COMMANDES_TAILLE,
    ...COMMANDES_COMMUNES,
  ],
}
