import { ErreurTangara, type Objet } from '../langage'
import type { Dessin } from '../moteur/protocole'

/** Un objet visible à l'écran. */
export interface ObjetVisible extends Objet {
  readonly id: number
  visible: boolean
  dessiner(): Dessin
  /** Avance l'animation d'un pas (dix fois par seconde). Renvoie vrai si le dessin a changé. */
  animer?(): boolean
  /** Commandes à lancer quand on clique sur l'objet. */
  clic?(): string[]
}

const OBJETS_MAX = 500

/** Tout ce qui se trouve à l'écran, et ce que les objets peuvent demander au moteur. */
export class Monde {
  private readonly objets = new Map<number, ObjetVisible>()
  private prochain = 1
  /** Vrai si l'écran doit être redessiné. */
  change = true
  /** Vrai après tangara.pause() : les objets ne bougent plus. */
  fige = false
  /** Titre choisi avec tangara.définirTitre. */
  titre: string | null = null
  readonly ecrire: (texte: string) => void
  readonly reinitialiser: () => void

  constructor(ecrire: (texte: string) => void, reinitialiser: () => void) {
    this.ecrire = ecrire
    this.reinitialiser = reinitialiser
  }

  nommer(titre: string) {
    this.titre = titre.slice(0, 200)
    this.change = true
  }

  numero(): number {
    return this.prochain++
  }

  ajouter(objet: ObjetVisible) {
    if (this.objets.size >= OBJETS_MAX) {
      throw new ErreurTangara('il y a trop d\'objets à l\'écran', `Tangara en accepte ${OBJETS_MAX}. Vérifie que ta boucle s'arrête bien.`)
    }
    this.objets.set(objet.id, objet)
    this.change = true
  }

  retirer(objet: ObjetVisible) {
    this.objets.delete(objet.id)
    this.change = true
  }

  chercher(id: number): ObjetVisible | undefined {
    return this.objets.get(id)
  }

  vider() {
    this.objets.clear()
    this.fige = false
    this.change = true
  }

  animer() {
    if (this.fige) return
    for (const objet of this.objets.values()) if (objet.animer?.()) this.change = true
  }

  aDesAnimations(): boolean {
    if (this.fige) return false
    for (const objet of this.objets.values()) if (objet.animer) return true
    return false
  }

  dessiner(): Dessin[] {
    const dessins = [...this.objets.values()].filter((o) => o.visible).map((o) => o.dessiner())
    // Un cadre est un fond : il ne cache jamais les autres objets.
    return [...dessins.filter((d) => d.genre === 'cadre'), ...dessins.filter((d) => d.genre !== 'cadre')]
  }
}
