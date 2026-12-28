import { ErreurTangara, type Classe, type Valeur } from '../langage'
import type { EtapeSouris } from '../moteur/protocole'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import type { Monde } from './monde'
import { Son } from './sons'

const ZOOM_DEPART = 61
const ZOOM_MAX = 1001
const PAS_ZOOM = 20

/** Montre la forme d'un son, et l'endroit qu'on écoute. */
export class AffichageSon extends ObjetSimple {
  readonly classe = CLASSE_AFFICHAGE_SON
  private son: Son | null = null
  /** Nombre de pixels pour une seconde. */
  private zoom = ZOOM_DEPART
  /** Où l'élève a cliqué, en pixels depuis la gauche. */
  private curseur = 0
  /** Le son jouait au pas précédent. */
  private jouait = false

  constructor(monde: Monde, son: Valeur) {
    super(monde, 400, 100)
    if (son === null) return
    try {
      this.montrer(son)
    } catch (erreur) {
      monde.retirer(this)
      throw erreur
    }
  }

  montrer(son: Valeur) {
    if (!(son instanceof Son)) throw new ErreurTangara('AffichageSon montre seulement un Son', 'Crée-le avant : miaou = new Son("miaou.wav");')
    this.son = son
    this.curseur = 0
    this.monde.change = true
  }

  zoomer(sens: 1 | -1) {
    this.zoom = Math.max(1, Math.min(ZOOM_MAX, this.zoom + sens * PAS_ZOOM))
    this.curseur = 0
    this.monde.change = true
  }

  placeCurseur() {
    return Math.floor((this.curseur * 1000) / this.zoom)
  }

  souris(etape: EtapeSouris, x: number) {
    const partie = this.son?.partie()
    if (etape === 'fin' || !partie) return
    this.curseur = Math.max(0, Math.min(x - this.x, this.largeur, ((partie.fin - partie.debut) * this.zoom) / 1000))
    this.monde.change = true
  }

  suivre() {
    const joue = this.son?.joue() ?? false
    if (joue || this.jouait) this.monde.change = true
    this.jouait = joue
  }

  /** Encore un pas quand le son est fini, pour enlever le trait rouge. */
  enMarche() {
    return this.jouait || (this.son?.joue() ?? false)
  }

  dessiner() {
    const partie = this.son?.partie() ?? null
    const lecture = this.son?.lecture() ?? null
    return { ...this.place(), genre: 'onde' as const, son: partie, zoom: this.zoom, curseur: this.curseur > 0 ? this.curseur : null, lecture: lecture === null ? null : (lecture * this.zoom) / 1000 }
  }
}

const simple = (nom: string, description: string, executer: (a: AffichageSon) => Valeur | void) => ({ nom, description, parametres: [], exemple: `${nom}()`, executer })

export const CLASSE_AFFICHAGE_SON: Classe = {
  nom: 'AffichageSon',
  description: 'Montre la forme d\'un son.',
  constructeurs: [{ parametres: [{ nom: 'son', type: 'tout' }], exemple: 'new AffichageSon(miaou)' }, { parametres: [], exemple: 'new AffichageSon()' }],
  commandes: [
    { nom: 'définirSon', description: 'Choisit le son à montrer.', parametres: [{ nom: 'son', type: 'tout' }], exemple: 'définirSon(miaou)', executer: (a: AffichageSon, [son]) => a.montrer(son) },
    simple('zoomer', 'Montre plus de détails.', (a) => a.zoomer(1)),
    simple('dézoomer', 'Montre une plus grande partie du son.', (a) => a.zoomer(-1)),
    simple('récupérerPositionCurseur', 'Donne l\'endroit où l\'on a cliqué. 1000 vaut une seconde.', (a) => a.placeCurseur()),
    ...COMMANDES_TAILLE,
    ...COMMANDES_COMMUNES,
  ],
}
