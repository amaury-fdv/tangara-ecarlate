import { Attente, ErreurTangara, type Classe, type Objet } from '../langage'
import type { ReponseProgramme } from '../moteur/protocole'
import { chercherFichier } from './fichiers'
import type { Monde } from './monde'

const PROGRAMMES = {
  fins: ['tgr'],
  absent: (nom: string) => `il n'y a pas de programme "${nom}" dans ton dossier`,
  ranger: 'Range l\'autre programme dans le même dossier que celui-ci.',
  trouves: 'Programmes trouvés',
  abime: (nom: string): [string, string] => [`${nom} ne peut pas être lu`, 'Ouvre-le dans Tangara pour vérifier ce qu\'il contient.'],
  inconnu: (nom: string): [string, string] => [`${nom} n'est pas un programme`, 'Le nom d\'un programme finit par .tgr.'],
}

/** Une deuxième fenêtre, avec son écran et son programme. Les variables sont les mêmes dans toutes les fenêtres, comme dans l'ancien Tangara. */
export class Fenetre implements Objet {
  readonly classe = CLASSE_FENETRE
  /** Son écran. */
  readonly monde: Monde
  /** Le programme qui a créé la fenêtre attend que celui de la fenêtre soit fini. */
  pret: Attente | null = null
  private fichier: string | null

  constructor(parent: Monde, nom: string | null) {
    this.fichier = nom
    this.monde = parent.nouvelleFenetre()
    if (nom === null) this.monde.montrer()
    // La fenêtre s'ouvre seulement si le programme existe.
    else this.pret = this.lire(nom)
  }

  /** Donner à une nouvelle fenêtre le nom d'une fenêtre ouverte ramène celle-ci devant : un bouton peut donc ouvrir la même plusieurs fois. */
  static ouvrir(parent: Monde, nom: string | null, ancien: unknown): Fenetre {
    if (!(ancien instanceof Fenetre) || !ancien.monde.ouverte) return new Fenetre(parent, nom)
    ancien.pret = null
    ancien.monde.montrer()
    if (nom !== null && nom !== ancien.fichier) parent.avertir(`La fenêtre ${ancien.nom()} est déjà ouverte : ${nom} n'est pas lancé.`, `Pour le lancer dedans, écris ${ancien.nom()}.chargerProgramme("${nom}");`)
    return ancien
  }

  private nom() {
    return this.monde.nomDe(this) ?? 'fenêtre'
  }

  private lire(nom: string): Attente {
    let reponse: ReponseProgramme | null = null
    this.monde.lireProgramme(nom, (r) => (reponse = r))
    return new Attente(0, () => reponse !== null, () => {
      const { nom: trouve, contenu, noms } = reponse!
      if (contenu === null) throw new ErreurTangara(...PROGRAMMES.abime(chercherFichier(noms.map((n) => ({ nom: n })), nom, PROGRAMMES).nom))
      this.fichier = nom
      this.monde.titre ??= trouve.slice(trouve.lastIndexOf('/') + 1).replace(/\.tgr$/i, '')
      this.monde.montrer()
      return new Attente(0, this.monde.charger(trouve, contenu))
    })
  }

  /** L'élève a pu fermer la fenêtre avec la croix : ce n'est pas une erreur, le programme continue. */
  siOuverte(action: () => Attente | void): Attente | void {
    if (this.monde.ouverte) return action()
    this.monde.avertir(`La fenêtre ${this.nom()} est fermée.`, `Pour l'ouvrir à nouveau, écris ${this.nom()} = new Fenêtre();`)
  }

  charger(nom: string) {
    return this.siOuverte(() => this.lire(nom))
  }

  executer(commande: string) {
    return this.siOuverte(() => new Attente(0, this.monde.enchainer([commande])))
  }
}

export const CLASSE_FENETRE: Classe = {
  nom: 'Fenêtre',
  description: 'Une deuxième fenêtre, avec son propre programme.',
  constructeurs: [
    { parametres: [{ nom: 'programme', type: 'texte' }], exemple: 'new Fenêtre("deux-amis.tgr")' },
    { parametres: [], exemple: 'new Fenêtre()' },
  ],
  commandes: [
    {
      nom: 'chargerProgramme',
      description: 'Lance un programme dans la fenêtre.',
      parametres: [{ nom: 'programme', type: 'texte' }],
      exemple: 'chargerProgramme("deux-amis.tgr")',
      executer: (f: Fenetre, [nom]) => f.charger(nom),
    },
    {
      nom: 'exécuterCommande',
      description: 'Exécute une commande dans la fenêtre.',
      parametres: [{ nom: 'commande', type: 'texte' }],
      exemple: 'exécuterCommande("minou = new Personnage(\\"chat\\")")',
      executer: (f: Fenetre, [commande]) => f.executer(commande),
    },
    { nom: 'montrer', description: 'Ramène la fenêtre devant les autres.', parametres: [], exemple: 'montrer()', executer: (f: Fenetre) => f.siOuverte(() => f.monde.montrer()) },
    // Pour les anciens programmes : la fenêtre suit déjà son plus grand cadre.
    { nom: 'ajusterTaille', description: 'Donne à la fenêtre la taille du plus grand cadre qui est dedans. C\'est déjà le cas sans cette commande.', parametres: [], exemple: 'ajusterTaille()', executer: () => undefined },
    {
      nom: 'supprimer',
      description: 'Ferme la fenêtre.',
      parametres: [],
      exemple: 'supprimer()',
      executer: (f: Fenetre) => {
        f.monde.fermer()
        // Le programme de la fenêtre a pu la fermer lui-même : il s'arrête ici.
        return new Attente(0)
      },
    },
  ],
}
