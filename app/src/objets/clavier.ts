import { ErreurTangara, nomProche, sansAccents, type Classe, type Objet } from '../langage'
import { Commandes } from './commun'
import type { Clavier, Minuterie, Monde } from './monde'

/** Une touche gardée appuyée répète ses commandes au rythme des personnages : ils s'arrêtent dès qu'on la relâche. */
const REPETITION_MS = 100

const TOUCHES = ['gauche', 'droite', 'haut', 'bas', 'espace', 'entrée']

function lireTouche(nom: string): string {
  // " " seul est la touche espace, comme dans l'ancien Tangara.
  if (nom === ' ') return 'espace'
  const cle = sansAccents(nom.trim().toLowerCase())
  if ([...cle].length === 1) return cle
  const trouvee = TOUCHES.find((t) => sansAccents(t) === cle)
  if (trouvee) return sansAccents(trouvee)
  const proche = nomProche(nom, TOUCHES)
  throw new ErreurTangara(`la touche "${nom}" n'existe pas`, proche ? `Tu voulais peut-être écrire "${proche}".` : `Écris une seule lettre, ou choisis parmi ${TOUCHES.join(', ')}.`)
}

export class CommandesClavier implements Objet, Clavier, Minuterie {
  readonly classe = CLASSE_CLAVIER
  reveil: number | null = null
  afficher = false
  private readonly monde: Monde
  private readonly appui = new Map<string, Commandes>()
  private readonly repos = new Map<string, Commandes>()
  private readonly reposComplet = new Commandes()
  private readonly enfoncees = new Set<string>()

  constructor(monde: Monde) {
    this.monde = monde
    monde.claviers.add(this)
    monde.change = true
  }

  private static ranger(carte: Map<string, Commandes>, touche: string, commande: string) {
    const cle = lireTouche(touche)
    if (!carte.has(cle)) carte.set(cle, new Commandes())
    carte.get(cle)!.ajouter(commande)
  }

  ajouter(touche: string, commande: string) {
    CommandesClavier.ranger(this.appui, touche, commande)
  }

  ajouterRepos(touche: string | null, commande: string) {
    if (touche === null) this.reposComplet.ajouter(commande)
    else CommandesClavier.ranger(this.repos, touche, commande)
  }

  supprimer(touche: string) {
    this.appui.delete(lireTouche(touche))
  }

  supprimerRepos() {
    this.reposComplet.vider()
  }

  activer(actif: boolean) {
    if (actif) this.monde.claviers.add(this)
    else this.monde.claviers.delete(this)
    this.enfoncees.clear()
    this.reveil = null
    this.monde.change = true
  }

  appuyer(touche: string) {
    const cle = sansAccents(touche)
    const commandes = this.appui.get(cle)
    if (!commandes || this.enfoncees.has(cle)) return
    this.enfoncees.add(cle)
    this.monde.lancer(commandes.liste, this.afficher)
    if (this.reveil !== null) return
    this.reveil = this.monde.temps + REPETITION_MS
    this.monde.surveiller(this)
  }

  relacher(touche: string) {
    const cle = sansAccents(touche)
    const seule = this.enfoncees.delete(cle) && this.enfoncees.size === 0
    this.monde.lancer(this.repos.get(cle)?.liste ?? [], this.afficher)
    if (!seule) return
    this.reveil = null
    this.monde.lancer(this.reposComplet.liste, this.afficher)
  }

  sonner() {
    this.reveil = this.monde.temps + REPETITION_MS
    for (const touche of this.enfoncees) this.monde.lancer(this.appui.get(touche)?.liste ?? [], this.afficher)
  }
}

const COMMANDE = { nom: 'commande', type: 'texte' as const }
const TOUCHE = { nom: 'touche', type: 'texte' as const }

export const CLASSE_CLAVIER: Classe = {
  nom: 'CommandesClavier',
  description: 'Exécute des commandes quand on appuie sur une touche.',
  constructeurs: [{ parametres: [], exemple: 'new CommandesClavier()' }],
  commandes: [
    {
      nom: 'ajouterCommande',
      description: 'Associe une commande à une touche : "gauche", "droite", "haut", "bas", "espace", "entrée" ou une lettre.',
      parametres: [TOUCHE, COMMANDE],
      exemple: 'ajouterCommande("espace", "tangara.écrire("saut")")',
      executer: (c: CommandesClavier, [touche, commande]) => c.ajouter(touche, commande),
    },
    {
      nom: 'ajouterCommandeRepos',
      description: 'Exécute la commande quand on relâche cette touche.',
      parametres: [TOUCHE, COMMANDE],
      exemple: 'ajouterCommandeRepos("espace", "tangara.écrire("fini")")',
      executer: (c: CommandesClavier, [touche, commande]) => c.ajouterRepos(touche, commande),
    },
    {
      nom: 'ajouterCommandeRepos',
      description: 'Exécute la commande quand plus aucune touche n\'est appuyée.',
      parametres: [COMMANDE],
      exemple: 'ajouterCommandeRepos("tangara.écrire("fini")")',
      executer: (c: CommandesClavier, [commande]) => c.ajouterRepos(null, commande),
    },
    { nom: 'supprimerCommandes', description: 'Oublie les commandes de cette touche.', parametres: [TOUCHE], exemple: 'supprimerCommandes("espace")', executer: (c: CommandesClavier, [touche]) => c.supprimer(touche) },
    { nom: 'supprimerCommandesRepos', description: 'Oublie les commandes prévues quand plus aucune touche n\'est appuyée.', parametres: [], exemple: 'supprimerCommandesRepos()', executer: (c: CommandesClavier) => c.supprimerRepos() },
    { nom: 'activer', description: 'Écoute le clavier.', parametres: [], exemple: 'activer()', executer: (c: CommandesClavier) => c.activer(true) },
    { nom: 'désactiver', description: 'N\'écoute plus le clavier.', parametres: [], exemple: 'désactiver()', executer: (c: CommandesClavier) => c.activer(false) },
    {
      nom: 'afficherCommandes',
      description: 'Avec true, écrit les commandes chaque fois qu\'elles sont exécutées.',
      parametres: [{ nom: 'oui ou non', type: 'booleen' }],
      exemple: 'afficherCommandes(true)',
      executer: (c: CommandesClavier, [afficher]) => void (c.afficher = afficher),
    },
    { nom: 'supprimer', description: 'N\'écoute plus le clavier et supprime l\'objet.', parametres: [], exemple: 'supprimer()', executer: (c: CommandesClavier) => c.activer(false) },
  ],
}
