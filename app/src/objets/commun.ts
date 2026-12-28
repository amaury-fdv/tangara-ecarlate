import { ErreurTangara, type Classe, type Commande } from '../langage'
import type { Dessin } from '../moteur/protocole'
import type { Monde, ObjetVisible } from './monde'

export interface ObjetPlace extends ObjetVisible {
  readonly monde: Monde
  largeur: number
  hauteur: number
  /** Déplace l'objet par rapport à sa position actuelle. */
  deplacer(dx: number, dy: number): void
  /** Met l'objet à un endroit précis, tout de suite. */
  placer(x: number | null, y: number | null): void
  /** Où il sera à la fin de son déplacement. */
  arrivee?(): { x: number; y: number }
}

/** Déplace l'objet, et prévient l'élève s'il ne le voit plus. */
function bouger(o: ObjetPlace, deplacer: () => void) {
  const { vue } = o.monde
  const ecran = o.monde.ecran()
  const [largeur, hauteur] = [Math.max(ecran.largeur, vue.largeur), Math.max(ecran.hauteur, vue.hauteur)]
  const dehors = () => {
    const { x, y } = o.arrivee?.() ?? o as ObjetPlace & { x: number; y: number }
    return x >= largeur || y >= hauteur || x + o.largeur <= 0 || y + o.hauteur <= 0 ? `${Math.round(x)}, ${Math.round(y)}` : null
  }
  const avant = dehors()
  deplacer()
  const place = dehors()
  if (avant || !place || !o.visible) return
  o.monde.avertir(`${o.monde.nomDe(o) ?? `Un objet ${o.classe.nom}`} est sorti de l'écran.`, `Sa position est ${place}. L'écran va de 0 à ${largeur} en largeur, et de 0 à ${hauteur} en hauteur.`)
}

const deplacement = (nom: string, description: string, sensX: number, sensY: number): Commande<ObjetPlace> => ({
  nom,
  description,
  parametres: [{ nom: 'distance', type: 'entier' }],
  exemple: `${nom}(100)`,
  // Une animation avance peu à peu : elle a siHorsEcran.
  executer: (o, [distance]) => (o.bouger ? o.deplacer(sensX * distance, sensY * distance) : bouger(o, () => o.deplacer(sensX * distance, sensY * distance))),
})

/** Change la place de l'objet à l'écran. Ce qui dépasse n'est plus dessiné. */
export interface ObjetRognable extends ObjetPlace {
  dimensionner(largeur: number | null, hauteur: number | null): void
}

export const COMMANDES_TAILLE: Commande<ObjetRognable>[] = [
  {
    nom: 'définirLargeur',
    description: 'Change la largeur de la place réservée à l\'objet. Ce qui dépasse est caché.',
    parametres: [{ nom: 'largeur', type: 'entier' }],
    exemple: 'définirLargeur(200)',
    executer: (o, [largeur]) => o.dimensionner(largeur, null),
  },
  {
    nom: 'définirHauteur',
    description: 'Change la hauteur de la place réservée à l\'objet. Ce qui dépasse est caché.',
    parametres: [{ nom: 'hauteur', type: 'entier' }],
    exemple: 'définirHauteur(200)',
    executer: (o, [hauteur]) => o.dimensionner(null, hauteur),
  },
]

/** Un objet visible qui se déplace d'un coup. Il reste à écrire son dessin. */
export abstract class ObjetSimple implements ObjetRognable {
  abstract readonly classe: Classe
  readonly id: number
  readonly monde: Monde
  visible = true
  x = 0
  y = 0
  largeur: number
  hauteur: number

  constructor(monde: Monde, largeur: number, hauteur: number) {
    this.monde = monde
    this.id = monde.numero()
    this.largeur = largeur
    this.hauteur = hauteur
    monde.ajouter(this)
  }

  abstract dessiner(): Dessin

  protected place() {
    return { id: this.id, nom: null, classe: this.classe.nom, x: this.x, y: this.y, largeur: this.largeur, hauteur: this.hauteur }
  }

  dimensionner(largeur: number | null, hauteur: number | null) {
    if (largeur !== null) this.largeur = Math.max(1, largeur)
    if (hauteur !== null) this.hauteur = Math.max(1, hauteur)
    this.monde.change = true
  }

  deplacer(dx: number, dy: number) {
    this.placer(this.x + dx, this.y + dy)
  }

  placer(x: number | null, y: number | null) {
    if (x !== null) this.x = x
    if (y !== null) this.y = y
    this.monde.change = true
  }
}

/** Les commandes que l'élève range dans un objet pour plus tard. */
export class Commandes {
  liste: string[] = []

  ajouter(commande: string) {
    if (this.liste.length >= COMMANDES_MAX) throw new ErreurTangara('cet objet a trop de commandes', `Tangara en accepte ${COMMANDES_MAX}. Vérifie que ta boucle s'arrête bien.`)
    this.liste.push(commande)
  }

  vider() {
    this.liste = []
  }
}
const COMMANDES_MAX = 100

/** Commandes que tous les objets visibles comprennent. */
export const COMMANDES_COMMUNES: Commande<ObjetPlace>[] = [
  deplacement('avancer', 'Va vers la droite.', 1, 0),
  deplacement('reculer', 'Va vers la gauche.', -1, 0),
  deplacement('monter', 'Va vers le haut.', 0, -1),
  deplacement('descendre', 'Va vers le bas.', 0, 1),
  {
    nom: 'définirPosition',
    description: 'Place l\'objet tout de suite à un endroit de l\'écran.',
    parametres: [{ nom: 'x', type: 'entier' }, { nom: 'y', type: 'entier' }],
    exemple: 'définirPosition(200, 100)',
    executer: (o, [x, y]) => bouger(o, () => o.placer(x, y)),
  },
  {
    nom: 'définirCoordonnéeX',
    description: 'Change la position horizontale. 0 est le bord gauche.',
    parametres: [{ nom: 'x', type: 'entier' }],
    exemple: 'définirCoordonnéeX(200)',
    executer: (o, [x]) => bouger(o, () => o.placer(x, null)),
  },
  {
    nom: 'définirCoordonnéeY',
    description: 'Change la position verticale. 0 est le haut de l\'écran.',
    parametres: [{ nom: 'y', type: 'entier' }],
    exemple: 'définirCoordonnéeY(100)',
    executer: (o, [y]) => bouger(o, () => o.placer(null, y)),
  },
  {
    nom: 'récupérerLargeur',
    description: 'Donne la largeur de l\'objet.',
    parametres: [],
    exemple: 'récupérerLargeur()',
    executer: (o) => o.largeur,
  },
  {
    nom: 'récupérerHauteur',
    description: 'Donne la hauteur de l\'objet.',
    parametres: [],
    exemple: 'récupérerHauteur()',
    executer: (o) => o.hauteur,
  },
  {
    nom: 'supprimer',
    description: 'Enlève l\'objet de l\'écran.',
    parametres: [],
    exemple: 'supprimer()',
    executer: (o) => o.monde.retirer(o),
  },
]
