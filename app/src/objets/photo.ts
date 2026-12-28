import { Attente, ErreurTangara, type Classe, type Objet, type Valeur } from '../langage'
import type { Pixels } from '../moteur/protocole'
import { enNombre, lireCouleur, NOMS_COULEURS } from './couleurs'
import type { Monde } from './monde'

/** Écart accepté entre deux couleurs presque pareilles, comme dans l'ancien Tangara. */
const TOLERANCE = 10

interface Cliche {
  x: number
  y: number
  largeur: number
  hauteur: number
  pixels: Pixels
  /** Le nom à donner à un autre objet pour qu'il montre cette photo. */
  nom: string | null
}

const lirePixel = ({ pixels, largeur }: Cliche, x: number, y: number) => (pixels instanceof Uint32Array ? pixels[y * largeur + x]! : pixels.lire(x, y))
const contient = ({ pixels }: Cliche, couleur: number) => (pixels instanceof Uint32Array ? pixels.includes(couleur) : pixels.contient(couleur))

/** Une copie d'un morceau de l'écran. Elle ne se voit pas. */
export class Photo implements Objet {
  readonly classe = CLASSE_PHOTO
  private readonly monde: Monde
  private cliche: Cliche | null = null
  /** Une photo créée avec une zone est prise avant la commande suivante. */
  readonly pret: Attente | null = null

  constructor(monde: Monde, zone: number[]) {
    this.monde = monde
    if (zone.length > 0) this.pret = this.capturer(...(zone as [number, number, number, number]))
  }

  capturer(x: number, y: number, largeur: number, hauteur: number): Attente {
    const ecran = this.monde.ecran()
    if (largeur < 1 || hauteur < 1 || largeur > ecran.largeur || hauteur > ecran.hauteur) {
      throw new ErreurTangara(`une photo ne peut pas mesurer ${largeur} sur ${hauteur}`, `Sa largeur va de 1 à ${ecran.largeur}, et sa hauteur de 1 à ${ecran.hauteur}.`)
    }
    let faite = false
    this.monde.photographier({ x, y, largeur, hauteur }, (pixels) => {
      faite = true
      // En attendant, les autres commandes lisent encore la photo d'avant.
      if (pixels) this.cliche = { x, y, largeur, hauteur, pixels, nom: null }
      else this.monde.avertir('La photo n\'a pas pu être prise.', 'Essaie encore une fois.')
    })
    return new Attente(0, () => faite)
  }

  lire(): Cliche {
    if (!this.cliche) throw new ErreurTangara('cette photo est vide', `Prends-la d'abord avec ${this.monde.nomDe(this) ?? 'photo'}.capturer(0, 0, 200, 150);`)
    return this.cliche
  }

  contientCouleur(nom: string): boolean {
    return contient(this.lire(), enNombre(lireCouleur(nom)))
  }

  image(): string {
    const cliche = this.lire()
    return (cliche.nom ??= this.monde.garderPhoto(cliche.largeur, cliche.hauteur, cliche.pixels))
  }
}

/** Un point : sa place et sa couleur. */
export class Pixel implements Objet {
  readonly classe = CLASSE_PIXEL
  x = 0
  y = 0
  private couleur = 0

  constructor(valeurs: any[]) {
    if (valeurs.length > 0) this.prendre(...(valeurs as [Valeur, number, number]))
  }

  prendre(photo: Valeur, x: number, y: number) {
    if (!(photo instanceof Photo)) throw new ErreurTangara('un pixel se lit dans un objet Photo', 'Crée la photo avant : photo = new Photo(0, 0, 200, 150);')
    const cliche = photo.lire()
    if (x < 0 || y < 0 || x >= cliche.largeur || y >= cliche.hauteur) {
      throw new ErreurTangara(`le point ${x}, ${y} n'est pas dans la photo`, `Le premier nombre va de 0 à ${cliche.largeur - 1}, et le second de 0 à ${cliche.hauteur - 1}.`)
    }
    Object.assign(this, { x, y, couleur: lirePixel(cliche, x, y) })
  }

  colorer(nom: string) {
    this.couleur = enNombre(lireCouleur(nom))
  }

  ressemble(nom: string): boolean {
    const autre = enNombre(lireCouleur(nom))
    return [16, 8, 0].every((decalage) => Math.abs(((this.couleur >> decalage) & 255) - ((autre >> decalage) & 255)) < TOLERANCE)
  }

  /** Vide si aucune couleur de Tangara ne lui ressemble. */
  nomCouleur(): string {
    return NOMS_COULEURS.find((nom) => this.ressemble(nom)) ?? ''
  }
}

const entier = (nom: string) => ({ nom, type: 'entier' as const })
const ZONE = [entier('x'), entier('y'), entier('largeur'), entier('hauteur')]
const COULEUR = [{ nom: 'couleur', type: 'texte' as const }]
const POINT = [{ nom: 'photo', type: 'tout' as const }, entier('x'), entier('y')]

export const CLASSE_PHOTO: Classe = {
  nom: 'Photo',
  description: 'Une copie d\'un morceau de l\'écran.',
  constructeurs: [{ parametres: ZONE, exemple: 'new Photo(0, 0, 200, 150)' }, { parametres: [], exemple: 'new Photo()' }],
  commandes: [
    { nom: 'capturer', description: 'Copie un morceau de l\'écran : son coin en haut à gauche, sa largeur et sa hauteur.', parametres: ZONE, exemple: 'capturer(0, 0, 200, 150)', executer: (p: Photo, [x, y, l, h]) => p.capturer(x, y, l, h) },
    { nom: 'contientCouleur', description: 'Dit si cette couleur est dans la photo.', parametres: COULEUR, exemple: 'contientCouleur("rouge")', executer: (p: Photo, [couleur]) => p.contientCouleur(couleur) },
    { nom: 'récupérerPositionX', description: 'Donne la place où elle a été prise, vers la droite.', parametres: [], exemple: 'récupérerPositionX()', executer: (p: Photo) => p.lire().x },
    { nom: 'récupérerPositionY', description: 'Donne la place où elle a été prise, vers le bas.', parametres: [], exemple: 'récupérerPositionY()', executer: (p: Photo) => p.lire().y },
    { nom: 'récupérerLargeur', description: 'Donne sa largeur.', parametres: [], exemple: 'récupérerLargeur()', executer: (p: Photo) => p.lire().largeur },
    { nom: 'récupérerHauteur', description: 'Donne sa hauteur.', parametres: [], exemple: 'récupérerHauteur()', executer: (p: Photo) => p.lire().hauteur },
    { nom: 'récupérerImage', description: 'Donne la photo, pour la montrer avec une Image ou une Animation.', parametres: [], exemple: 'récupérerImage()', executer: (p: Photo) => p.image() },
    { nom: 'supprimer', description: 'Supprime la photo.', parametres: [], exemple: 'supprimer()', executer: () => undefined },
  ],
}

export const CLASSE_PIXEL: Classe = {
  nom: 'Pixel',
  description: 'Un point d\'une photo, avec sa place et sa couleur.',
  constructeurs: [{ parametres: POINT, exemple: 'new Pixel(photo, 50, 60)' }, { parametres: [], exemple: 'new Pixel()' }],
  commandes: [
    { nom: 'récupérerCouleur', description: 'Donne le nom de sa couleur. Vide si aucune couleur de Tangara ne lui ressemble.', parametres: [], exemple: 'récupérerCouleur()', executer: (p: Pixel) => p.nomCouleur() },
    { nom: 'comparerCouleur', description: 'Dit si le pixel a cette couleur, à très peu près.', parametres: COULEUR, exemple: 'comparerCouleur("rouge")', executer: (p: Pixel, [couleur]) => p.ressemble(couleur) },
    { nom: 'définirCouleur', description: 'Change sa couleur. L\'écran ne change pas.', parametres: COULEUR, exemple: 'définirCouleur("rouge")', executer: (p: Pixel, [couleur]) => p.colorer(couleur) },
    { nom: 'définir', description: 'Lit un autre point d\'une photo.', parametres: POINT, exemple: 'définir(photo, 50, 60)', executer: (p: Pixel, [photo, x, y]) => p.prendre(photo, x, y) },
    { nom: 'définirCoordonnées', description: 'Change ses coordonnées, sans changer sa couleur.', parametres: [entier('x'), entier('y')], exemple: 'définirCoordonnées(10, 20)', executer: (p: Pixel, [x, y]) => void Object.assign(p, { x, y }) },
    { nom: 'récupérerCoordonnéeX', description: 'Donne sa place vers la droite.', parametres: [], exemple: 'récupérerCoordonnéeX()', executer: (p: Pixel) => p.x },
    { nom: 'récupérerCoordonnéeY', description: 'Donne sa place vers le bas.', parametres: [], exemple: 'récupérerCoordonnéeY()', executer: (p: Pixel) => p.y },
    { nom: 'supprimer', description: 'Supprime le pixel.', parametres: [], exemple: 'supprimer()', executer: () => undefined },
  ],
}
