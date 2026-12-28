import { ErreurTangara, sansAccents, type Classe, type Commande, type Valeur } from '../langage'
import { CLASSE_IMAGE, Image } from './images'
import { type Main, Personnage } from './personnage'

const MAINS: Record<string, Main> = { maindroite: 'droite', maingauche: 'gauche' }

/** Une image qu'un personnage emporte dès que sa main la touche. */
export class AEmporter extends Image {
  override readonly classe: Classe = CLASSE_A_EMPORTER
  private readonly surveilles: { qui: Personnage; main: Main }[] = []
  private porteur: { qui: Personnage; main: Main } | null = null
  private message: string | null = null

  surveiller(qui: Valeur, nomMain: string) {
    if (!(qui instanceof Personnage)) throw new ErreurTangara('surveiller attend un Personnage', 'Crée-le avant : milo = new Personnage("garçon");')
    const main = MAINS[sansAccents(nomMain.trim()).toLowerCase()]
    if (!main) throw new ErreurTangara(`la main "${nomMain}" n'existe pas`, 'Choisis "mainDroite" ou "mainGauche".')
    if (!this.surveilles.some((s) => s.qui === qui && s.main === main)) this.surveilles.push({ qui, main })
  }

  definirMessage(message: string) {
    this.message = message
  }

  /** Après les personnages, pour rester exactement dans leur main. */
  suivre() {
    // Un personnage supprimé lâche ce qu'il porte.
    if (this.porteur && !this.present(this.porteur.qui)) this.porteur = null
    if (!this.porteur) {
      this.porteur = this.surveilles.find(({ qui, main }) => this.present(qui) && this.contient(qui.main(main))) ?? null
      if (!this.porteur) return
      if (this.message !== null) this.monde.ecrire(this.message)
    }
    const { x, y } = this.porteur.qui.main(this.porteur.main)
    const [gauche, haut] = [Math.round(x - this.largeur / 2), Math.round(y - this.hauteur / 2)]
    if (gauche !== this.x || haut !== this.y) this.placer(gauche, haut)
  }

  private present(qui: Personnage): boolean {
    return this.monde.chercher(qui.id) === qui
  }

  private contient({ x, y }: { x: number; y: number }): boolean {
    return x >= this.x && x < this.x + this.largeur && y >= this.y && y < this.y + this.hauteur
  }
}

const COMMANDES: Commande<AEmporter>[] = [
  { nom: 'surveiller', description: 'Choisit qui peut le prendre, et avec quelle main : "mainDroite" ou "mainGauche".', parametres: [{ nom: 'personnage', type: 'tout' }, { nom: 'main', type: 'texte' }], exemple: 'surveiller(milo, "mainDroite")', executer: (o, [qui, main]) => o.surveiller(qui, main) },
  { nom: 'définirMessage', description: 'Écrit ce message quand l\'objet est pris.', parametres: [{ nom: 'message', type: 'texte' }], exemple: 'définirMessage("Attrapé !")', executer: (o, [message]) => o.definirMessage(message) },
]

export const CLASSE_A_EMPORTER: Classe = {
  nom: 'AEmporter',
  description: 'Une image qu\'un personnage emporte quand sa main la touche.',
  constructeurs: [{ parametres: [{ nom: 'nom', type: 'texte' }], exemple: 'new AEmporter("balle.png")' }, { parametres: [], exemple: 'new AEmporter()' }],
  commandes: [...COMMANDES, ...CLASSE_IMAGE.commandes],
}
