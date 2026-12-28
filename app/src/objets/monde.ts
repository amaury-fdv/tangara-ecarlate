import { ErreurTangara, type Objet } from '../langage'
import type { Dessin, DessinAEnregistrer, Dialogue, FichierImage } from '../moteur/protocole'

/** Un objet visible à l'écran. */
export interface ObjetVisible extends Objet {
  readonly id: number
  visible: boolean
  dessiner(): Dessin
  /** Avance l'animation d'un pas (dix fois par seconde). Renvoie vrai si le dessin a changé. */
  animer?(): boolean
  /** Commandes à lancer quand on clique sur l'objet. */
  clic?(): string[]
  /** L'élève a écrit dans l'objet. */
  saisir?(texte: string, valide: boolean): void
  /** L'élève a dessiné sur l'objet. */
  tracer?(points: string): void
}

/** Un objet qui agit de lui-même à un moment choisi, comme Minuteur. */
export interface Minuterie {
  /** Dans le temps du monde, ou null si elle est arrêtée. */
  reveil: number | null
  sonner(): void
}

/** Une petite fenêtre qui attend une réponse. */
export interface FenetreMonde extends Dialogue {
  repondre(choix: number): void
}

export interface Clavier {
  appuyer(touche: string): void
  relacher(touche: string): void
}

const OBJETS_MAX = 500
const MINUTERIES_MAX = 200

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
  /** Temps passé en millisecondes, sans compter les pauses. */
  temps = 0
  readonly claviers = new Set<Clavier>()
  /** Les images du dossier du programme. */
  images: FichierImage[] = []
  private readonly minuteries = new Set<Minuterie>()
  private fenetres: FenetreMonde[] = []
  readonly ecrire: (texte: string) => void
  readonly reinitialiser: () => void
  /** Lance des commandes, par exemple celles d'un minuteur. `afficher` les écrit aussi pour l'élève. */
  readonly lancer: (commandes: string[], afficher: boolean) => void

  /** Écrit une feuille dans un fichier. `suite` est appelée même si cela n'a pas marché. */
  readonly enregistrer: (dessin: DessinAEnregistrer, suite: () => void) => void

  constructor(ecrire: (texte: string) => void, reinitialiser: () => void, lancer: (commandes: string[], afficher: boolean) => void, enregistrer: (dessin: DessinAEnregistrer, suite: () => void) => void) {
    this.enregistrer = enregistrer
    this.ecrire = ecrire
    this.reinitialiser = reinitialiser
    this.lancer = lancer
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

  /** Enlève ce qui se voit. Les minuteurs et le clavier continuent. */
  effacer() {
    this.objets.clear()
    this.change = true
  }

  vider() {
    this.effacer()
    this.arreter()
    this.claviers.clear()
    this.fige = false
  }

  /** Plus rien ne se passe tout seul. */
  arreter() {
    this.minuteries.clear()
    this.fenetres = []
    this.change = true
  }

  /** À appeler quand une minuterie démarre. Elle est oubliée d'elle-même quand elle s'arrête. */
  surveiller(minuterie: Minuterie) {
    if (this.minuteries.size >= MINUTERIES_MAX && !this.minuteries.has(minuterie)) {
      throw new ErreurTangara('il y a trop de minuteurs en marche', `Tangara en accepte ${MINUTERIES_MAX}. Vérifie que ta boucle s'arrête bien.`)
    }
    this.minuteries.add(minuterie)
  }

  passer(ms: number) {
    if (!this.fige) this.temps += ms
  }

  sonner() {
    if (this.fige) return
    for (const m of [...this.minuteries]) {
      if (m.reveil !== null && m.reveil <= this.temps) m.sonner()
      if (m.reveil === null) this.minuteries.delete(m)
    }
  }

  /** Délai avant la prochaine minuterie, ou null. */
  prochainReveil(): number | null {
    if (this.fige) return null
    const moments = [...this.minuteries].flatMap((m) => m.reveil ?? [])
    return moments.length === 0 ? null : Math.max(0, Math.min(...moments) - this.temps)
  }

  /** Affiche la fenêtre dès que les précédentes sont fermées. */
  ouvrir(fenetre: FenetreMonde) {
    this.fenetres.push(fenetre)
    this.change = true
  }

  estOuverte(fenetre: FenetreMonde): boolean {
    return this.fenetres.includes(fenetre)
  }

  repondre(id: number, choix: number) {
    const fenetre = this.fenetres[0]
    if (fenetre?.id !== id) return
    this.fenetres.shift()
    this.change = true
    fenetre.repondre(choix)
  }

  dialogue(): Dialogue | null {
    const f = this.fenetres[0]
    return f ? { id: f.id, texte: f.texte, boutons: f.boutons } : null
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
