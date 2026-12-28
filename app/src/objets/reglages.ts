import { analyserJetons } from '../langage/lexeur'
import { ErreurTangara, nomProche, type Classe } from '../langage'
import type { EtapeSouris, FichierImage } from '../moteur/protocole'
import { Commandes, COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { lireCouleur, NOMS_COULEURS, nomDeCouleur } from './couleurs'
import { chercherImage } from './images'
import type { Monde } from './monde'

interface Etat {
  valeur: number
  image: FichierImage
  commandes: Commandes
}

const MODES: Record<string, 'translation' | 'rotation'> = { translation: 'translation', glissement: 'translation', rotation: 'rotation', tourner: 'rotation' }
const ETATS_MAX = 400
const TOUR = 360
const enTour = (angle: number) => ((angle % TOUR) + TOUR) % TOUR

/** Un curseur qui glisse ou un bouton qui tourne : la souris choisit l'état le plus proche. */
export class Variateur extends ObjetSimple {
  readonly classe = CLASSE_VARIATEUR
  private etats: Etat[] = []
  private etat: Etat | null = null
  private montree: FichierImage | null = null
  private mode: 'translation' | 'rotation' = 'translation'
  /** En degrés. 0 va vers la droite, 90 vers le haut. */
  private orientation = 0
  private origine = { x: 25, y: 25 }
  private origineVisible = false
  private couleurTransparente: string | null = null
  private tenu = false

  constructor(monde: Monde) {
    super(monde, 50, 50)
  }

  choisirMode(nom: string) {
    const mode = MODES[nom.trim().toLowerCase()]
    if (!mode) {
      const proche = nomProche(nom, Object.keys(MODES))
      throw new ErreurTangara(`le mode "${nom}" n'existe pas`, proche ? `Tu voulais peut-être écrire "${proche}".` : 'Choisis "translation" pour glisser, ou "rotation" pour tourner.')
    }
    this.mode = mode
  }

  orienter(degres: number) {
    this.orientation = degres
  }

  placerOrigine(x: number, y: number) {
    this.origine = { x, y }
    this.monde.change = true
  }

  montrerOrigine(visible: boolean) {
    this.origineVisible = visible
    this.monde.change = true
  }

  rendreTransparente(couleur: string) {
    this.couleurTransparente = couleur
    this.monde.change = true
  }

  ajouterEtat(valeur: number, nom: string) {
    if (this.etats.some((e) => e.valeur === valeur)) throw new ErreurTangara(`l'état ${valeur} existe déjà`, `Choisis un autre nombre, ou retire d'abord cet état avec supprimerEtat(${valeur}).`)
    if (this.etats.length >= ETATS_MAX) throw new ErreurTangara('ce variateur a trop d\'états', `Tangara en accepte ${ETATS_MAX}. Vérifie que ta boucle s'arrête bien.`)
    const image = chercherImage(this.monde, nom)
    this.etats.push({ valeur, image, commandes: new Commandes() })
    // On voit le variateur dès sa première image, mais son état reste à choisir.
    if (!this.montree) this.afficher(image)
  }

  private trouver(valeur: number): Etat {
    const etat = this.etats.find((e) => e.valeur === valeur)
    if (etat) return etat
    const connus = this.etats.map((e) => e.valeur).sort((a, b) => a - b)
    throw new ErreurTangara(`l'état ${valeur} n'existe pas`, connus.length ? `États de ce variateur : ${connus.slice(0, 10).join(', ')}${connus.length > 10 ? '…' : ''}.` : 'Ajoute-le d\'abord avec ajouterEtat.')
  }

  supprimerEtat(valeur: number) {
    const etat = this.trouver(valeur)
    this.etats = this.etats.filter((e) => e !== etat)
    if (this.etat === etat) this.etat = null
  }

  choisirEtat(valeur: number) {
    this.aller(this.trouver(valeur))
  }

  private aller(etat: Etat) {
    if (etat === this.etat) return
    this.etat = etat
    this.afficher(etat.image)
    this.monde.lancer(etat.commandes.liste, false)
  }

  private afficher(image: FichierImage) {
    this.montree = image
    this.dimensionner(image.largeur, image.hauteur)
  }

  ajouterCommande(valeur: number, commande: string) {
    this.trouver(valeur).commandes.ajouter(commande)
  }

  supprimerCommandes(valeur: number) {
    this.trouver(valeur).commandes.vider()
  }

  souris(etape: EtapeSouris, x: number, y: number) {
    if (etape === 'appui') this.tenu = true
    if (this.tenu && etape !== 'fin') this.suivreMain(x - this.x - this.origine.x, this.y + this.origine.y - y)
    if (etape === 'fin') this.tenu = false
  }

  immobiliser() {
    this.tenu = false
  }

  /** La main, vue depuis l'origine. Ici, `dy` compte vers le haut. */
  private suivreMain(dx: number, dy: number) {
    const angle = Math.atan2(dy, dx)
    const voulu = this.mode === 'rotation' ? (angle * 180) / Math.PI : Math.hypot(dx, dy) * Math.cos(angle - (this.orientation * Math.PI) / 180)
    const ecart = ({ valeur }: Etat) => (this.mode === 'rotation' ? Math.min(enTour(valeur - voulu), enTour(voulu - valeur)) : Math.abs(valeur - voulu))
    // À égalité, il ne bouge pas.
    let choisi = this.etat
    for (const etat of this.etats) if (!choisi || ecart(etat) < ecart(choisi)) choisi = etat
    if (choisi) this.aller(choisi)
  }

  dessiner() {
    return {
      ...this.place(), genre: 'image' as const, fichier: this.montree, couleur: null, transparence: 0, couleurTransparente: this.couleurTransparente, encadre: false, masque: false, zone: null,
      souris: 'prise' as const, ...(this.origineVisible ? { repere: this.origine } : {}),
    }
  }
}

const ETAT = { nom: 'état', type: 'nombre' as const }
const COMMANDE = { nom: 'commande', type: 'texte' as const }
const COULEUR = [{ nom: 'couleur', type: 'texte' as const }]

export const CLASSE_VARIATEUR: Classe = {
  nom: 'Variateur',
  description: 'Un curseur qui glisse ou un bouton qui tourne.',
  constructeurs: [{ parametres: [], exemple: 'new Variateur()' }],
  commandes: [
    { nom: 'définirMode', description: 'Choisit "translation" pour glisser, ou "rotation" pour tourner.', parametres: [{ nom: 'mode', type: 'texte' }], exemple: 'définirMode("rotation")', executer: (v: Variateur, [mode]) => v.choisirMode(mode) },
    { nom: 'définirOrigine', description: 'Choisit le point de départ du curseur, ou le centre du bouton, depuis le coin de l\'image.', parametres: [{ nom: 'x', type: 'entier' }, { nom: 'y', type: 'entier' }], exemple: 'définirOrigine(20, 20)', executer: (v: Variateur, [x, y]) => v.placerOrigine(x, y) },
    { nom: 'afficherOrigine', description: 'Avec true, montre ce point par une croix rouge.', parametres: [{ nom: 'visible', type: 'booleen' }], exemple: 'afficherOrigine(true)', executer: (v: Variateur, [visible]) => v.montrerOrigine(visible) },
    { nom: 'définirOrientation', description: 'Choisit la direction du curseur, en degrés. 0 va vers la droite, 90 vers le haut.', parametres: [{ nom: 'degrés', type: 'nombre' }], exemple: 'définirOrientation(90)', executer: (v: Variateur, [degres]) => v.orienter(degres) },
    { nom: 'ajouterEtat', description: 'Ajoute un état : une distance en pixels, ou un angle en degrés, et son image.', parametres: [ETAT, { nom: 'image', type: 'texte' }], exemple: 'ajouterEtat(50, "curseur-50.png")', executer: (v: Variateur, [etat, image]) => v.ajouterEtat(etat, image) },
    { nom: 'définirEtat', description: 'Met le variateur dans cet état, et lance ses commandes.', parametres: [ETAT], exemple: 'définirEtat(50)', executer: (v: Variateur, [etat]) => v.choisirEtat(etat) },
    { nom: 'supprimerEtat', description: 'Retire un état.', parametres: [ETAT], exemple: 'supprimerEtat(50)', executer: (v: Variateur, [etat]) => v.supprimerEtat(etat) },
    { nom: 'ajouterCommande', description: 'Ajoute une commande à lancer quand on arrive à cet état.', parametres: [ETAT, COMMANDE], exemple: 'ajouterCommande(50, "tangara.écrire("milieu")")', executer: (v: Variateur, [etat, commande]) => v.ajouterCommande(etat, commande) },
    { nom: 'supprimerCommandes', description: 'Oublie les commandes de cet état.', parametres: [ETAT], exemple: 'supprimerCommandes(50)', executer: (v: Variateur, [etat]) => v.supprimerCommandes(etat) },
    { nom: 'couleurTransparente', description: 'Rend une couleur des images transparente.', parametres: COULEUR, exemple: 'couleurTransparente("blanc")', executer: (v: Variateur, [couleur]) => v.rendreTransparente(lireCouleur(couleur)) },
    ...COMMANDES_TAILLE,
    ...COMMANDES_COMMUNES,
  ],
}

/** Remplace chaque % écrit entre guillemets. Ailleurs, c'est le reste d'une division. La fonction garde les « $ » de la valeur, que replaceAll changerait. */
export function remplacerPourcent(commande: string, valeur: string): string {
  if (!commande.includes('%')) return commande
  try {
    return analyserJetons(commande).reduceRight((texte, j) => (j.genre === 'texte' ? texte.slice(0, j.debut) + texte.slice(j.debut, j.fin).replaceAll('%', () => valeur) + texte.slice(j.fin) : texte), commande)
  } catch {
    // La commande est mal écrite : l'élève verra son erreur quand elle sera lancée.
    return commande
  }
}

/** La liste des couleurs. */
export class BoutonCouleur extends ObjetSimple {
  readonly classe = CLASSE_BOUTON_COULEUR
  readonly commandes = new Commandes()
  choisie = NOMS_COULEURS[0]!

  constructor(monde: Monde, couleur: string | null) {
    super(monde, 170, 36)
    if (couleur === null) return
    try {
      this.choisie = nomDeCouleur(couleur)
    } catch (erreur) {
      monde.retirer(this)
      throw erreur
    }
  }

  choisir(couleur: string) {
    const nom = nomDeCouleur(couleur)
    // Sans cela, une commande qui choisit la couleur qu'elle reçoit ne finirait jamais.
    if (nom === this.choisie) return
    this.choisie = nom
    this.monde.change = true
    this.lancer()
  }

  /** L'élève a choisi dans la liste. Reprendre la même couleur compte aussi. */
  saisir(couleur: string, valide: boolean) {
    if (!NOMS_COULEURS.includes(couleur)) return
    this.choisie = couleur
    this.monde.change = true
    if (valide) this.lancer()
  }

  private lancer() {
    this.monde.lancer(this.commandes.liste.map((c) => remplacerPourcent(c, this.choisie)), false)
  }

  dessiner() {
    return { ...this.place(), genre: 'couleurs' as const, choisie: this.choisie, couleurs: NOMS_COULEURS.map((nom) => ({ nom, couleur: lireCouleur(nom) })) }
  }
}

export const CLASSE_BOUTON_COULEUR: Classe = {
  nom: 'BoutonCouleur',
  description: 'Une liste où l\'on choisit une couleur.',
  constructeurs: [{ parametres: COULEUR, exemple: 'new BoutonCouleur("rouge")' }, { parametres: [], exemple: 'new BoutonCouleur()' }],
  commandes: [
    { nom: 'définirCouleur', description: 'Choisit une couleur, comme si on l\'avait prise dans la liste.', parametres: COULEUR, exemple: 'définirCouleur("vert")', executer: (b: BoutonCouleur, [couleur]) => b.choisir(couleur) },
    { nom: 'récupérerCouleur', description: 'Donne le nom de la couleur choisie.', parametres: [], exemple: 'récupérerCouleur()', executer: (b: BoutonCouleur) => b.choisie },
    { nom: 'ajouterCommande', description: 'Ajoute une commande à lancer quand on choisit une couleur. Entre guillemets, % est remplacé par le nom de la couleur.', parametres: [COMMANDE], exemple: 'ajouterCommande("tangara.écrire("%")")', executer: (b: BoutonCouleur, [commande]) => b.commandes.ajouter(commande) },
    { nom: 'supprimerCommandes', description: 'Oublie toutes les commandes.', parametres: [], exemple: 'supprimerCommandes()', executer: (b: BoutonCouleur) => b.commandes.vider() },
    ...COMMANDES_TAILLE,
    ...COMMANDES_COMMUNES,
  ],
}
