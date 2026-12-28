import { analyser, ErreurTangara, Interprete, positionVersLigne, sansAccents, type Execution } from '../langage'
import { FOURNIS, OBJETS } from '../objets'
import type { ObjetPlace } from '../objets/commun'
import { Monde } from '../objets/monde'
import type { Annonce, Demande, ErreurAffichee, EtatMoteur, MessageConsole } from './protocole'

interface Tache {
  genre: 'programme' | 'commande' | 'evenement'
  numero: number
  source: string
  execution: Execution
  /** Moment où la tâche peut continuer, dans le temps du programme. */
  reveil: number
  /** Condition qui remplace `reveil`, par exemple une réponse de l'élève. */
  finie: (() => boolean) | null
  debut: number
  /** Ligne où la tâche attend, si l'attente est assez longue pour être vue. */
  ligne: number | null
}

const TRANCHE_MS = 8
const PAS_ANIMATION_MS = 100
const RATTRAPAGE_MAX = 5
const MESSAGES_PAR_IMAGE = 200
/** Afficher des textes immenses fige l'interface, même s'ils sont peu nombreux. */
const LETTRES_PAR_MESSAGE = 5000
const LETTRES_PAR_IMAGE = 50_000
const TACHES_MAX = 100
/** Une commande plus courte que ce délai n'affiche pas « en cours », pour éviter de clignoter. */
const DELAI_EN_COURS_MS = 150

/**
 * Fait vivre le programme de l'élève : exécution par tranches de 8 ms, attentes, clics, animations.
 * Il ne connaît ni l'écran ni les Workers, ce qui permet de le tester sans interface.
 */
export class Moteur {
  private taches: Tache[] = []
  private enPause = false
  private construction = false
  private placement = 0
  private tempsProgramme = 0
  private derniereMesure: number
  private prochaineAnimation = PAS_ANIMATION_MS
  private echeance = 0
  private messages: MessageConsole[] = []
  private messagesIgnores = 0
  private lettres = 0
  private imageEnAttente = false
  private dernierEtat: EtatMoteur = 'repos'
  private programme = 0
  private derniereLigne: number | null = null
  private reinitialisationDemandee = false
  private derniereErreur = ''
  private imagesRecues = 0
  private enregistrements = 0
  private readonly suites = new Map<number, () => void>()
  private readonly monde: Monde
  private readonly interprete: Interprete
  private readonly horloge: () => number
  private readonly annoncer: (annonce: Annonce) => void

  constructor(horloge: () => number, annoncer: (annonce: Annonce) => void) {
    this.horloge = horloge
    this.annoncer = annoncer
    this.derniereMesure = horloge()
    const ecrire = (texte: string) => this.ajouterMessage({ genre: 'message', texte })
    this.monde = new Monde(ecrire, () => (this.reinitialisationDemandee = true), (commandes, afficher) => {
      for (const commande of commandes) {
        if (afficher) this.ajouterMessage({ genre: 'info', texte: commande })
        this.lancer('evenement', commande, 0)
      }
    }, (dessin, suite) => {
      this.suites.set(++this.enregistrements, suite)
      this.annoncer({ genre: 'enregistrerImage', numero: this.enregistrements, dessin })
    })
    this.interprete = new Interprete({
      classes: new Map(OBJETS.map((o) => [sansAccents(o.classe.nom), { classe: o.classe, creer: (valeurs) => o.creer(this.monde, valeurs) }])),
      objets: Object.fromEntries(FOURNIS.map((f) => [sansAccents(f.nom), { classe: f.classe, monde: this.monde, interprete: () => this.interprete }])),
      ecrire,
      doitCeder: () => this.horloge() >= this.echeance,
    })
  }

  recevoir(demande: Demande) {
    // Le moteur a pu dormir longtemps : un minuteur lancé par ce clic doit partir de maintenant.
    this.mesurerTemps()
    switch (demande.genre) {
      case 'executer':
        this.toutEffacer()
        this.programme = demande.numero
        this.lancer('programme', demande.source, demande.numero, demande.images)
        return
      case 'commande':
        this.enPause = false
        this.lancer('commande', demande.source, demande.numero, demande.images)
        return
      case 'images':
        if (demande.numero < this.imagesRecues) return
        this.imagesRecues = demande.numero
        this.monde.images = demande.images
        return
      case 'imageEnregistree': {
        const { image, probleme } = demande
        const suite = this.suites.get(demande.numero)
        if (!suite) return
        this.suites.delete(demande.numero)
        if (image) this.monde.images = [...this.monde.images.filter((i) => i.nom !== image.nom), image]
        if (probleme) this.ajouterMessage({ genre: 'message', texte: probleme })
        suite()
        return
      }
      case 'tracer':
        if (!this.construction) this.monde.chercher(demande.objet)?.tracer?.(demande.points)
        return
      case 'arreter':
        if (this.taches.some((t) => t.genre === 'programme')) this.ajouterMessage({ genre: 'info', texte: 'Programme arrêté.' })
        this.abandonnerTaches()
        this.monde.arreter()
        this.enPause = this.construction = false
        this.annoncer({ genre: 'arrete' })
        return
      case 'pause':
        this.enPause = this.taches.length > 0
        return
      case 'reprendre':
        this.enPause = false
        return
      case 'construire':
        // En sortant, le programme repart, même si l'élève l'avait mis en pause avant.
        this.construction = demande.actif
        this.enPause = false
        return
      case 'placer': {
        this.placement = demande.numero
        const objet = this.monde.chercher(demande.objet) as (ObjetPlace & { dimensionner?(largeur: number | null, hauteur: number | null): void }) | undefined
        objet?.placer(demande.x, demande.y)
        if (demande.largeur !== null || demande.hauteur !== null) objet?.dimensionner?.(demande.largeur, demande.hauteur)
        return
      }
      case 'effacerEcran':
        this.toutEffacer()
        return
      case 'clic': {
        if (this.enPause || this.construction) return
        this.monde.lancer(this.monde.chercher(demande.objet)?.clic?.() ?? [], false)
        return
      }
      case 'touche':
        // Une touche relâchée pendant une pause est quand même relâchée.
        if (demande.appuyee && (this.enPause || this.construction)) return
        for (const clavier of this.monde.claviers) demande.appuyee ? clavier.appuyer(demande.touche) : clavier.relacher(demande.touche)
        return
      case 'saisie':
        this.monde.chercher(demande.objet)?.saisir?.(demande.texte, demande.valide && !this.enPause && !this.construction)
        return
      case 'repondre':
        this.monde.repondre(demande.dialogue, demande.choix)
        return
      case 'imageAffichee':
        this.imageEnAttente = false
        return
    }
  }

  /** Fait avancer le programme. Renvoie le délai avant le prochain appel utile, ou null s'il n'y a rien à faire. */
  avancer(): number | null {
    this.mesurerTemps()
    if (!this.enPause) {
      if (!this.construction) {
        this.animer()
        this.monde.sonner()
      }
      this.echeance = this.horloge() + TRANCHE_MS
      for (const tache of [...this.taches]) {
        if (this.reinitialisationDemandee) break
        if (this.construction && tache.genre !== 'commande') continue
        if ((tache.finie ? tache.finie() : tache.reveil <= this.tempsProgramme) && this.taches.includes(tache)) this.poursuivre(tache)
      }
      if (this.reinitialisationDemandee) this.reinitialiser()
    }
    this.envoyerImage()
    return this.prochainDelai()
  }

  private lancer(genre: Tache['genre'], source: string, numero: number, images = 0) {
    if (this.taches.length >= TACHES_MAX) return
    try {
      const programme = analyser(source, { pointVirguleFinalFacultatif: genre !== 'programme' })
      this.taches.push({ genre, source, numero, execution: this.interprete.executer(programme), reveil: this.tempsProgramme, finie: images > this.imagesRecues ? () => this.imagesRecues >= images : null, debut: this.tempsProgramme, ligne: null })
    } catch (erreur) {
      this.signaler(erreur, { genre, source, numero })
    }
  }

  private poursuivre(tache: Tache) {
    try {
      const pas = tache.execution.next()
      if (pas.done) {
        this.taches = this.taches.filter((t) => t !== tache)
        this.terminer(tache)
      } else if (pas.value) {
        tache.reveil = this.tempsProgramme + pas.value.ms
        tache.finie = pas.value.finie
        if (tache.genre === 'programme') tache.ligne = pas.value.ms >= DELAI_EN_COURS_MS ? positionVersLigne(tache.source, this.interprete.positionCourante).ligne : null
      }
    } catch (erreur) {
      this.taches = this.taches.filter((t) => t !== tache)
      this.signaler(erreur, tache, this.interprete.positionCourante)
    }
  }

  private terminer(tache: Tache) {
    if (tache.genre === 'commande') this.annoncer({ genre: 'finCommande', numero: tache.numero, erreur: null })
    if (tache.genre !== 'programme') return
    this.ajouterMessage({ genre: 'info', texte: 'Programme terminé.' })
    this.annoncer({ genre: 'finProgramme', numero: tache.numero, erreur: null })
  }

  /** `position` : endroit du programme à montrer si l'erreur n'en indique pas. */
  private signaler(erreur: unknown, tache: Pick<Tache, 'genre' | 'source' | 'numero'>, position = 0) {
    const affichee = versErreurAffichee(erreur, tache.source, position)
    if (tache.genre === 'programme') {
      this.annoncer({ genre: 'finProgramme', numero: tache.numero, erreur: affichee })
      this.ajouterMessage({ genre: 'erreur', texte: `Ligne ${affichee.ligne} : ${affichee.titre}. ${affichee.aide}` })
    } else if (tache.genre === 'commande') {
      this.annoncer({ genre: 'finCommande', numero: tache.numero, erreur: affichee })
    } else {
      // Un minuteur répète la même erreur sans fin : une fois suffit.
      const texte = `Dans la commande ${tache.source} : ${affichee.titre}. ${affichee.aide}`
      if (texte !== this.derniereErreur) this.ajouterMessage({ genre: 'erreur', texte })
      this.derniereErreur = texte
    }
  }

  private abandonnerTaches() {
    this.suites.clear()
    const abandonnees = this.taches
    this.taches = []
    for (const tache of abandonnees) {
      tache.execution.return()
      if (tache.genre === 'commande') this.annoncer({ genre: 'finCommande', numero: tache.numero, erreur: null })
    }
  }

  private toutEffacer() {
    this.abandonnerTaches()
    this.enPause = this.construction = false
    this.reinitialiser()
    this.monde.titre = null
    this.messages = []
    this.messagesIgnores = this.lettres = 0
    this.derniereErreur = ''
  }

  private reinitialiser() {
    this.reinitialisationDemandee = false
    this.monde.vider()
    this.interprete.vider()
  }

  private animer() {
    let pas = 0
    while (this.prochaineAnimation <= this.tempsProgramme) {
      if (pas++ < RATTRAPAGE_MAX) this.monde.animer()
      this.prochaineAnimation += PAS_ANIMATION_MS
      if (pas > RATTRAPAGE_MAX) this.prochaineAnimation = this.tempsProgramme + PAS_ANIMATION_MS
    }
  }

  /** Le temps du programme s'arrête pendant une pause. */
  private mesurerTemps() {
    const maintenant = this.horloge()
    if (!this.enPause && !this.construction) {
      this.tempsProgramme += maintenant - this.derniereMesure
      this.monde.passer(maintenant - this.derniereMesure)
    }
    this.derniereMesure = maintenant
  }

  private ajouterMessage(message: MessageConsole) {
    const { length } = message.texte
    const texte = length > LETTRES_PAR_MESSAGE ? `${message.texte.slice(0, LETTRES_PAR_MESSAGE)}… (texte coupé : il a ${length} caractères)` : message.texte
    this.messages.push({ genre: message.genre, texte })
    this.lettres += texte.length
    while (this.messages.length > MESSAGES_PAR_IMAGE || this.lettres > LETTRES_PAR_IMAGE) {
      this.lettres -= this.messages.shift()!.texte.length
      this.messagesIgnores++
    }
  }

  private etat(): EtatMoteur {
    if (this.enPause || (this.construction && this.taches.some((t) => t.genre === 'programme'))) return 'pause'
    return this.taches.some((t) => this.visible(t)) ? 'encours' : 'repos'
  }

  private visible(tache: Tache): boolean {
    return tache.genre === 'programme' || this.tempsProgramme - tache.debut >= DELAI_EN_COURS_MS
  }

  private envoyerImage() {
    const etat = this.etat()
    const ligne = this.taches.find((t) => t.genre === 'programme')?.ligne ?? null
    if (this.imageEnAttente || (etat === this.dernierEtat && ligne === this.derniereLigne && this.messages.length === 0 && !this.monde.change)) return
    const messages = this.messages
    if (this.messagesIgnores > 0) messages.unshift({ genre: 'info', texte: `(${this.messagesIgnores} messages plus anciens ne sont pas affichés)` })
    let scene = null
    if (this.monde.change) {
      scene = this.monde.dessiner().map((d) => ({ ...d, nom: this.interprete.nomDe(this.monde.chercher(d.id)!) }))
    }
    this.annoncer({ genre: 'image', programme: this.programme, placement: this.placement, etat, messages, scene, ligne, titre: this.monde.titre, dialogue: this.monde.dialogue(), clavier: this.monde.claviers.size > 0 })
    this.messages = []
    this.messagesIgnores = this.lettres = 0
    this.monde.change = false
    this.dernierEtat = etat
    this.derniereLigne = ligne
    this.imageEnAttente = true
  }

  private prochainDelai(): number | null {
    if (this.enPause) return null
    if (this.construction) return this.taches.some((t) => t.genre === 'commande' && t.reveil <= this.tempsProgramme) ? 0 : null
    const moments = this.taches.filter((t) => !t.finie || t.finie()).map((t) => t.reveil)
    const sonnerie = this.monde.prochainReveil()
    if (sonnerie !== null) moments.push(this.tempsProgramme + sonnerie)
    for (const t of this.taches) if (!this.visible(t)) moments.push(t.debut + DELAI_EN_COURS_MS)
    if (this.monde.aDesAnimations()) moments.push(this.prochaineAnimation)
    if (moments.length === 0) return null
    return Math.max(0, Math.min(...moments) - this.tempsProgramme)
  }
}

export function versErreurAffichee(erreur: unknown, source: string, position = 0): ErreurAffichee {
  let connue: ErreurTangara
  if (erreur instanceof ErreurTangara) connue = erreur
  else if (erreur instanceof RangeError) connue = new ErreurTangara('ce programme demande trop de mémoire', 'Vérifie que tes boucles et tes fonctions s\'arrêtent bien.')
  else {
    console.error(erreur)
    connue = new ErreurTangara('Tangara n\'a pas su exécuter cette commande', 'Ce n\'est pas ta faute : essaie de l\'écrire autrement.')
  }
  const zone = connue.zone ?? { debut: position, fin: position }
  return { titre: connue.titre, aide: connue.aide, ligne: positionVersLigne(source, zone.debut).ligne, debut: zone.debut, fin: zone.fin, correctif: connue.correctif, objet: connue.objet }
}
