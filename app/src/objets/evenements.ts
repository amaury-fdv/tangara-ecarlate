import { ErreurTangara, nomProche, sansAccents, type Classe, type Commande, type Objet, type Valeur } from '../langage'
import type { Monde } from './monde'

/** Ce qui s'est passé. Chaque évènement remplit seulement ce qu'il connaît. */
export interface Details {
  objet: Objet
  x: number
  y: number
  rencontre?: Objet
  direction?: string
  directionAvant?: string
  image?: string
  imageAvant?: string
}

/** Un objet que l'élève donne à un évènement pour savoir ce qui s'est passé. */
export class Temoin implements Objet {
  readonly classe: Classe
  readonly monde: Monde
  details: Details | null = null

  constructor(monde: Monde, classe: Classe) {
    this.monde = monde
    this.classe = classe
  }

  /** Une partie de ce qu'il a vu. S'il n'a rien vu, l'élève est prévenu et le programme continue. */
  lire<T extends Valeur>(choisir: (d: Details) => T | undefined, sinon: T): T {
    const valeur = this.details ? choisir(this.details) : undefined
    if (valeur === undefined) this.monde.ecrire('Ce témoin n\'a encore rien vu de tel.')
    return valeur ?? sinon
  }

  nom(objet: Objet | undefined): string | undefined {
    return objet && (this.monde.nomDe(objet) ?? '')
  }
}

const ACTIONS_MAX = 100

/** Les commandes qu'un objet lance quand il lui arrive quelque chose. */
export class Evenements {
  afficher = false
  private readonly actions = new Map<string, { commande: string; temoin: Temoin | null }[]>()
  private readonly monde: Monde
  private readonly noms: string[]

  constructor(monde: Monde, noms: string[]) {
    this.monde = monde
    this.noms = noms
  }

  /** `cle` est le nom de l'évènement, avec parfois une précision : « collision:12 ». */
  ajouter(cle: string, commande: string, temoin: Temoin | null) {
    const liste = this.actions.get(cle) ?? []
    if (liste.length >= ACTIONS_MAX) throw new ErreurTangara('cet objet a trop de commandes', `Tangara en accepte ${ACTIONS_MAX} par évènement. Vérifie que ta boucle s'arrête bien.`)
    this.actions.set(cle, [...liste, { commande, temoin }])
  }

  ecoute(cle: string): boolean {
    return this.actions.has(cle)
  }

  /** Renvoie vrai si des commandes sont lancées. Les témoins sont remplis juste avant qu'elles commencent. */
  declencher(cle: string, details: Details, avant?: () => void): boolean {
    const liste = this.actions.get(cle)
    if (!liste) return false
    this.monde.lancer(liste.map((a) => a.commande), this.afficher, () => {
      avant?.()
      for (const { temoin } of liste) if (temoin) temoin.details = details
    })
    return true
  }

  oublier(nom: string) {
    const voulu = this.noms.find((n) => sansAccents(n).toLowerCase() === sansAccents(nom.trim()).toLowerCase())
    if (!voulu) {
      const proche = nomProche(nom, this.noms)
      throw new ErreurTangara(`l'évènement "${nom}" n'existe pas`, proche ? `Tu voulais peut-être écrire "${proche}".` : `Choisis parmi ${this.noms.join(', ')}.`)
    }
    for (const cle of [...this.actions.keys()]) if (cle === voulu || cle.startsWith(`${voulu}:`)) this.actions.delete(cle)
  }
}

export function lireTemoin(valeur: Valeur): Temoin {
  if (valeur instanceof Temoin) return valeur
  throw new ErreurTangara('la dernière valeur doit être un témoin', 'Crée-le avant : témoin = new Témoin();')
}

const COMMANDE = { nom: 'commande', type: 'texte' as const }
export const TEMOIN = { nom: 'témoin', type: 'tout' as const }

/** Les deux façons d'écrire une commande comme siClic : avec ou sans témoin. */
export function commandesEvenement<O extends { evenements: Evenements }>(nom: string, evenement: string, description: string, exemple: string): Commande<O>[] {
  return [
    { nom, description, parametres: [COMMANDE], exemple: `${nom}("${exemple}")`, executer: (o, [commande]) => o.evenements.ajouter(evenement, commande, null) },
    { nom, description: `${description} Le témoin garde les détails.`, parametres: [COMMANDE, TEMOIN], exemple: `${nom}("${exemple}", témoin)`, executer: (o, [commande, temoin]) => o.evenements.ajouter(evenement, commande, lireTemoin(temoin)) },
  ]
}

export const COMMANDES_EVENEMENTS: Commande<{ evenements: Evenements }>[] = [
  { nom: 'annulerCommandesEvénement', description: 'Oublie ce qu\'il faut faire pour cet évènement, par exemple "clic".', parametres: [{ nom: 'évènement', type: 'texte' }], exemple: 'annulerCommandesEvénement("clic")', executer: (o, [nom]) => o.evenements.oublier(nom) },
  { nom: 'afficherCommandes', description: 'Avec true, écrit les commandes chaque fois qu\'elles sont exécutées.', parametres: [{ nom: 'oui ou non', type: 'booleen' }], exemple: 'afficherCommandes(true)', executer: (o, [afficher]) => void (o.evenements.afficher = afficher) },
]

const lecture = <T extends Valeur>(nom: string, description: string, choisir: (d: Details, t: Temoin) => T | undefined, sinon: T): Commande<Temoin> => ({
  nom, description, parametres: [], exemple: `${nom}()`, executer: (t) => t.lire((d) => choisir(d, t), sinon),
})

const COMMANDES_TEMOIN: Commande<Temoin>[] = [
  lecture<Objet | null>('récupérerObjet', 'Donne l\'objet qui a réagi.', (d) => d.objet, null),
  lecture('récupérerNomObjet', 'Donne le nom de l\'objet qui a réagi.', (d, t) => t.nom(d.objet), ''),
  lecture('récupérerCoordonnéeX', 'Donne l\'endroit de l\'évènement, vers la droite.', (d) => d.x, 0),
  lecture('récupérerCoordonnéeY', 'Donne l\'endroit de l\'évènement, vers le bas.', (d) => d.y, 0),
  { nom: 'supprimer', description: 'Oublie ce que le témoin a vu.', parametres: [], exemple: 'supprimer()', executer: (t) => void (t.details = null) },
]

const classeTemoin = (nom: string, description: string, commandes: Commande<Temoin>[]): Classe => ({
  nom, description, constructeurs: [{ parametres: [], exemple: `new ${nom}()` }], commandes: [...commandes, ...COMMANDES_TEMOIN],
})

export const CLASSES_TEMOINS: Classe[] = [
  classeTemoin('Témoin', 'Garde ce qui s\'est passé pendant un évènement.', []),
  classeTemoin('TémoinCollision', 'Un témoin qui sait quel objet a été touché.', [
    lecture<Objet | null>('récupérerObjetRencontré', 'Donne l\'objet touché.', (d) => d.rencontre, null),
    lecture('récupérerNomObjetRencontré', 'Donne le nom de l\'objet touché.', (d, t) => t.nom(d.rencontre), ''),
  ]),
  classeTemoin('TémoinCroisement', 'Un témoin qui sait quel chemin un suiveur a croisé.', [
    lecture<Objet | null>('récupérerCheminRencontré', 'Donne le chemin croisé.', (d) => d.rencontre, null),
    lecture('récupérerNomCheminRencontré', 'Donne le nom du chemin croisé.', (d, t) => t.nom(d.rencontre), ''),
  ]),
  classeTemoin('TémoinChangementDirection', 'Un témoin qui sait dans quelle direction va l\'objet.', [
    lecture('récupérerDirection', 'Donne la nouvelle direction.', (d) => d.direction, ''),
    lecture('récupérerDirectionPrécédente', 'Donne la direction d\'avant.', (d) => d.directionAvant, ''),
  ]),
  classeTemoin('TémoinChangementImage', 'Un témoin qui sait quelle image est affichée.', [
    lecture('récupérerNomImage', 'Donne le nom de la nouvelle image.', (d) => d.image, ''),
    lecture('récupérerNomImagePrécédente', 'Donne le nom de l\'image d\'avant.', (d) => d.imageAvant, ''),
  ]),
]
