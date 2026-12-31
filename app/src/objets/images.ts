import { Attente, ErreurTangara, nomProche, type Classe, type Commande } from '../langage'
import type { FichierImage } from '../moteur/protocole'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { lireCouleur } from './couleurs'
import { chercherFichier, enregistrerFichier, memeNom, type Sorte } from './fichiers'
import type { Monde } from './monde'

const IMAGES: Sorte = {
  fins: ['png', 'bmp', 'gif', 'jpg', 'jpeg'],
  absent: (nom) => `il n'y a pas d'image "${nom}" dans ton dossier`,
  ranger: 'Range l\'image dans le même dossier que ton programme.',
  trouves: 'Images trouvées',
  abime: (nom) => [`l'image "${nom}" est abîmée`, 'Le fichier est bien là, mais Tangara n\'arrive pas à le lire. Remplace-le par une autre copie de l\'image.'],
  inconnu: (nom) => [`Tangara ne sait pas afficher "${nom}"`, 'Choisis une image dont le nom finit par .png, .jpg, .gif ou .bmp.'],
  finsEcrites: ['png', 'jpg', 'jpeg'],
  nomInterdit: (nom) => [`"${nom}" ne peut pas être un nom d'image`, 'Écris un nom simple, par exemple "dessin.png".'],
  finInterdite: (fin) => [`Tangara ne sait pas enregistrer un dessin en .${fin}`, 'Choisis un nom qui finit par .png ou .jpg.'],
  remplacer: (nom) => `L'image ${nom} existe déjà. La remplacer ?`,
  garder: 'Garder l\'ancienne',
}

export function lireTransparence(valeur: number): number {
  if (valeur < 0 || valeur > 100) throw new ErreurTangara('la transparence va de 0 à 100', '0 montre toute l\'image, 100 la rend invisible.')
  return valeur
}

/** Vrai si l'élève parle de la même image, avec ou sans la fin de son nom. */
export const memeImage = (connu: string, voulu: string) => memeNom(connu, voulu, IMAGES)

export function chercherImage(monde: Monde, nom: string): FichierImage {
  const image = monde.imagesEnPlus.get(nom) ?? chercherFichier(monde.images, nom, IMAGES, monde.lieu)
  if (image.abimee) throw new ErreurTangara(...IMAGES.abime(image.nom))
  if (image.coupee) monde.avertir(`Il manque la fin de l'image "${image.nom}".`, 'Le fichier a été coupé, par exemple pendant une copie. Remplace-le par une autre copie de l\'image.')
  return image
}

export class Image extends ObjetSimple {
  readonly classe: Classe = CLASSE_IMAGE
  private fichier: FichierImage | null = null
  /** Couleur qui remplace l'image, ou null. */
  private couleur: string | null = null
  private transparence = 0
  private couleurTransparente: string | null = null
  private encadree = false

  constructor(monde: Monde, nom: string | null) {
    super(monde, 50, 50)
    if (nom === null) return
    try {
      this.charger(nom)
    } catch (erreur) {
      monde.retirer(this)
      throw erreur
    }
  }

  charger(nom: string) {
    this.fichier = chercherImage(this.monde, nom)
    this.couleur = null
    this.dimensionner(this.fichier.largeur, this.fichier.hauteur)
  }

  remplir(couleur: string) {
    this.couleur = couleur
    this.monde.change = true
  }

  encadrer(actif: boolean) {
    this.encadree = actif
    this.monde.change = true
  }

  rendreTransparente(couleur: string) {
    this.couleurTransparente = couleur
    this.monde.change = true
  }

  definirTransparence(valeur: number) {
    this.transparence = lireTransparence(valeur)
    this.monde.change = true
  }

  dessiner() {
    return {
      ...this.place(), genre: 'image' as const, fichier: this.couleur === null ? this.fichier : null, couleur: this.couleur,
      transparence: this.transparence, couleurTransparente: this.couleurTransparente, encadre: this.encadree, masque: false, zone: null, souris: null,
    }
  }
}

const OUTILS = ['crayon', 'ligne', 'rectangle', 'cercle', 'remplir', 'gomme']
const RETOURS_MAX = 5
/** Un trait envoyé par l'interface : des points « x,y » séparés par des espaces. */
const TRAIT = /^-?\d{1,5},-?\d{1,5}( -?\d{1,5},-?\d{1,5}){0,5000}$/

/** Une feuille sur laquelle on dessine à la souris. Elle garde les gestes : c'est l'interface qui les peint. */
export class Feuille extends ObjetSimple {
  readonly classe: Classe = CLASSE_DESSIN
  private outil = 'crayon'
  private couleur = '#000000'
  private gestes: string[] = []
  private annules: string[] = []
  /** Nombre de gestes qu'on peut encore annuler. */
  private retours = 0

  constructor(monde: Monde) {
    super(monde, 300, 100)
  }

  choisirOutil(nom: string) {
    const voulu = nom.trim().toLowerCase()
    if (!OUTILS.includes(voulu)) {
      const proche = nomProche(nom, OUTILS)
      throw new ErreurTangara(`l'outil "${nom}" n'existe pas`, proche ? `Tu voulais peut-être écrire "${proche}".` : `Choisis parmi ${OUTILS.join(', ')}.`)
    }
    this.outil = voulu
    this.monde.change = true
  }

  choisirCouleur(couleur: string) {
    this.couleur = couleur
    this.monde.change = true
  }

  tracer(points: string) {
    if (TRAIT.test(points)) this.ajouter(`${this.outil}|${this.couleur}|${points}`)
  }

  effacer() {
    this.ajouter('effacer')
  }

  charger(nom: string) {
    this.ajouter(`image|${chercherImage(this.monde, nom).source}`)
  }

  private ajouter(geste: string) {
    this.gestes.push(geste)
    this.annules = []
    this.retours = Math.min(RETOURS_MAX, this.retours + 1)
    // Ce qui est caché pour toujours sous une feuille vide ou une image n'a plus besoin d'être gardé.
    const sur = this.gestes.length - this.retours
    const debut = this.gestes.findLastIndex((g, n) => n < sur && (g === 'effacer' || g.startsWith('image|')))
    if (debut > 0) this.gestes = this.gestes.slice(debut)
    this.monde.change = true
  }

  annuler() {
    if (this.retours === 0) return this.monde.ecrire('Il n\'y a plus d\'action à annuler.')
    this.annules.push(this.gestes.pop()!)
    this.retours--
    this.monde.change = true
  }

  retablir() {
    const geste = this.annules.pop()
    if (geste === undefined) return this.monde.ecrire('Il n\'y a plus d\'action à remettre.')
    this.gestes.push(geste)
    this.retours++
    this.monde.change = true
  }

  enregistrer(demande: string): Attente {
    return enregistrerFichier(this.monde, demande, IMAGES, this.monde.images, (nom, suite) => this.monde.enregistrer({ nom, largeur: this.largeur, hauteur: this.hauteur, gestes: [...this.gestes] }, suite))
  }

  dessiner() {
    return { ...this.place(), genre: 'dessin' as const, outil: this.outil, couleur: this.couleur, gestes: [...this.gestes] }
  }
}

const NOM = [{ nom: 'nom', type: 'texte' as const }]
const COULEUR = [{ nom: 'couleur', type: 'texte' as const }]

const COMMANDES_IMAGE: Commande<Image>[] = [
  { nom: 'chargerImage', description: 'Montre une autre image. L\'objet prend sa taille.', parametres: NOM, exemple: 'chargerImage("chateau.png")', executer: (i, [nom]) => i.charger(nom) },
  { nom: 'effacer', description: 'Remplace l\'image par du blanc.', parametres: [], exemple: 'effacer()', executer: (i) => i.remplir('#ffffff') },
  { nom: 'remplirCouleur', description: 'Remplace l\'image par une couleur.', parametres: COULEUR, exemple: 'remplirCouleur("jaune")', executer: (i, [couleur]) => i.remplir(lireCouleur(couleur)) },
  { nom: 'encadrer', description: 'Avec true, ajoute un cadre. Avec false, le retire.', parametres: [{ nom: 'cadre', type: 'booleen' }], exemple: 'encadrer(true)', executer: (i, [actif]) => i.encadrer(actif) },
  { nom: 'couleurTransparente', description: 'Rend une couleur de l\'image transparente.', parametres: COULEUR, exemple: 'couleurTransparente("blanc")', executer: (i, [couleur]) => i.rendreTransparente(lireCouleur(couleur)) },
  { nom: 'définirTransparence', description: 'Rend toute l\'image transparente, de 0 (visible) à 100 (invisible).', parametres: [{ nom: 'transparence', type: 'entier' }], exemple: 'définirTransparence(50)', executer: (i, [valeur]) => i.definirTransparence(valeur) },
]

export const CLASSE_IMAGE: Classe = {
  nom: 'Image',
  description: 'Une image rangée avec ton programme.',
  constructeurs: [{ parametres: NOM, exemple: 'new Image("chateau.png")' }, { parametres: [], exemple: 'new Image()' }],
  commandes: [...COMMANDES_IMAGE, ...COMMANDES_TAILLE, ...COMMANDES_COMMUNES],
}

export const CLASSE_DESSIN: Classe = {
  nom: 'Dessin',
  description: 'Une feuille blanche pour dessiner à la souris.',
  constructeurs: [{ parametres: [], exemple: 'new Dessin()' }],
  commandes: [
    { nom: 'définirMode', description: `Choisit l'outil : ${OUTILS.join(', ')}.`, parametres: [{ nom: 'mode', type: 'texte' }], exemple: 'définirMode("rectangle")', executer: (f: Feuille, [mode]) => f.choisirOutil(mode) },
    { nom: 'définirCouleur', description: 'Choisit la couleur.', parametres: COULEUR, exemple: 'définirCouleur("rouge")', executer: (f: Feuille, [couleur]) => f.choisirCouleur(lireCouleur(couleur)) },
    { nom: 'effacer', description: 'Efface toute la feuille.', parametres: [], exemple: 'effacer()', executer: (f: Feuille) => f.effacer() },
    { nom: 'annulerAction', description: `Annule la dernière action. Tu peux annuler les ${RETOURS_MAX} dernières.`, parametres: [], exemple: 'annulerAction()', executer: (f: Feuille) => f.annuler() },
    { nom: 'rétablirAction', description: 'Remet l\'action annulée.', parametres: [], exemple: 'rétablirAction()', executer: (f: Feuille) => f.retablir() },
    { nom: 'enregistrerDessin', description: 'Enregistre le dessin comme une image, dans le dossier du programme.', parametres: NOM, exemple: 'enregistrerDessin("dessin.png")', executer: (f: Feuille, [nom]) => f.enregistrer(nom) },
    { nom: 'chargerImage', description: 'Affiche une image sur la feuille, pour dessiner dessus.', parametres: NOM, exemple: 'chargerImage("chateau.png")', executer: (f: Feuille, [nom]) => f.charger(nom) },
    ...COMMANDES_TAILLE.map((c) => ({ ...c, description: c.nom.endsWith('Largeur') ? 'Change la largeur de la feuille.' : 'Change la hauteur de la feuille.' })),
    ...COMMANDES_COMMUNES,
  ],
}
