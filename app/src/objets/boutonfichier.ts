import type { Classe } from '../langage'
import { Bouton, CLASSE_BOUTON } from './bouton'
import { remplacerPourcent } from './reglages'

/** Un bouton qui ouvre la fenêtre de l'ordinateur pour choisir un fichier. */
export class BoutonFichier extends Bouton {
  override readonly classe: Classe = CLASSE_BOUTON_FICHIER
  /** Vrai pour choisir où enregistrer, faux pour ouvrir. */
  enregistre = false
  private ouvert = false

  override clic(): string[] {
    if (this.ouvert || !this.actif || !this.visible) return []
    this.ouvert = true
    this.monde.choisirFichier(this.enregistre, (nom) => {
      this.ouvert = false
      if (nom === null) return
      const sur = nom.replace(/["\\]/g, '\\$&')
      this.monde.lancer(super.clic().map((c) => remplacerPourcent(c, sur)), false)
    })
    return []
  }
}

const simple = (nom: string, description: string, enregistre: boolean) => ({
  nom, description, parametres: [], exemple: `${nom}()`, executer: (b: BoutonFichier) => void (b.enregistre = enregistre),
})

export const CLASSE_BOUTON_FICHIER: Classe = {
  nom: 'BoutonFichier',
  description: 'Un bouton pour choisir un fichier de l\'ordinateur.',
  constructeurs: [{ parametres: [{ nom: 'texte', type: 'texte' }], exemple: 'new BoutonFichier("Choisir une image")' }, { parametres: [], exemple: 'new BoutonFichier()' }],
  commandes: [
    {
      nom: 'ajouterCommande', description: 'Ajoute une commande à lancer quand un fichier est choisi. Entre guillemets, % est remplacé par le nom du fichier.',
      parametres: [{ nom: 'commande', type: 'texte' }], exemple: 'ajouterCommande("tangara.écrire("%")")', executer: (b: BoutonFichier, [commande]) => b.ajouterCommande(commande),
    },
    simple('charger', 'Le bouton sert à ouvrir un fichier. C\'est le réglage de départ.', false),
    simple('enregistrer', 'Le bouton sert à choisir où enregistrer un fichier.', true),
    ...CLASSE_BOUTON.commandes.filter((c) => c.nom !== 'ajouterCommande'),
  ],
}
