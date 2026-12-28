import { ErreurTangara, type Classe, type Commande, type Valeur } from '../langage'
import type { Dessin, EtapeSouris, FichierImage } from '../moteur/protocole'
import { Animation, COMMANDES_ANIMATION, versPas } from './animation'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { lireCouleur } from './couleurs'
import { COMMANDES_EVENEMENTS, commandesEvenement, Evenements } from './evenements'
import { chercherImage } from './images'
import type { Monde } from './monde'

// Mêmes réglages que l'ancien Tangara.
const PAS_SAUT = 4
const PREMIER_SAUT = 46
/** Un petit défaut du sol, ou une petite marche, n'arrête pas un promeneur. */
const TOLERANCE = 3

interface Boite {
  x: number
  y: number
  largeur: number
  hauteur: number
}

/** Une image qui arrête les promeneurs, sauf où elle est transparente. */
export class Bloc extends ObjetSimple {
  readonly classe: Classe = CLASSE_BLOC
  readonly evenements: Evenements
  private fichier: FichierImage | null = null
  private couleurTransparente: string | null = null
  private masqueVisible = false
  private suitSouris = false
  private prise: { x: number; y: number } | null = null

  constructor(monde: Monde, image: string | null) {
    super(monde, 50, 50)
    this.evenements = new Evenements(monde, ['clic', 'arrêtClic'])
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
    // Demandé tout de suite : il sera prêt quand un promeneur en aura besoin.
    this.masque()
  }

  rendreTransparente(couleur: string) {
    this.couleurTransparente = couleur
    this.monde.change = true
    this.masque()
  }

  montrer(visible: boolean) {
    this.visible = visible
    this.monde.change = true
  }

  montrerMasque(visible: boolean) {
    this.masqueVisible = visible
    this.monde.change = true
  }

  suivreSouris(actif: boolean) {
    this.suitSouris = actif
    this.prise = null
    this.monde.change = true
  }

  souris(etape: EtapeSouris, x: number, y: number) {
    if (etape === 'glisse') {
      if (this.prise) this.placer(Math.round(x - this.prise.x), Math.round(y - this.prise.y))
      return
    }
    this.prise = etape === 'appui' && this.suitSouris ? { x: x - this.x, y: y - this.y } : null
    this.evenements.declencher(etape === 'appui' ? 'clic' : 'arrêtClic', { objet: this, x: Math.round(x), y: Math.round(y) })
  }

  private masque() {
    return this.fichier && this.monde.masque(this.fichier, this.couleurTransparente)
  }

  /** Vrai tant qu'on ne sait pas où l'image est transparente. */
  attend(): boolean {
    return this.fichier !== null && this.masque() === null
  }

  /** Vrai s'il peut encore arrêter quelqu'un. */
  arrete(): boolean {
    return this.visible && this.fichier !== null && this.monde.chercher(this.id) === this
  }

  /** Pousse une boîte dans une direction, jusqu'à ce que l'image l'arrête. */
  pousser(boite: Boite, axe: 'x' | 'y', distance: number, tolerance: number): Boite {
    const masque = this.masque()
    if (!masque || distance === 0) return { ...boite, [axe]: boite[axe] + distance }
    const travers = axe === 'x' ? 'y' : 'x'
    const [taille, epaisseur] = axe === 'x' ? [boite.largeur, boite.hauteur] : [boite.hauteur, boite.largeur]
    const [longueur, largeur] = axe === 'x' ? [this.largeur, this.hauteur] : [this.hauteur, this.largeur]
    // Tout est compté depuis le coin du bloc.
    const depart = boite[axe] - this[axe]
    const cote = boite[travers] - this[travers]
    const plein = (long: number, large: number) => (axe === 'x' ? masque.plein(long, large) : masque.plein(large, long))
    /** Décalage qui laisse passer la boîte sur cette ligne de l'image, ou null si elle est arrêtée. */
    const passer = (ligne: number): number | null => {
      const [debut, fin] = [cote - tolerance, cote + epaisseur + tolerance]
      let meilleur: number | null = null
      let libres = 0
      for (let n = debut; n <= fin; n++) {
        if (n < fin && !(n >= 0 && n < largeur && plein(ligne, n))) {
          libres++
          continue
        }
        // La boîte tient dans cette ouverture : on la décale le moins possible.
        if (libres >= epaisseur) {
          const place = Math.max(n - libres, Math.min(cote, n - epaisseur)) - cote
          if (meilleur === null || Math.abs(place) < Math.abs(meilleur)) meilleur = place
        }
        libres = 0
      }
      return meilleur
    }
    let decalage = 0
    const [premier, dernier, sens] = distance > 0 ? [Math.max(depart + taille, 0), Math.min(depart + taille + distance, longueur) - 1, 1] : [Math.min(depart, longueur) - 1, Math.max(depart + distance, 0), -1]
    for (let ligne = premier; sens * (dernier - ligne) >= 0; ligne += sens) {
      const place = passer(ligne)
      if (place === null) return { ...boite, [axe]: this[axe] + (sens > 0 ? ligne - taille : ligne + 1), [travers]: boite[travers] + decalage }
      if (Math.abs(place) > Math.abs(decalage)) decalage = place
    }
    return { ...boite, [axe]: boite[axe] + distance, [travers]: boite[travers] + decalage }
  }

  dessiner(): Dessin {
    const clic = this.evenements.ecoute('clic') || this.evenements.ecoute('arrêtClic')
    return {
      ...this.place(), genre: 'image', fichier: this.fichier, couleur: null, transparence: 0, couleurTransparente: this.couleurTransparente,
      encadre: false, zone: null, masque: this.masqueVisible, souris: this.suitSouris ? 'prise' : clic ? 'clic' : null,
    }
  }
}

/** Une animation qui a du poids : les blocs la portent et l'arrêtent. */
export class Promeneur extends Animation {
  override readonly classe: Classe = CLASSE_PROMENEUR
  private readonly blocs = new Set<Bloc>()
  private tombe = false
  private vitesseChute: number
  private elanChute: number
  /** Pas de saut qui restent. */
  private saut = 0
  private hauteurSaut = 0
  /** Arrivé, mais encore en l'air : il s'arrêtera en touchant le sol. */
  private arrive = false

  constructor(monde: Monde, image: string | null) {
    super(monde, image)
    this.vitesseChute = this.elanChute = versPas(monde, 50)
  }

  peutTomber(actif: boolean) {
    this.tombe = actif
    this.but.y = this.y
    this.saut = 0
  }

  choisirChute(vitesse: number) {
    if (vitesse <= 0) return this.peutTomber(false)
    this.vitesseChute = this.elanChute = versPas(this.monde, vitesse)
  }

  ajouterBloc(bloc: Valeur) {
    if (!(bloc instanceof Bloc)) throw new ErreurTangara('ajouterBloc attend un objet Bloc', 'Crée-le avant : sol = new Bloc("sol.png");')
    this.blocs.add(bloc)
  }

  supprimerBlocs() {
    this.blocs.clear()
  }

  private pasChute(): number {
    return Math.max(1, Math.trunc(this.vitesseChute))
  }

  sauter() {
    const pas = this.pasChute()
    if (!this.tombe || this.saut > 0 || this.pousser(0, pas, TOLERANCE).y === this.y + pas) return
    this.saut = PAS_SAUT
    this.hauteurSaut = PREMIER_SAUT
    this.suspendue = false
  }

  override bouge(): boolean {
    return super.bouge() || (!this.suspendue && this.saut > 0)
  }

  /** Il faut aussi vérifier à chaque pas que le sol est toujours là. */
  override immobiliser() {
    super.immobiliser()
    this.tombe = false
    this.saut = 0
  }

  override enMarche(): boolean {
    return this.bouge() || this.tombe
  }

  override bouger() {
    for (const bloc of this.blocs) if (bloc.arrete() && bloc.attend()) return
    if (this.bouge()) super.bouger()
    if (!this.tombe || this.enAttente) return
    if (this.elanChute >= 1) {
      this.elanChute = this.vitesseChute
      this.chuter()
    } else this.elanChute += this.vitesseChute
  }

  private pousser(dx: number, dy: number, tolerance: number): { x: number; y: number } {
    const zone = this.zoneLocale()
    const depart: Boite = { x: this.x + zone.x, y: this.y + zone.y, largeur: Math.max(1, zone.largeur), hauteur: Math.max(1, zone.hauteur) }
    let arrivee = depart
    for (const [axe, distance] of [['x', dx], ['y', dy]] as const) {
      const avant = arrivee
      arrivee = { ...avant, [axe]: avant[axe] + distance }
      for (const bloc of this.blocs) {
        if (!bloc.arrete()) continue
        const essai = bloc.pousser(avant, axe, distance, tolerance)
        const travers = axe === 'x' ? 'y' : 'x'
        // Le bloc le plus proche décide.
        if (Math.abs(essai[axe] - avant[axe]) < Math.abs(arrivee[axe] - avant[axe])) arrivee = { ...arrivee, [axe]: essai[axe] }
        if (Math.abs(essai[travers] - avant[travers]) > Math.abs(arrivee[travers] - avant[travers])) arrivee = { ...arrivee, [travers]: essai[travers] }
      }
    }
    return { x: arrivee.x - zone.x, y: arrivee.y - zone.y }
  }

  protected override voyager() {
    if (!this.bouge()) return
    const voulue = this.prochaine()
    let dy = voulue.y - this.y
    if (this.saut > 0) {
      dy = (this.toujours ? dy : 0) - this.hauteurSaut
      this.hauteurSaut = Math.trunc(this.hauteurSaut / 2)
      this.saut--
    }
    const sautait = dy < 0 && this.tombe
    const { x, y } = this.pousser(voulue.x - this.x, dy, TOLERANCE)
    if (sautait) {
      if (y === this.y) this.saut = 0
      this.but.y = y
    }
    if (x === this.x && y === this.y) {
      if (!sautait) this.arreter()
      this.toucher(x, y)
    } else if (this.toucher(x, y)) this.enAttente = { x, y }
    else this.arriver(x, y)
  }

  protected override finir() {
    if (this.tombe) this.arrive = true
    else super.finir()
  }

  private chuter() {
    if (this.saut > 0) return
    const { x, y } = this.pousser(0, this.pasChute(), 0)
    if (y === this.y) {
      if (this.arrive) super.finir()
      this.arrive = false
      return
    }
    this.toucher(x, y)
    this.mettre(x, y)
    this.but.y = y
    this.evenements.declencher('mouvement', { objet: this, x, y })
  }
}

const NOM = [{ nom: 'nom', type: 'texte' as const }]
const OUI = [{ nom: 'oui ou non', type: 'booleen' as const }]

const COMMANDES_PROMENEUR: Commande<Promeneur>[] = [
  { nom: 'peutTomber', description: 'Avec true, tombe jusqu\'au prochain bloc. Avec false, flotte.', parametres: OUI, exemple: 'peutTomber(true)', executer: (p, [actif]) => p.peutTomber(actif) },
  { nom: 'sauter', description: 'Saute, s\'il est posé sur un bloc.', parametres: [], exemple: 'sauter()', executer: (p) => p.sauter() },
  { nom: 'définirVitesseGravité', description: 'Choisit la vitesse de chute, de 0 à 100.', parametres: [{ nom: 'vitesse', type: 'entier' }], exemple: 'définirVitesseGravité(50)', executer: (p, [vitesse]) => p.choisirChute(vitesse) },
  { nom: 'ajouterBloc', description: 'Lui indique un bloc qui l\'arrête.', parametres: [{ nom: 'bloc', type: 'tout' }], exemple: 'ajouterBloc(sol)', executer: (p, [bloc]) => p.ajouterBloc(bloc) },
  { nom: 'supprimerBlocs', description: 'Oublie tous les blocs.', parametres: [], exemple: 'supprimerBlocs()', executer: (p) => p.supprimerBlocs() },
]

export const CLASSE_PROMENEUR: Classe = {
  nom: 'Promeneur',
  description: 'Une animation qui marche, tombe et saute.',
  constructeurs: [{ parametres: NOM, exemple: 'new Promeneur("etoile.gif")' }, { parametres: [], exemple: 'new Promeneur()' }],
  commandes: [...COMMANDES_PROMENEUR, ...COMMANDES_ANIMATION],
}

const COMMANDES_BLOC: Commande<Bloc>[] = [
  { nom: 'chargerImage', description: 'Choisit l\'image du bloc.', parametres: NOM, exemple: 'chargerImage("sol.png")', executer: (b, [nom]) => b.charger(nom) },
  { nom: 'couleurTransparente', description: 'Rend une couleur transparente : les promeneurs peuvent y passer.', parametres: [{ nom: 'couleur', type: 'texte' }], exemple: 'couleurTransparente("blanc")', executer: (b, [couleur]) => b.rendreTransparente(lireCouleur(couleur)) },
  { nom: 'afficherMasque', description: 'Montre en rouge ce qui arrête les promeneurs.', parametres: OUI, exemple: 'afficherMasque(true)', executer: (b, [actif]) => b.montrerMasque(actif) },
  { nom: 'cacher', description: 'Cache le bloc. Il n\'arrête plus personne.', parametres: [], exemple: 'cacher()', executer: (b) => b.montrer(false) },
  { nom: 'montrer', description: 'Montre le bloc à nouveau.', parametres: [], exemple: 'montrer()', executer: (b) => b.montrer(true) },
  ...commandesEvenement<Bloc>('siClic', 'clic', 'Quand on clique dessus.', 'tangara.écrire("clic")'),
  ...commandesEvenement<Bloc>('siArrêtClic', 'arrêtClic', 'Quand on relâche le bouton de la souris.', 'tangara.écrire("fini")'),
  ...COMMANDES_EVENEMENTS,
  { nom: 'suivreSouris', description: 'Permet de déplacer le bloc à la souris.', parametres: OUI, exemple: 'suivreSouris(true)', executer: (b, [actif]) => b.suivreSouris(actif) },
]

export const CLASSE_BLOC: Classe = {
  nom: 'Bloc',
  description: 'Un sol ou un mur qui arrête les promeneurs.',
  constructeurs: [{ parametres: NOM, exemple: 'new Bloc("sol.png")' }, { parametres: [], exemple: 'new Bloc()' }],
  commandes: [...COMMANDES_BLOC, ...COMMANDES_TAILLE, ...COMMANDES_COMMUNES],
}
