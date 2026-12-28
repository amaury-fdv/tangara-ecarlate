import { ErreurTangara, estObjet, type Classe, type Commande, type Objet, type Valeur } from '../langage'
import type { Monde } from './monde'

const TAILLE_MAX = 10_000

/** Plusieurs objets ou plusieurs textes, dans l'ordre. Les places se comptent à partir de 1. */
export class Liste implements Objet {
  readonly classe: Classe = CLASSE_LISTE
  objets: (Objet | string)[] = []
  private readonly monde: Monde
  private suivant = 0

  constructor(monde: Monde) {
    this.monde = monde
  }

  objetsRanges(): readonly Valeur[] {
    return this.objets
  }

  private verifier(valeur: Valeur): Objet | string {
    if (estObjet(valeur) || typeof valeur === 'string') return valeur
    throw new ErreurTangara('une Liste garde seulement des objets et des textes', 'Pour des nombres, utilise un Tableau : notes = new Tableau(); notes.ajouterValeur(12);')
  }

  private verifierPlace(place: number) {
    if (place >= 1 && place <= this.objets.length) return
    const { length } = this.objets
    throw new ErreurTangara(`il n'y a rien à la place ${place}`, length === 0 ? 'La liste est vide.' : `Les places vont de 1 à ${length}.`)
  }

  ajouter(valeur: Valeur) {
    const objet = this.verifier(valeur)
    // Deux textes pareils sont permis : deux joueurs peuvent avoir le même score.
    if (typeof objet !== 'string' && this.objets.includes(objet)) return this.monde.ecrire('Cet objet est déjà dans la liste.')
    if (this.objets.length >= TAILLE_MAX) throw new ErreurTangara('cette liste est trop longue', `Tangara accepte ${TAILLE_MAX} objets. Vérifie que ta boucle s'arrête bien.`)
    this.objets.push(objet)
  }

  modifier(place: number, valeur: Valeur) {
    this.verifierPlace(place)
    this.objets[place - 1] = this.verifier(valeur)
  }

  retirer(valeur: Valeur) {
    const place = typeof valeur === 'number' ? valeur : this.objets.indexOf(this.verifier(valeur)) + 1
    if (place === 0) return this.monde.ecrire('Cet objet n\'est pas dans la liste.')
    this.verifierPlace(place)
    this.objets.splice(place - 1, 1)
    // On ne saute pas d'objet si on en retire un pendant qu'on lit la liste.
    if (place <= this.suivant) this.suivant--
  }

  vider() {
    this.objets = []
    this.suivant = 0
  }

  recuperer(place: number): Objet | string {
    this.verifierPlace(place)
    return this.objets[place - 1]!
  }

  contient(valeur: Valeur): boolean {
    return this.objets.includes(this.verifier(valeur))
  }

  contientParmi(liste: Valeur): boolean {
    if (!(liste instanceof Liste)) throw new ErreurTangara('contientUnObjetParmi attend une autre Liste', 'Pour un seul objet, utilise contient.')
    return liste.objets.some((o) => this.objets.includes(o))
  }

  revenir() {
    this.suivant = 0
  }

  lireSuivant(): Objet | string | null {
    if (this.reste()) return this.objets[this.suivant++]!
    this.monde.ecrire('Il n\'y a plus d\'objet à lire dans la liste. revenirAuDébut() recommence au premier.')
    return null
  }

  reste(): boolean {
    return this.suivant < this.objets.length
  }
}

const OBJET = { nom: 'objet', type: 'tout' as const }
const PLACE = { nom: 'place', type: 'entier' as const }

const COMMANDES: Commande<Liste>[] = [
  { nom: 'ajouter', description: 'Ajoute un objet ou un texte à la fin.', parametres: [OBJET], exemple: 'ajouter(objet)', executer: (l, [objet]) => l.ajouter(objet) },
  { nom: 'modifier', description: 'Remplace l\'objet rangé à cette place.', parametres: [PLACE, OBJET], exemple: 'modifier(2, objet)', executer: (l, [place, objet]) => l.modifier(place, objet) },
  { nom: 'retirer', description: 'Retire un objet, ou ce qui est rangé à une place.', parametres: [OBJET], exemple: 'retirer(objet)', executer: (l, [objet]) => l.retirer(objet) },
  { nom: 'vider', description: 'Retire tout.', parametres: [], exemple: 'vider()', executer: (l) => l.vider() },
  { nom: 'récupérer', description: 'Donne l\'objet rangé à cette place. Le premier est à la place 1.', parametres: [PLACE], exemple: 'récupérer(1)', executer: (l, [place]) => l.recuperer(place) },
  { nom: 'récupérerTaille', description: 'Donne le nombre d\'objets.', parametres: [], exemple: 'récupérerTaille()', executer: (l) => l.objets.length },
  { nom: 'contient', description: 'Dit si l\'objet est dans la liste.', parametres: [OBJET], exemple: 'contient(objet)', executer: (l, [objet]) => l.contient(objet) },
  { nom: 'contientUnObjetParmi', description: 'Dit si les deux listes ont un objet en commun.', parametres: [{ nom: 'liste', type: 'tout' }], exemple: 'contientUnObjetParmi(autres)', executer: (l, [liste]) => l.contientParmi(liste) },
  { nom: 'revenirAuDébut', description: 'Recommence la lecture au premier objet.', parametres: [], exemple: 'revenirAuDébut()', executer: (l) => l.revenir() },
  { nom: 'récupérerObjetSuivant', description: 'Donne l\'objet suivant.', parametres: [], exemple: 'récupérerObjetSuivant()', executer: (l) => l.lireSuivant() },
  { nom: 'aEncoreDesObjets', description: 'Dit s\'il reste des objets à lire.', parametres: [], exemple: 'aEncoreDesObjets()', executer: (l) => l.reste() },
  { nom: 'supprimer', description: 'Supprime la liste. Ses objets restent à l\'écran.', parametres: [], exemple: 'supprimer()', executer: (l) => l.vider() },
]

export const CLASSE_LISTE: Classe = {
  nom: 'Liste',
  description: 'Garde plusieurs objets ou plusieurs textes, dans l\'ordre.',
  constructeurs: [{ parametres: [], exemple: 'new Liste()' }],
  commandes: COMMANDES,
}
