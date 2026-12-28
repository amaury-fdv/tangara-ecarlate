import { ErreurTangara, nomProche, sansAccents, type Classe } from '../langage'
import type { Dessin } from '../moteur/protocole'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, type ObjetRognable } from './commun'
import type { Monde } from './monde'
import squelettes from './squelettes.json'

interface Element {
  nom: string
  image: string
  x: number
  y: number
  largeur: number
  hauteur: number
}
export interface Squelette {
  elements: Element[]
  points: Record<string, number[]>
}
export const SQUELETTES = squelettes as Record<string, Squelette>

const MODELES: Record<string, string> = { garçon: 'garcon', fille: 'fille', chat: 'chat', chien: 'chien' }

// Mêmes réglages que l'ancien Tangara, pour un pas d'animation de 100 ms.
const PAS_DEPLACEMENT = 25
const PAS_ANGLE = 10
const PAS_ENTRE_RESPIRATIONS = 3
const AMPLITUDE_RESPIRATION = 3

export type Main = 'gauche' | 'droite'

/** Place à prévoir autour du dessin pour que les bras et la queue puissent tourner. */
function marges(s: Squelette) {
  const largeur = Math.max(...s.elements.map((e) => e.x + e.largeur))
  const hauteur = Math.max(...s.elements.map((e) => e.y + e.hauteur))
  const zone = { haut: 0, gauche: 0, droite: largeur, bas: hauteur }
  for (const [nomElement, nomPoint] of [['leftArm', 'leftShoulder'], ['rightArm', 'rightShoulder'], ['tail', 'tailBasis']] as const) {
    const e = s.elements.find((x) => x.nom === nomElement)
    const p = s.points[nomPoint]
    if (!e || !p) continue
    const [cx, cy] = p as [number, number]
    const dx = Math.max(cx - e.x, e.x + e.largeur - cx)
    const dy = Math.max(cy - e.y, e.y + e.hauteur - cy)
    const rayon = Math.trunc(Math.hypot(dx, dy))
    zone.haut = Math.min(zone.haut, cy - rayon)
    zone.gauche = Math.min(zone.gauche, cx - rayon)
    zone.droite = Math.max(zone.droite, cx + rayon)
    zone.bas = Math.max(zone.bas, cy + rayon)
  }
  return { gauche: -zone.gauche, haut: -zone.haut, largeur: zone.droite - zone.gauche, hauteur: zone.bas - zone.haut, dessinLargeur: largeur, dessinHauteur: hauteur }
}

function vers(actuel: number, but: number, pas: number): number {
  return actuel < but ? Math.min(actuel + pas, but) : Math.max(actuel - pas, but)
}

export class Personnage implements ObjetRognable {
  readonly classe = CLASSE_PERSONNAGE
  readonly id: number
  readonly monde: Monde
  visible = true
  largeur = 0
  hauteur = 0
  private rogne = false
  private modele = 'garcon'
  private x = 0
  private y = 0
  private butX = 0
  private butY = 0
  private brasGauche = 0
  private brasDroit = 0
  private butBrasGauche = 0
  private butBrasDroit = 0
  private respiration = 0
  private inspire = true
  private avantRespiration = PAS_ENTRE_RESPIRATIONS

  constructor(monde: Monde, type: string) {
    this.monde = monde
    this.id = monde.numero()
    this.choisirModele(type)
    monde.ajouter(this)
  }

  private choisirModele(type: string) {
    const nom = Object.keys(MODELES).find((m) => sansAccents(m) === sansAccents(type.trim().toLowerCase()))
    if (!nom) {
      const proche = nomProche(type, Object.keys(MODELES))
      throw new ErreurTangara(`le personnage "${type}" n'existe pas`, proche ? `Tu voulais peut-être écrire "${proche}".` : `Choisis parmi ${Object.keys(MODELES).join(', ')}.`)
    }
    this.modele = MODELES[nom]!
    const m = marges(SQUELETTES[this.modele]!)
    this.rogne = false
    this.largeur = m.largeur
    this.hauteur = m.hauteur
  }

  /** Change d'apparence en gardant les pieds au même endroit. */
  changer(type: string) {
    const avant = marges(SQUELETTES[this.modele]!)
    this.choisirModele(type)
    const apres = marges(SQUELETTES[this.modele]!)
    const dx = avant.gauche - apres.gauche + Math.trunc((avant.dessinLargeur - apres.dessinLargeur) / 2)
    const dy = avant.haut - apres.haut + avant.dessinHauteur - apres.dessinHauteur
    this.x += dx
    this.y += dy
    this.butX += dx
    this.butY += dy
    this.monde.change = true
  }

  dimensionner(largeur: number | null, hauteur: number | null) {
    this.rogne = true
    if (largeur !== null) this.largeur = Math.max(1, largeur)
    if (hauteur !== null) this.hauteur = Math.max(1, hauteur)
    this.monde.change = true
  }

  deplacer(dx: number, dy: number) {
    this.butX += dx
    this.butY += dy
  }

  arrivee() {
    return { x: this.butX, y: this.butY }
  }

  placer(x: number | null, y: number | null) {
    if (x !== null) this.x = this.butX = x
    if (y !== null) this.y = this.butY = y
    this.monde.change = true
  }

  tournerBrasGauche(angle: number) {
    this.butBrasGauche += angle
  }

  tournerBrasDroit(angle: number) {
    this.butBrasDroit += angle
  }

  animer(): boolean {
    const avant = [this.x, this.y, this.brasGauche, this.brasDroit, this.respiration].join()
    this.x = vers(this.x, this.butX, PAS_DEPLACEMENT)
    this.y = vers(this.y, this.butY, PAS_DEPLACEMENT)
    this.brasGauche = vers(this.brasGauche, this.butBrasGauche, PAS_ANGLE)
    this.brasDroit = vers(this.brasDroit, this.butBrasDroit, PAS_ANGLE)
    if (--this.avantRespiration <= 0) {
      this.avantRespiration = PAS_ENTRE_RESPIRATIONS
      this.respiration += this.inspire ? -1 : 1
      if (this.respiration <= -AMPLITUDE_RESPIRATION) this.inspire = false
      if (this.respiration >= 0) this.inspire = true
    }
    return avant !== [this.x, this.y, this.brasGauche, this.brasDroit, this.respiration].join()
  }

  /** Où se trouve cette main sur l'écran. Elle tourne avec le bras, autour de l'épaule. */
  main(cote: Main): { x: number; y: number } {
    const { points } = SQUELETTES[this.modele]!
    const m = marges(SQUELETTES[this.modele]!)
    const [[mx, my], [ex, ey]] = (cote === 'gauche' ? [points.leftHand, points.leftShoulder] : [points.rightHand, points.rightShoulder]) as [[number, number], [number, number]]
    const { brasGauche, brasDroit } = this.angles()
    const angle = ((cote === 'gauche' ? brasGauche : brasDroit) * Math.PI) / 180
    const [dx, dy] = [mx - ex, my - ey]
    return { x: this.x + m.gauche + ex + dx * Math.cos(angle) - dy * Math.sin(angle), y: this.y + m.haut + ey + dx * Math.sin(angle) + dy * Math.cos(angle) }
  }

  /** Les bras d'un enfant bougent un peu quand il respire. Un animal bouge la queue. */
  private angles() {
    const animal = SQUELETTES[this.modele]!.elements.some((e) => e.nom === 'tail')
    const souffle = animal ? 0 : this.respiration
    return { brasGauche: this.brasGauche + souffle, brasDroit: this.brasDroit - souffle, queue: animal ? this.respiration : 0, torse: souffle }
  }

  dessiner(): Dessin {
    const m = marges(SQUELETTES[this.modele]!)
    return {
      genre: 'personnage', id: this.id, nom: null, classe: this.classe.nom, modele: this.modele,
      x: this.x, y: this.y, largeur: this.largeur, hauteur: this.hauteur, margeGauche: m.gauche, margeHaut: m.haut,
      rogne: this.rogne,
      ...this.angles(),
    }
  }
}

const bras = (nom: string, description: string, action: (p: Personnage, angle: number) => void) => ({
  nom,
  description,
  parametres: [{ nom: 'angle', type: 'entier' as const }],
  exemple: `${nom}(45)`,
  executer: (p: Personnage, [angle]: number[]) => action(p, angle!),
})

export const CLASSE_PERSONNAGE: Classe = {
  nom: 'Personnage',
  description: 'Un personnage animé qui bouge et lève les bras.',
  constructeurs: [
    { parametres: [{ nom: 'type', type: 'texte' }], exemple: 'new Personnage("chat")' },
    { parametres: [], exemple: 'new Personnage()' },
  ],
  commandes: [
    ...COMMANDES_COMMUNES,
    ...COMMANDES_TAILLE,
    {
      nom: 'changer',
      description: 'Change de personnage : "garçon", "fille", "chat" ou "chien".',
      parametres: [{ nom: 'type', type: 'texte' }],
      exemple: 'changer("chien")',
      executer: (p: Personnage, [type]) => p.changer(type),
    },
    bras('leverBrasGauche', 'Lève le bras gauche.', (p, angle) => p.tournerBrasGauche(-angle)),
    bras('baisserBrasGauche', 'Baisse le bras gauche.', (p, angle) => p.tournerBrasGauche(angle)),
    bras('leverBrasDroit', 'Lève le bras droit.', (p, angle) => p.tournerBrasDroit(angle)),
    bras('baisserBrasDroit', 'Baisse le bras droit.', (p, angle) => p.tournerBrasDroit(-angle)),
  ],
}
