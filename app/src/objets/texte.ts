import { enTexte, ErreurTangara, sansAccents, type Classe } from '../langage'
import type { Dessin } from '../moteur/protocole'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, type ObjetRognable } from './commun'
import { lireCouleur } from './couleurs'
import type { Monde } from './monde'

/** Le reste est de toute façon hors de l'écran, et le dessiner figerait Tangara. */
export function affichable(texte: string): string {
  return texte.length <= 2000 ? texte : texte.split('\n', 200).map((l) => l.slice(0, 1000)).join('\n')
}

export class Texte implements ObjetRognable {
  readonly classe = CLASSE_TEXTE
  readonly id: number
  readonly monde: Monde
  visible = true
  largeur = 0
  hauteur = 0
  contenu = ''
  /** Vrai si l'élève a choisi la taille de l'objet : ce qui dépasse est alors caché. */
  private rogne = false
  private largeurTexte = 0
  private main = false
  private taille = 28
  private couleur = '#000000'
  private x = 0
  private y = 0
  private commandes: string[] = []

  constructor(monde: Monde, contenu: string) {
    this.monde = monde
    this.id = monde.numero()
    this.modifier({ contenu })
    monde.ajouter(this)
  }

  modifier(changement: { contenu?: string; taille?: number; couleur?: string; visible?: boolean }) {
    if (changement.contenu !== undefined) this.contenu = changement.contenu
    if (changement.taille !== undefined) this.taille = Math.max(6, Math.min(400, changement.taille))
    if (changement.couleur !== undefined) this.couleur = changement.couleur
    if (changement.visible !== undefined) this.visible = changement.visible
    this.monde.change = true
    if (changement.contenu === undefined && changement.taille === undefined) return
    // Comme dans l'ancien Tangara, un nouveau texte reprend toute la place qu'il lui faut.
    const lignes = this.contenu.split('\n')
    this.rogne = false
    this.largeur = this.largeurTexte = Math.ceil(lignes.reduce((max, l) => Math.max(max, l.length), 0) * this.taille * 0.55) + 10
    this.hauteur = Math.ceil(lignes.length * this.taille * 1.25)
  }

  dimensionner(largeur: number | null, hauteur: number | null) {
    this.rogne = true
    if (largeur !== null) this.largeur = Math.max(1, largeur)
    if (hauteur !== null) this.hauteur = Math.max(1, hauteur)
    this.monde.change = true
  }

  definirCurseur(nom: string) {
    const curseur = sansAccents(nom.trim().toLowerCase())
    if (curseur !== 'main' && curseur !== 'fleche') throw new ErreurTangara(`le curseur "${nom}" n'existe pas`, 'Choisis "main" ou "flèche".')
    this.main = curseur === 'main'
    this.monde.change = true
  }

  ajouterCommande(commande: string) {
    this.commandes.push(commande)
  }

  supprimerCommandes() {
    this.commandes = []
  }

  clic(): string[] {
    return this.visible ? [...this.commandes] : []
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
    return { genre: 'texte', id: this.id, nom: null, classe: this.classe.nom, x: this.x, y: this.y, largeur: this.largeur, hauteur: this.hauteur, texte: affichable(this.contenu), tailleTexte: this.taille, couleur: this.couleur, largeurTexte: this.largeurTexte, rogne: this.rogne, main: this.main }
  }
}

export const CLASSE_TEXTE: Classe = {
  nom: 'Texte',
  description: 'Du texte affiché à l\'écran.',
  constructeurs: [
    { parametres: [{ nom: 'texte', type: 'texte' }], exemple: 'new Texte("Bonjour !")' },
    { parametres: [], exemple: 'new Texte()' },
  ],
  commandes: [
    {
      nom: 'définirTexte',
      description: 'Change le texte affiché.',
      parametres: [{ nom: 'texte', type: 'tout' }],
      exemple: 'définirTexte("Bravo !")',
      executer: (t: Texte, [texte]) => t.modifier({ contenu: enTexte(texte) }),
    },
    { nom: 'récupérerTexte', description: 'Donne le texte affiché.', parametres: [], exemple: 'récupérerTexte()', executer: (t: Texte) => t.contenu },
    {
      nom: 'définirTailleTexte',
      description: 'Change la taille du texte.',
      parametres: [{ nom: 'taille', type: 'entier' }],
      exemple: 'définirTailleTexte(40)',
      executer: (t: Texte, [taille]) => t.modifier({ taille }),
    },
    {
      nom: 'définirCouleur',
      description: 'Change la couleur du texte.',
      parametres: [{ nom: 'couleur', type: 'texte' }],
      exemple: 'définirCouleur("rouge")',
      executer: (t: Texte, [couleur]) => t.modifier({ couleur: lireCouleur(couleur) }),
    },
    {
      nom: 'ajouterCommande',
      description: 'Ajoute une commande à lancer quand on clique sur le texte.',
      parametres: [{ nom: 'commande', type: 'texte' }],
      exemple: 'ajouterCommande("tangara.écrire("bonjour")")',
      executer: (t: Texte, [commande]) => t.ajouterCommande(commande),
    },
    { nom: 'supprimerCommandes', description: 'Oublie toutes les commandes du texte.', parametres: [], exemple: 'supprimerCommandes()', executer: (t: Texte) => t.supprimerCommandes() },
    {
      nom: 'définirCurseur',
      description: 'Choisit la forme du curseur au-dessus du texte : "main" ou "flèche".',
      parametres: [{ nom: 'curseur', type: 'texte' }],
      exemple: 'définirCurseur("main")',
      executer: (t: Texte, [curseur]) => t.definirCurseur(curseur),
    },
    { nom: 'montrer', description: 'Fait apparaître le texte.', parametres: [], exemple: 'montrer()', executer: (t: Texte) => t.modifier({ visible: true }) },
    { nom: 'cacher', description: 'Fait disparaître le texte.', parametres: [], exemple: 'cacher()', executer: (t: Texte) => t.modifier({ visible: false }) },
    ...COMMANDES_TAILLE,
    ...COMMANDES_COMMUNES,
  ],
}
