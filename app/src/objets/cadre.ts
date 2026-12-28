import type { Classe } from '../langage'
import type { Dessin } from '../moteur/protocole'
import { COMMANDES_COMMUNES, type ObjetPlace } from './commun'
import { lireCouleur } from './couleurs'
import type { Monde } from './monde'

export const TAILLE_MIN_CADRE = 40

/** La partie de l'écran que montrera le programme exporté. Toujours dessiné sous les autres objets. */
export class Cadre implements ObjetPlace {
  readonly classe = CLASSE_CADRE
  readonly id: number
  readonly monde: Monde
  visible = true
  // Même taille de départ que dans l'ancien Tangara.
  largeur = 300
  hauteur = 100
  couleur: string | null = null
  private x = 0
  private y = 0

  constructor(monde: Monde) {
    this.monde = monde
    this.id = monde.numero()
    monde.ajouter(this)
    monde.cadres.add(this)
  }

  dimensionner(largeur: number | null, hauteur: number | null) {
    if (largeur !== null) this.largeur = Math.max(TAILLE_MIN_CADRE, largeur)
    if (hauteur !== null) this.hauteur = Math.max(TAILLE_MIN_CADRE, hauteur)
    this.monde.change = true
  }

  colorier(couleur: string) {
    this.couleur = couleur
    this.monde.change = true
  }

  montrer(visible: boolean) {
    this.visible = visible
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

  dessiner(): Dessin {
    return { genre: 'cadre', id: this.id, nom: null, classe: this.classe.nom, x: this.x, y: this.y, largeur: this.largeur, hauteur: this.hauteur, couleur: this.couleur }
  }
}

export const CLASSE_CADRE: Classe = {
  nom: 'Cadre',
  description: 'Choisit ce que montrera le programme exporté. Il en faut un pour exporter.',
  constructeurs: [{ parametres: [], exemple: 'new Cadre()' }],
  commandes: [
    {
      nom: 'définirLargeur',
      description: 'Change la largeur du cadre.',
      parametres: [{ nom: 'largeur', type: 'entier' }],
      exemple: 'définirLargeur(540)',
      executer: (c: Cadre, [largeur]) => c.dimensionner(largeur, null),
    },
    {
      nom: 'définirHauteur',
      description: 'Change la hauteur du cadre.',
      parametres: [{ nom: 'hauteur', type: 'entier' }],
      exemple: 'définirHauteur(390)',
      executer: (c: Cadre, [hauteur]) => c.dimensionner(null, hauteur),
    },
    {
      nom: 'définirCouleur',
      description: 'Remplit le cadre d\'une couleur.',
      parametres: [{ nom: 'couleur', type: 'texte' }],
      exemple: 'définirCouleur("blanc")',
      executer: (c: Cadre, [couleur]) => c.colorier(lireCouleur(couleur)),
    },
    { nom: 'montrer', description: 'Fait apparaître le cadre.', parametres: [], exemple: 'montrer()', executer: (c: Cadre) => c.montrer(true) },
    { nom: 'cacher', description: 'Enlève le cadre : le programme exporté montre alors tout l\'écran.', parametres: [], exemple: 'cacher()', executer: (c: Cadre) => c.montrer(false) },
    ...COMMANDES_COMMUNES,
  ],
}
