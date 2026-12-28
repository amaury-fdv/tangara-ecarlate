import { Attente, ErreurTangara, enTexte, type Classe, type Objet } from '../langage'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, Commandes, ObjetSimple } from './commun'
import type { FenetreMonde, Monde } from './monde'
import { affichable } from './texte'

/** Un message ou une question. Le programme attend la réponse avant de continuer. */
abstract class Fenetre implements Objet {
  abstract readonly classe: Classe
  texte: string
  protected abstract readonly boutons: string[]
  protected abstract readonly commandes: Commandes[]
  private readonly monde: Monde

  constructor(monde: Monde, texte: string) {
    this.monde = monde
    this.texte = texte
  }

  ouvrir(): Attente {
    if (this.texte.trim() === '') throw new ErreurTangara('il n\'y a rien à afficher', 'Choisis d\'abord le texte avec définirTexte.')
    // La même question peut être posée deux fois de suite : chaque fenêtre a son numéro.
    let finies: () => boolean = () => true
    const fenetre: FenetreMonde = {
      id: this.monde.numero(),
      texte: affichable(this.texte),
      boutons: this.boutons,
      repondre: (choix) => (finies = this.monde.enchainer((this.commandes[choix] ?? this.commandes.at(-1)!).liste)),
    }
    this.monde.ouvrir(fenetre)
    // Comme dans l'ancien Tangara, les commandes de la réponse passent avant la suite du programme.
    return new Attente(0, () => !this.monde.estOuverte(fenetre) && finies())
  }
}

export class Question extends Fenetre {
  readonly classe = CLASSE_QUESTION
  readonly oui = new Commandes()
  readonly non = new Commandes()
  protected readonly boutons = ['Oui', 'Non']
  protected readonly commandes = [this.oui, this.non]
}

export class Information extends Fenetre {
  readonly classe = CLASSE_INFORMATION
  readonly suite = new Commandes()
  protected readonly boutons = ['OK']
  protected readonly commandes = [this.suite]
}

const COMMANDE = [{ nom: 'commande', type: 'texte' as const }]
const definirTexte = (exemple: string) => ({
  nom: 'définirTexte',
  description: 'Change le texte affiché.',
  parametres: [{ nom: 'texte', type: 'tout' as const }],
  exemple,
  executer: (f: Fenetre, [texte]: any[]) => void (f.texte = enTexte(texte)),
})
const constructeurs = (nom: string, texte: string) => [
  { parametres: [{ nom: 'texte', type: 'texte' as const }], exemple: `new ${nom}("${texte}")` },
  { parametres: [], exemple: `new ${nom}()` },
]

export const CLASSE_QUESTION: Classe = {
  nom: 'Question',
  description: 'Pose une question à laquelle on répond par oui ou par non.',
  constructeurs: constructeurs('Question', 'On avance ?'),
  commandes: [
    { nom: 'poser', description: 'Affiche la question et attend la réponse.', parametres: [], exemple: 'poser()', executer: (q: Question) => q.ouvrir() },
    definirTexte('définirTexte("On y va ?")'),
    { nom: 'ajouterCommandeOui', description: 'Ajoute une commande pour la réponse oui.', parametres: COMMANDE, exemple: 'ajouterCommandeOui("tangara.écrire("oui")")', executer: (q: Question, [c]) => q.oui.ajouter(c) },
    { nom: 'ajouterCommandeNon', description: 'Ajoute une commande pour la réponse non.', parametres: COMMANDE, exemple: 'ajouterCommandeNon("tangara.écrire("non")")', executer: (q: Question, [c]) => q.non.ajouter(c) },
    { nom: 'supprimerCommandesOui', description: 'Oublie les commandes de la réponse oui.', parametres: [], exemple: 'supprimerCommandesOui()', executer: (q: Question) => q.oui.vider() },
    { nom: 'supprimerCommandesNon', description: 'Oublie les commandes de la réponse non.', parametres: [], exemple: 'supprimerCommandesNon()', executer: (q: Question) => q.non.vider() },
    { nom: 'supprimer', description: 'Supprime la question.', parametres: [], exemple: 'supprimer()', executer: () => undefined },
  ],
}

export const CLASSE_INFORMATION: Classe = {
  nom: 'Information',
  description: 'Affiche un message dans une petite fenêtre.',
  constructeurs: constructeurs('Information', 'Prêt à jouer ?'),
  commandes: [
    { nom: 'montrer', description: 'Affiche le message et attend qu\'on le ferme.', parametres: [], exemple: 'montrer()', executer: (i: Information) => i.ouvrir() },
    definirTexte('définirTexte("Bravo !")'),
    { nom: 'ajouterCommande', description: 'Ajoute une commande à exécuter quand on ferme le message.', parametres: COMMANDE, exemple: 'ajouterCommande("tangara.écrire("fermé")")', executer: (i: Information, [c]) => i.suite.ajouter(c) },
    { nom: 'supprimerCommandes', description: 'Oublie toutes les commandes.', parametres: [], exemple: 'supprimerCommandes()', executer: (i: Information) => i.suite.vider() },
    { nom: 'supprimer', description: 'Supprime le message.', parametres: [], exemple: 'supprimer()', executer: () => undefined },
  ],
}

const LETTRES_MAX = 2000

export class ZoneSaisie extends ObjetSimple {
  readonly classe = CLASSE_ZONE_SAISIE
  readonly commandes = new Commandes()
  texte = ''
  private version = 0

  constructor(monde: Monde) {
    super(monde, 200, 36)
  }

  ecrire(texte: string) {
    this.texte = texte.replaceAll('\n', ' ').slice(0, LETTRES_MAX)
    this.version++
    this.monde.change = true
  }

  saisir(texte: string, valide: boolean) {
    this.texte = texte.slice(0, LETTRES_MAX)
    // Si l'écran est montré ailleurs ensuite, il doit connaître ce texte.
    this.monde.change = true
    if (valide) this.monde.lancer(this.commandes.liste, false)
  }

  dessiner() {
    return { ...this.place(), genre: 'saisie' as const, texte: this.texte, version: this.version }
  }
}

export const CLASSE_ZONE_SAISIE: Classe = {
  nom: 'ZoneSaisie',
  description: 'Une case où l\'on peut écrire.',
  constructeurs: [{ parametres: [], exemple: 'new ZoneSaisie()' }],
  commandes: [
    { nom: 'récupérerTexte', description: 'Donne le texte écrit dans la case.', parametres: [], exemple: 'récupérerTexte()', executer: (z: ZoneSaisie) => z.texte },
    { nom: 'définirTexte', description: 'Écrit dans la case.', parametres: [{ nom: 'texte', type: 'tout' }], exemple: 'définirTexte("Tom")', executer: (z: ZoneSaisie, [texte]) => z.ecrire(enTexte(texte)) },
    { nom: 'ajouterCommande', description: 'Ajoute une commande à exécuter quand on appuie sur Entrée.', parametres: COMMANDE, exemple: 'ajouterCommande("tangara.écrire("lu")")', executer: (z: ZoneSaisie, [c]) => z.commandes.ajouter(c) },
    { nom: 'supprimerCommandes', description: 'Oublie toutes les commandes.', parametres: [], exemple: 'supprimerCommandes()', executer: (z: ZoneSaisie) => z.commandes.vider() },
    ...COMMANDES_TAILLE,
    ...COMMANDES_COMMUNES,
  ],
}
