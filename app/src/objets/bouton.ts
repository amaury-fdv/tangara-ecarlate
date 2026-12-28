import type { Classe } from '../langage'
import type { Dessin, FichierImage } from '../moteur/protocole'
import { COMMANDES_COMMUNES, type ObjetPlace } from './commun'
import { lireCouleur } from './couleurs'
import { chercherImage } from './images'
import type { Monde } from './monde'
import { affichable } from './texte'

const MARGE_LARGEUR = 40
const MARGE_HAUTEUR = 18

export class Bouton implements ObjetPlace {
  readonly classe: Classe = CLASSE_BOUTON
  readonly id: number
  readonly monde: Monde
  visible = true
  actif = true
  largeur = 50
  hauteur = 40
  couleur: string | null = null
  private texte = ''
  private tailleTexte = 18
  private largeurFixee = false
  private x = 0
  private y = 0
  private commandes: string[] = []
  private image: FichierImage | null = null

  constructor(monde: Monde, texte: string) {
    this.monde = monde
    this.id = monde.numero()
    this.ecrire(texte)
    monde.ajouter(this)
  }

  ecrire(texte: string, taille = this.tailleTexte) {
    this.texte = texte
    this.tailleTexte = Math.max(6, Math.min(200, taille))
    if (!this.largeurFixee) {
      this.largeur = Math.max(50, Math.ceil(texte.length * this.tailleTexte * 0.58) + MARGE_LARGEUR)
      this.hauteur = Math.ceil(this.tailleTexte * 1.25) + MARGE_HAUTEUR
      if (this.image) {
        // L'image est à gauche du texte.
        this.largeur = texte === '' ? this.image.largeur + MARGE_HAUTEUR : this.largeur + this.image.largeur
        this.hauteur = Math.max(this.hauteur, this.image.hauteur + MARGE_HAUTEUR)
      }
    }
    this.monde.change = true
  }

  mettreImage(nom: string) {
    this.image = chercherImage(this.monde, nom)
    this.ecrire(this.texte)
  }

  changerTaille(taille: number) {
    this.ecrire(this.texte, taille)
  }

  dimensionner(largeur: number | null, hauteur: number | null) {
    this.largeurFixee = true
    if (largeur !== null) this.largeur = Math.max(1, largeur)
    if (hauteur !== null) this.hauteur = Math.max(1, hauteur)
    this.monde.change = true
  }

  modifier(changement: Partial<Pick<Bouton, 'visible' | 'actif' | 'couleur'>>) {
    Object.assign(this, changement)
    this.monde.change = true
  }

  ajouterCommande(commande: string) {
    this.commandes.push(commande)
  }

  supprimerCommandes() {
    this.commandes = []
  }

  clic(): string[] {
    return this.actif && this.visible ? [...this.commandes] : []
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
    return {
      genre: 'bouton', id: this.id, nom: null, classe: this.classe.nom, x: this.x, y: this.y, largeur: this.largeur, hauteur: this.hauteur,
      image: this.image, texte: affichable(this.texte), tailleTexte: this.tailleTexte, couleur: this.couleur, actif: this.actif,
    }
  }
}

const simple = (nom: string, description: string, action: (b: Bouton) => void) => ({
  nom, description, parametres: [], exemple: `${nom}()`, executer: (b: Bouton) => action(b),
})

export const CLASSE_BOUTON: Classe = {
  nom: 'Bouton',
  description: 'Un bouton qui lance des commandes quand on clique dessus.',
  constructeurs: [
    { parametres: [{ nom: 'texte', type: 'texte' }], exemple: 'new Bouton("Clique ici")' },
    { parametres: [], exemple: 'new Bouton()' },
  ],
  commandes: [
    {
      nom: 'ajouterCommande',
      description: 'Ajoute une commande à lancer à chaque clic. La commande s\'écrit entre guillemets.',
      parametres: [{ nom: 'commande', type: 'texte' }],
      exemple: 'ajouterCommande("tangara.écrire("bonjour")")',
      executer: (b: Bouton, [commande]) => b.ajouterCommande(commande),
    },
    simple('supprimerCommandes', 'Oublie toutes les commandes du bouton.', (b) => b.supprimerCommandes()),
    {
      nom: 'définirTexte',
      description: 'Change le texte du bouton.',
      parametres: [{ nom: 'texte', type: 'texte' }],
      exemple: 'définirTexte("Encore")',
      executer: (b: Bouton, [texte]) => b.ecrire(texte),
    },
    {
      nom: 'définirTailleTexte',
      description: 'Change la taille du texte.',
      parametres: [{ nom: 'taille', type: 'entier' }],
      exemple: 'définirTailleTexte(24)',
      executer: (b: Bouton, [taille]) => b.changerTaille(taille),
    },
    {
      nom: 'définirLargeur',
      description: 'Change la largeur du bouton.',
      parametres: [{ nom: 'largeur', type: 'entier' }],
      exemple: 'définirLargeur(200)',
      executer: (b: Bouton, [largeur]) => b.dimensionner(largeur, null),
    },
    {
      nom: 'définirHauteur',
      description: 'Change la hauteur du bouton.',
      parametres: [{ nom: 'hauteur', type: 'entier' }],
      exemple: 'définirHauteur(60)',
      executer: (b: Bouton, [hauteur]) => b.dimensionner(null, hauteur),
    },
    // « colorier » est le nom de l'ancien Tangara, « définirCouleur » celui de tous les autres objets.
    ...['colorier', 'définirCouleur'].map((nom) => ({
      nom,
      description: 'Change la couleur du bouton.',
      parametres: [{ nom: 'couleur', type: 'texte' as const }],
      exemple: `${nom}("rouge")`,
      executer: (b: Bouton, [couleur]: any[]) => b.modifier({ couleur: lireCouleur(couleur) }),
    })),
    { nom: 'définirImage', description: 'Met une image sur le bouton.', parametres: [{ nom: 'nom', type: 'texte' }], exemple: 'définirImage("etoile.gif")', executer: (b: Bouton, [nom]) => b.mettreImage(nom) },
    simple('activer', 'Permet de cliquer sur le bouton.', (b) => b.modifier({ actif: true })),
    simple('désactiver', 'Empêche de cliquer sur le bouton.', (b) => b.modifier({ actif: false })),
    simple('montrer', 'Fait apparaître le bouton.', (b) => b.modifier({ visible: true })),
    simple('cacher', 'Fait disparaître le bouton.', (b) => b.modifier({ visible: false })),
    ...COMMANDES_COMMUNES,
  ],
}
