import type { Annonce, Dessin, Dialogue, ErreurAffichee, EtatMoteur, FenetreOuverte, Geste } from '../moteur/protocole'
import type { CreerMoteur, Moteur } from './application'

export interface EtatDemo {
  code: string
  marche: EtatMoteur
  ligne: number | null
  /** Erreur dans le code de la démo, avec sa ligne. */
  erreur: ErreurAffichee | null
  scene: Dessin[]
  fenetres: FenetreOuverte[]
  dialogue: Dialogue | null
  clavier: boolean
  /** Dernier message écrit, ou ce qui n'a pas marché dans une commande essayée. */
  dit: { texte: string; erreur: boolean } | null
}

/** La démo d'une fiche : elle a son propre moteur, le programme de l'élève n'est jamais touché. */
export class Demo {
  etat: EtatDemo
  private readonly abonnes = new Set<() => void>()
  private readonly moteur: Moteur
  private readonly surCode: (code: string) => void
  private numero = 0
  private codeLance: string | null = null
  /** Commande essayée avant que la démo soit prête. */
  private enAttente: string | null = null

  constructor(code: string, creerMoteur: CreerMoteur, surCode: (code: string) => void) {
    this.etat = { code, marche: 'repos', ligne: null, erreur: null, scene: [], fenetres: [], dialogue: null, clavier: false, dit: null }
    this.surCode = surCode
    this.moteur = creerMoteur((annonce) => this.recevoir(annonce), (seul) => this.oublier(seul))
  }

  abonner = (suite: () => void) => {
    this.abonnes.add(suite)
    return () => void this.abonnes.delete(suite)
  }

  private changer(changement: Partial<EtatDemo>) {
    this.etat = { ...this.etat, ...changement }
    for (const suite of this.abonnes) suite()
  }

  ecrire(code: string) {
    if (this.etat.marche !== 'repos') this.arreter()
    this.changer({ code, erreur: null, dit: null })
    this.surCode(code)
  }

  lancer() {
    this.enAttente = null
    this.codeLance = this.etat.code
    this.changer({ marche: 'encours', ligne: null, erreur: null, dit: null })
    this.moteur.demander({ genre: 'executer', source: this.etat.code, numero: ++this.numero })
  }

  arreter() {
    this.enAttente = null
    this.moteur.arreter()
    this.changer({ marche: 'repos', ligne: null })
  }

  /** Une commande a besoin des objets de la démo : on la lance d'abord si besoin. */
  essayer(commande: string) {
    if (this.codeLance !== this.etat.code || this.etat.erreur) this.lancer()
    if (this.etat.marche !== 'repos') this.enAttente = commande
    else this.commander(commande)
  }

  private commander(source: string) {
    this.enAttente = null
    this.changer({ dit: null })
    this.moteur.demander({ genre: 'commande', source, numero: 0 })
  }

  agir = (geste: Geste) => this.moteur.demander(geste)

  fermer() {
    this.abonnes.clear()
    this.moteur.fermer()
  }

  private recevoir(annonce: Annonce) {
    if (annonce.genre === 'image') {
      if (annonce.programme !== this.numero) return
      const message = annonce.messages.findLast((m) => m.genre === 'message' || (m.genre === 'erreur' && !this.etat.erreur))
      this.changer({ marche: annonce.etat, ligne: annonce.ligne, dialogue: annonce.dialogue, clavier: annonce.clavier, ...(annonce.scene ? { scene: annonce.scene, fenetres: annonce.fenetres ?? [] } : {}), ...(message ? { dit: { texte: message.texte, erreur: message.genre === 'erreur' } } : {}) })
    } else if (annonce.genre === 'finProgramme' && annonce.numero === this.numero) {
      const { enAttente } = this
      this.changer({ marche: 'repos', ligne: null, erreur: annonce.erreur })
      if (enAttente && !annonce.erreur) this.commander(enAttente)
      this.enAttente = null
    } else if (annonce.genre === 'finCommande' && annonce.erreur) {
      this.changer({ dit: { texte: `${annonce.erreur.titre}. ${annonce.erreur.aide}`, erreur: true } })
    }
  }

  /** Le moteur a été remplacé : ses objets n'existent plus. */
  private oublier(seul: boolean) {
    this.codeLance = null
    this.enAttente = null
    this.changer({ marche: 'repos', ligne: null, scene: [], fenetres: [], dialogue: null, clavier: false, ...(seul ? { dit: { texte: 'Ce programme a demandé trop de mémoire. Vérifie que tes boucles s\'arrêtent bien.', erreur: true } } : {}) })
  }
}
