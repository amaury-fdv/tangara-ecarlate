import { ErreurTangara, Reel, type Classe, type Commande, type Objet } from '../langage'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, Commandes } from './commun'
import { lireCouleur } from './couleurs'
import type { Minuterie, Monde } from './monde'
import { Texte } from './texte'

/** Plus court, l'écran n'aurait pas le temps de suivre. */
const DELAI_MIN_MS = 10

/** Un objet qui exécute ses commandes de temps en temps. */
abstract class Repetiteur implements Objet, Minuterie {
  abstract readonly classe: Classe
  reveil: number | null = null
  repeter = true
  afficher = false
  readonly commandes = new Commandes()
  protected readonly monde: Monde

  constructor(monde: Monde) {
    this.monde = monde
  }

  protected abstract attente(): number

  demarrer(delai = this.attente()) {
    if (this.reveil !== null) return
    this.reveil = this.monde.temps + Math.max(DELAI_MIN_MS, delai)
    this.monde.surveiller(this)
  }

  arreter() {
    this.reveil = null
  }

  sonner() {
    // Le prochain moment se compte depuis le précédent : un petit retard ne s'ajoute pas à chaque tour.
    const suivant = this.reveil! + Math.max(DELAI_MIN_MS, this.attente())
    this.reveil = this.repeter ? Math.max(suivant, this.monde.temps) : null
    this.monde.lancer(this.commandes.liste, this.afficher)
  }
}

const COMMANDES_REPETITEUR: Commande<Repetiteur>[] = [
  {
    nom: 'ajouterCommande',
    description: 'Ajoute une commande à exécuter, entre guillemets.',
    parametres: [{ nom: 'commande', type: 'texte' }],
    exemple: 'ajouterCommande("tangara.écrire("top")")',
    executer: (r, [commande]) => r.commandes.ajouter(commande),
  },
  { nom: 'supprimerCommandes', description: 'Oublie toutes les commandes.', parametres: [], exemple: 'supprimerCommandes()', executer: (r) => r.commandes.vider() },
  { nom: 'démarrer', description: 'Met l\'objet en marche.', parametres: [], exemple: 'démarrer()', executer: (r) => r.demarrer() },
  { nom: 'arrêter', description: 'Arrête l\'objet.', parametres: [], exemple: 'arrêter()', executer: (r) => r.arreter() },
  {
    nom: 'répéter',
    description: 'Avec false, les commandes sont exécutées une seule fois.',
    parametres: [{ nom: 'oui ou non', type: 'booleen' }],
    exemple: 'répéter(false)',
    executer: (r, [repeter]) => void (r.repeter = repeter),
  },
  {
    nom: 'afficherCommandes',
    description: 'Avec true, écrit les commandes chaque fois qu\'elles sont exécutées.',
    parametres: [{ nom: 'oui ou non', type: 'booleen' }],
    exemple: 'afficherCommandes(true)',
    executer: (r, [afficher]) => void (r.afficher = afficher),
  },
  { nom: 'supprimer', description: 'Arrête et supprime l\'objet.', parametres: [], exemple: 'supprimer()', executer: (r) => r.arreter() },
]

export class Minuteur extends Repetiteur {
  readonly classe = CLASSE_MINUTEUR
  private delai = 1000
  private premier: number | null = null

  protected attente() {
    return this.delai
  }

  override demarrer() {
    super.demarrer(this.premier ?? this.delai)
  }

  definirDelai(delai: number) {
    this.delai = delai
  }

  definirPremierDelai(delai: number) {
    this.premier = delai
  }
}

export const CLASSE_MINUTEUR: Classe = {
  nom: 'Minuteur',
  description: 'Exécute des commandes à intervalles réguliers.',
  constructeurs: [{ parametres: [], exemple: 'new Minuteur()' }],
  commandes: [
    ...COMMANDES_REPETITEUR,
    {
      nom: 'définirDélai',
      description: 'Choisit le temps entre deux fois. 1000 vaut une seconde.',
      parametres: [{ nom: 'millisecondes', type: 'entier' }],
      exemple: 'définirDélai(500)',
      executer: (m: Minuteur, [delai]) => m.definirDelai(delai),
    },
    {
      nom: 'définirPremierDélai',
      description: 'Choisit le temps avant la première fois. 1000 vaut une seconde.',
      parametres: [{ nom: 'millisecondes', type: 'entier' }],
      exemple: 'définirPremierDélai(1000)',
      executer: (m: Minuteur, [delai]) => m.definirPremierDelai(delai),
    },
  ],
}

export class Hasard extends Repetiteur {
  readonly classe = CLASSE_HASARD
  private min = 1000
  private max = 10000

  protected attente() {
    return this.min + Math.floor(Math.random() * (this.max - this.min))
  }

  definirBornes(a: number, b: number) {
    this.min = Math.min(a, b)
    this.max = Math.max(a, b)
  }

  jeterDe(faces: number): number {
    if (faces < 1) throw new ErreurTangara('un dé a au moins une face', 'Écris par exemple jeterDé(6).')
    return Math.floor(Math.random() * faces) + 1
  }
}

export const CLASSE_HASARD: Classe = {
  nom: 'Hasard',
  description: 'Lance un dé, ou exécute des commandes par surprise.',
  constructeurs: [{ parametres: [], exemple: 'new Hasard()' }],
  commandes: [
    {
      nom: 'jeterDé',
      description: 'Donne un nombre au hasard, entre 1 et le nombre de faces.',
      parametres: [{ nom: 'faces', type: 'entier' }],
      exemple: 'jeterDé(6)',
      executer: (h: Hasard, [faces]) => h.jeterDe(faces),
    },
    {
      nom: 'définirBornes',
      description: 'Choisit l\'attente la plus courte et la plus longue. 1000 vaut une seconde.',
      parametres: [{ nom: 'minimum', type: 'entier' }, { nom: 'maximum', type: 'entier' }],
      exemple: 'définirBornes(500, 2000)',
      executer: (h: Hasard, [min, max]) => h.definirBornes(min, max),
    },
    ...COMMANDES_REPETITEUR,
  ],
}

const deuxChiffres = (n: number) => String(Math.floor(n)).padStart(2, '0')

export class Chronometre extends Texte {
  override readonly classe: Classe = CLASSE_CHRONOMETRE
  /** Moment du départ, ou null quand le chronomètre est arrêté. */
  private depart: number | null = null
  private mesure = 0

  constructor(monde: Monde) {
    super(monde, '00:00:00')
  }

  demarrer() {
    this.depart = this.monde.temps
  }

  arreter() {
    this.mesure = this.temps()
    this.depart = null
  }

  initialiser() {
    this.mesure = 0
    if (this.depart !== null) this.depart = this.monde.temps
    this.montrerTemps()
  }

  temps(): number {
    return this.depart === null ? this.mesure : Math.floor(this.monde.temps - this.depart)
  }

  /** Minutes, secondes et centièmes. */
  texteTemps(): string {
    const ms = this.temps()
    return `${deuxChiffres(ms / 60000)}:${deuxChiffres((ms % 60000) / 1000)}:${deuxChiffres((ms % 1000) / 10)}`
  }

  private montrerTemps(): boolean {
    const texte = this.texteTemps()
    if (texte === this.contenu) return false
    // Le chronomètre garde la taille choisie par l'élève, sauf si les minutes prennent un chiffre de plus.
    if (texte.length === this.contenu.length) this.contenu = texte
    else this.modifier({ contenu: texte })
    return true
  }

  animer(): boolean {
    return this.montrerTemps()
  }
}

export const CLASSE_CHRONOMETRE: Classe = {
  nom: 'Chronomètre',
  description: 'Mesure et montre le temps qui passe.',
  constructeurs: [{ parametres: [], exemple: 'new Chronomètre()' }],
  commandes: [
    { nom: 'démarrer', description: 'Démarre le chronomètre à zéro.', parametres: [], exemple: 'démarrer()', executer: (c: Chronometre) => c.demarrer() },
    { nom: 'arrêter', description: 'Arrête le chronomètre.', parametres: [], exemple: 'arrêter()', executer: (c: Chronometre) => c.arreter() },
    { nom: 'initialiser', description: 'Remet le chronomètre à zéro.', parametres: [], exemple: 'initialiser()', executer: (c: Chronometre) => c.initialiser() },
    { nom: 'récupérerTemps', description: 'Donne le temps passé, en millisecondes.', parametres: [], exemple: 'récupérerTemps()', executer: (c: Chronometre) => c.temps() },
    { nom: 'récupérerTexteTemps', description: 'Donne le temps passé, écrit comme 01:45:30.', parametres: [], exemple: 'récupérerTexteTemps()', executer: (c: Chronometre) => c.texteTemps() },
    {
      nom: 'définirCouleur',
      description: 'Change la couleur des chiffres.',
      parametres: [{ nom: 'couleur', type: 'texte' }],
      exemple: 'définirCouleur("rouge")',
      executer: (c: Chronometre, [couleur]) => c.modifier({ couleur: lireCouleur(couleur) }),
    },
    {
      nom: 'définirTailleTexte',
      description: 'Change la taille des chiffres.',
      parametres: [{ nom: 'taille', type: 'entier' }],
      exemple: 'définirTailleTexte(40)',
      executer: (c: Chronometre, [taille]) => c.modifier({ taille }),
    },
    ...COMMANDES_TAILLE,
    ...COMMANDES_COMMUNES,
  ],
}

/** Le résultat est un nombre à virgule, comme dans l'ancien Tangara. */
const calcul = (nom: string, description: string, exemple: string, parametres: string[], faire: (...x: number[]) => number): Commande => ({
  nom,
  description,
  parametres: parametres.map((p) => ({ nom: p, type: 'nombre' })),
  exemple,
  executer: (_, valeurs) => new Reel(faire(...valeurs)),
})
const radians = (degres: number) => (degres / 180) * Math.PI

export const CLASSE_CALCULATRICE: Classe = {
  nom: 'Calculatrice',
  description: 'Fait des calculs : arrondi, racine carrée, cosinus…',
  constructeurs: [{ parametres: [], exemple: 'new Calculatrice()' }],
  commandes: [
    {
      nom: 'arrondir',
      description: 'Donne le nombre entier le plus proche.',
      parametres: [{ nom: 'nombre', type: 'nombre' }],
      exemple: 'arrondir(11.65)',
      executer: (_, [x]) => Math.max(-2147483648, Math.min(2147483647, Math.floor(x + 0.5))) | 0,
    },
    calcul('éleverAuCarré', 'Multiplie le nombre par lui-même.', 'éleverAuCarré(10)', ['nombre'], (x) => x * x),
    calcul('éleverAuCube', 'Multiplie le nombre deux fois par lui-même.', 'éleverAuCube(10)', ['nombre'], (x) => x * x * x),
    calcul('éleverALaPuissance', 'Multiplie le nombre par lui-même autant de fois que demandé.', 'éleverALaPuissance(2, 8)', ['nombre', 'puissance'], Math.pow),
    calcul('racineCarrée', 'Donne le nombre qui, multiplié par lui-même, redonne celui-ci.', 'racineCarrée(100)', ['nombre'], Math.sqrt),
    calcul('cosinus', 'Donne le cosinus d\'un angle en degrés.', 'cosinus(60)', ['angle'], (x) => Math.cos(radians(x))),
    calcul('sinus', 'Donne le sinus d\'un angle en degrés.', 'sinus(30)', ['angle'], (x) => Math.sin(radians(x))),
    calcul('tangente', 'Donne la tangente d\'un angle en degrés.', 'tangente(45)', ['angle'], (x) => Math.tan(radians(x))),
    calcul('récupérerPi', 'Donne le nombre pi, environ 3,14.', 'récupérerPi()', [], () => Math.PI),
    { nom: 'supprimer', description: 'Supprime la calculatrice.', parametres: [], exemple: 'supprimer()', executer: () => undefined },
  ],
}

export class Position implements Objet {
  readonly classe = CLASSE_POSITION
  x: number
  y: number

  constructor(x: number, y: number) {
    this.x = x
    this.y = y
  }
}

const DEUX_COORDONNEES = [{ nom: 'x', type: 'entier' as const }, { nom: 'y', type: 'entier' as const }]

export const CLASSE_POSITION: Classe = {
  nom: 'Position',
  description: 'Garde ensemble les deux coordonnées d\'un point.',
  constructeurs: [{ parametres: DEUX_COORDONNEES, exemple: 'new Position(80, 300)' }, { parametres: [], exemple: 'new Position()' }],
  commandes: [
    { nom: 'définirCoordonnées', description: 'Change les deux coordonnées.', parametres: DEUX_COORDONNEES, exemple: 'définirCoordonnées(100, 200)', executer: (p: Position, [x, y]) => void Object.assign(p, { x, y }) },
    { nom: 'définirCoordonnéeX', description: 'Change la première coordonnée.', parametres: [{ nom: 'x', type: 'entier' }], exemple: 'définirCoordonnéeX(120)', executer: (p: Position, [x]) => void (p.x = x) },
    { nom: 'définirCoordonnéeY', description: 'Change la seconde coordonnée.', parametres: [{ nom: 'y', type: 'entier' }], exemple: 'définirCoordonnéeY(250)', executer: (p: Position, [y]) => void (p.y = y) },
    { nom: 'récupérerCoordonnéeX', description: 'Donne la première coordonnée.', parametres: [], exemple: 'récupérerCoordonnéeX()', executer: (p: Position) => p.x },
    { nom: 'récupérerCoordonnéeY', description: 'Donne la seconde coordonnée.', parametres: [], exemple: 'récupérerCoordonnéeY()', executer: (p: Position) => p.y },
    { nom: 'supprimer', description: 'Supprime la position.', parametres: [], exemple: 'supprimer()', executer: () => undefined },
  ],
}
