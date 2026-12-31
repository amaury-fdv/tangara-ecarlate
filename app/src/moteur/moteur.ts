import { analyser, enTexte, ErreurTangara, Interprete, Lancement, positionVersLigne, sansAccents, type Execution } from '../langage'
import { FOURNIS, OBJETS } from '../objets'
import type { ObjetPlace } from '../objets/commun'
import { Monde } from '../objets/monde'
import type { Annonce, Demande, ErreurAffichee, EtatMoteur, MessageConsole } from './protocole'

/** Un endroit d'un texte de l'élève. */
interface Lieu {
  source: string
  position: number
}

interface Tache {
  genre: 'programme' | 'commande' | 'evenement'
  /** L'écran où apparaissent les objets qu'elle crée. */
  monde: Monde
  numero: number
  source: string
  execution: Execution
  /** Moment où la tâche peut continuer, dans le temps du programme. */
  reveil: number
  /** Condition qui remplace `reveil`, par exemple une réponse de l'élève. */
  finie: (() => boolean) | null
  debut: number
  /** Vrai si sa dernière instruction peut donner une valeur à montrer. */
  donneValeur: boolean
  /** Où elle en est. */
  lieu: Lieu
  /** À appeler juste avant la première instruction. */
  avant: (() => void) | null
  /** Ligne où la tâche attend, si l'attente est assez longue pour être vue. */
  ligne: number | null
}

const TRANCHE_MS = 8
const PAS_ANIMATION_MS = 50
const RATTRAPAGE_MAX = 10
const MESSAGES_PAR_IMAGE = 200
/** Afficher des textes immenses fige l'interface, même s'ils sont peu nombreux. */
const LETTRES_PAR_MESSAGE = 5000
const LETTRES_PAR_IMAGE = 50_000
const TACHES_MAX = 100
/** Une réponse peut poser une autre question, et ainsi de suite : chacune attend la suivante. */
const ENCHAINEES_MAX = 1000
/** Une commande plus courte que ce délai n'affiche pas « en cours », pour éviter de clignoter. */
const DELAI_EN_COURS_MS = 150

/**
 * Fait vivre le programme de l'élève : exécution par tranches de 8 ms, attentes, clics, animations.
 * Il ne connaît ni l'écran ni les Workers, ce qui permet de le tester sans interface.
 */
export class Moteur {
  private taches: Tache[] = []
  private enPause = false
  /** Vrai après tangara.quitter() : le moteur s'arrête à la fin de ce pas. */
  private fini = false
  private construction = false
  private placement = 0
  private tempsProgramme = 0
  private derniereMesure: number
  private prochaineAnimation = PAS_ANIMATION_MS
  private echeance = 0
  private messages: (MessageConsole & { lieu?: Lieu })[] = []
  private courante: Tache | null = null
  private sourceProgramme = ''
  /** Avertissements déjà donnés : une fois suffit. */
  private readonly avertis = new Set<string>()
  private messagesIgnores = 0
  private lettres = 0
  private imageEnAttente = false
  private dernierEtat: EtatMoteur = 'repos'
  private programme = 0
  private derniereLigne: number | null = null
  private dernierSilence = false
  private derniereErreur = ''
  private imagesRecues = 0
  private questions = 0
  /** Ce qu'il faut faire quand l'interface répondra. */
  private readonly suites = new Map<number, (reponse: any) => void>()
  private readonly monde: Monde
  /** L'écran de la tâche qui s'exécute. */
  private mondeCourant: Monde
  /** Le nom de chaque programme lancé dans une fenêtre, avec son texte pour clé. */
  private readonly charges = new Map<string, string>()
  private readonly interprete: Interprete
  private readonly horloge: () => number
  private readonly annoncer: (annonce: Annonce) => void

  constructor(horloge: () => number, annoncer: (annonce: Annonce) => void) {
    this.horloge = horloge
    this.annoncer = annoncer
    this.derniereMesure = horloge()
    const ecrire = (texte: string) => this.ajouterMessage({ genre: 'message', texte })
    this.monde = new Monde({
      ecrire,
      avertir: this.avertir,
      reinitialiser: () => {
        // Tout de suite : la suite du même programme crée déjà ses nouveaux objets. Les commandes en attente parlaient des anciens.
        this.taches = this.taches.filter((t) => t === this.courante || t.genre !== 'evenement' || t.finie !== null)
        this.monde.vider()
        this.interprete.oublier(this.interprete.sourceCourante)
      },
      lancer: (monde, commandes, afficher, avant) => {
        for (const commande of commandes) {
          if (afficher) this.ajouterMessage({ genre: 'commande', texte: commande, ligne: this.ligneDeCommande(commande) })
          this.lancer('evenement', commande, { monde, avant })
        }
      },
      enchainer: (monde, commandes) => {
        const lancees: Tache[] = []
        for (const commande of commandes) {
          const precedente = lancees.at(-1)
          const tache = this.lancer('evenement', commande, { monde, max: ENCHAINEES_MAX })
          if (!tache) continue
          if (precedente) tache.finie = () => !this.taches.includes(precedente)
          lancees.push(tache)
        }
        return () => !lancees.some((t) => this.taches.includes(t))
      },
      enregistrer: (dessin, suite) => this.annoncer({ genre: 'enregistrerImage', numero: this.attendre(suite), dessin }),
      nomDe: (objet) => this.interprete.nomDe(objet),
      lireMasque: (image, couleur, suite) => this.annoncer({ genre: 'masque', numero: this.attendre(suite), image, couleur }),
      enregistrerSon: (son, suite) => this.annoncer({ genre: 'enregistrerSon', numero: this.attendre(suite), son }),
      photographier: (monde, zone, suite) => this.annoncer({ genre: 'photo', numero: this.attendre(suite), zone, scene: this.scene(monde) }),
      garderPhoto: (nom, largeur, hauteur, pixels) => {
        // La démo d'une fiche et le programme ont chacun leur moteur : l'heure évite de donner deux fois la même source.
        const source = `${nom}-${Math.round(this.horloge() * 1000)}`
        this.annoncer({ genre: 'garderPhoto', source, largeur, hauteur, pixels })
        return { nom, source, largeur, hauteur }
      },
      choisirFichier: (enregistrer, suite) => this.annoncer({ genre: 'choisirFichier', numero: this.attendre(suite), enregistrer }),
      fichierArbre: (demande, suite) => this.annoncer({ genre: 'arbre', numero: this.attendre(suite), demande }),
      lireProgramme: (nom, suite) => this.annoncer({ genre: 'lireProgramme', numero: this.attendre(suite), nom }),
      lireVideo: (nom, suite) => this.annoncer({ genre: 'lireVideo', numero: this.attendre(suite), nom }),
      charger: (monde, nom, source) => {
        this.charges.set(source, nom)
        const tache = this.lancer('evenement', source, { monde, max: ENCHAINEES_MAX })
        return () => !tache || !this.taches.includes(tache)
      },
      quitter: () => (this.fini = true),
      inclure: (nom, source) => {
        this.charges.set(source, nom)
        return new Lancement(source, (erreur, position) => this.signaler(erreur, { genre: 'evenement', source, numero: 0 }, position))
      },
      abandonner: (monde) => {
        const abandonnees = this.taches.filter((t) => t.monde === monde)
        this.taches = this.taches.filter((t) => t.monde !== monde)
        // Celle qui ferme sa propre fenêtre s'arrête à la fin de son pas.
        for (const t of abandonnees) if (t !== this.courante) t.execution.return()
      },
      ouvrirMicro: (suite) => this.annoncer({ genre: 'micro', numero: this.attendre(suite), etape: 'commencer' }),
      fermerMicro: (suite) => this.annoncer(suite ? { genre: 'micro', numero: this.attendre(suite), etape: 'finir' } : { genre: 'micro', numero: 0, etape: 'abandonner' }),
    })
    this.mondeCourant = this.monde
    const moteur = this
    this.interprete = new Interprete({
      classes: new Map(OBJETS.map((o) => [sansAccents(o.classe.nom), { classe: o.classe, creer: (valeurs, _, ancien) => o.creer(this.mondeCourant, valeurs, ancien) }])),
      objets: Object.fromEntries(FOURNIS.map((f) => [sansAccents(f.nom), { classe: f.classe, get monde() { return moteur.mondeCourant }, interprete: () => this.interprete }])),
      ecrire,
      remplacer: (nom, ancien) => {
        // Un objet que l'élève n'a jamais vu, comme Minuteur, ne manque à personne.
        if (this.monde.tous().some((o) => o === ancien && o.visible)) this.avertir(`${nom} existait déjà : ce nom désigne maintenant le nouvel objet.`, 'L\'ancien reste à l\'écran, mais tu ne peux plus lui donner de commandes. Pour garder les deux, donne-leur des noms différents.')
      },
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
        this.sourceProgramme = demande.source
        this.lancer('programme', demande.source, demande)
        return
      case 'commande':
        this.enPause = false
        this.lancer('commande', demande.source, demande)
        return
      case 'images':
        if (demande.numero < this.imagesRecues) return
        this.imagesRecues = demande.numero
        this.monde.images = demande.images
        this.monde.sons = demande.sons ?? []
        return
      case 'imageEnregistree': {
        const { image, probleme } = demande
        if (!this.suites.has(demande.numero)) return
        if (image) this.monde.oublierMasques(image.source)
        if (image && this.monde.imagesEnPlus.has(image.nom)) this.monde.imagesEnPlus.set(image.nom, image)
        if (image) this.monde.images = [...this.monde.images.filter((i) => i.nom !== image.nom), image]
        if (probleme) this.ajouterMessage({ genre: 'erreur', texte: probleme })
        this.repondre(demande.numero, null)
        return
      }
      case 'microOuvert':
      case 'sonPret': {
        if (!this.suites.has(demande.numero)) return
        if (demande.probleme) this.ajouterMessage({ genre: 'erreur', texte: demande.probleme })
        if (demande.genre === 'microOuvert') return this.repondre(demande.numero, demande.probleme === null)
        const { son } = demande
        // Un son qui vient du micro n'est pas dans le dossier.
        if (son?.nom && this.monde.sonsEnPlus.has(son.nom)) this.monde.sonsEnPlus.set(son.nom, son)
        if (son?.nom) this.monde.sons = [...this.monde.sons.filter((s) => s.nom !== son.nom), son]
        this.repondre(demande.numero, son)
        return
      }
      case 'fermerMicro':
        if (this.monde.micro && demande.probleme) this.ajouterMessage({ genre: 'erreur', texte: demande.probleme })
        this.monde.micro?.finir()
        return
      case 'couperSons':
        this.monde.couperSons()
        return
      case 'photoPrise':
        this.repondre(demande.numero, demande.pixels)
        return
      case 'fichierChoisi':
        this.repondre(demande.numero, demande.choix)
        return
      case 'programmeLu':
      case 'videoLue':
        this.repondre(demande.numero, demande.reponse)
        return
      case 'fermerFenetre':
        this.monde.fenetre(demande.fenetre)?.fermer()
        return
      case 'fenetreDevant':
        this.monde.fenetre(demande.fenetre)?.montrer()
        return
      case 'arbreFini':
        if (this.suites.has(demande.numero) && demande.reponse.probleme) this.ajouterMessage({ genre: 'erreur', texte: demande.reponse.probleme })
        this.repondre(demande.numero, demande.reponse)
        return
      case 'masqueLu':
        this.repondre(demande.numero, demande.resume)
        return
      case 'tracer':
        if (!this.construction) this.monde.chercher(demande.objet)?.tracer?.(demande.points)
        return
      case 'arreter':
        if (this.taches.some((t) => t.genre === 'programme')) this.ajouterMessage({ genre: 'info', texte: 'Programme arrêté.' })
        this.abandonnerTaches()
        this.monde.arreter()
        this.enPause = this.construction = this.fini = false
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
      case 'vue':
        this.monde.vue = { largeur: demande.largeur, hauteur: demande.hauteur }
        return
      case 'effacerEcran':
        this.toutEffacer()
        return
      case 'clic': {
        if (this.enPause || this.construction) return
        const objet = this.monde.chercher(demande.objet) as ObjetPlace | undefined
        objet?.monde.lancer(objet.clic?.() ?? [], false)
        return
      }
      case 'souris':
        // Le bouton relâché pendant une pause est quand même relâché.
        if (demande.etape !== 'fin' && (this.enPause || this.construction)) return
        this.monde.chercher(demande.objet)?.souris?.(demande.etape, demande.x, demande.y)
        return
      case 'touche':
        // Une touche relâchée pendant une pause est quand même relâchée.
        if (demande.appuyee && (this.enPause || this.construction)) return
        for (const clavier of (demande.fenetre ? this.monde.fenetre(demande.fenetre) : this.monde)?.claviers ?? []) demande.appuyee ? clavier.appuyer(demande.touche) : clavier.relacher(demande.touche)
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
        if (this.construction && tache.genre !== 'commande') continue
        if ((tache.finie ? tache.finie() : tache.reveil <= this.tempsProgramme) && this.taches.includes(tache)) this.poursuivre(tache)
        if (this.fini) break
      }
    }
    const { fini } = this
    if (fini) this.recevoir({ genre: 'arreter' })
    this.envoyerImage()
    if (fini) this.annoncer({ genre: 'quitter' })
    return this.prochainDelai()
  }

  private scene = (monde: Monde) => {
    return monde.dessiner().map((d) => ({ ...d, nom: this.interprete.nomDe(monde.chercher(d.id)!) }))
  }

  /** Garde ce qu'il faudra faire, et renvoie le numéro de la question à poser à l'interface. */
  private attendre(suite: (reponse: any) => void): number {
    this.suites.set(++this.questions, suite)
    return this.questions
  }

  private repondre(numero: number, reponse: unknown) {
    const suite = this.suites.get(numero)
    this.suites.delete(numero)
    suite?.(reponse)
  }

  private lancer(genre: Tache['genre'], source: string, { numero = 0, images = 0, avant = null, max = TACHES_MAX, monde = this.monde }: { numero?: number; images?: number; avant?: (() => void) | null; max?: number; monde?: Monde }): Tache | null {
    if (this.taches.length >= max) return null
    try {
      const programme = analyser(source, { pointVirguleFinalFacultatif: genre !== 'programme' && !this.charges.has(source), valeursPermises: genre === 'commande' })
      const derniere = programme.instructions.at(-1)
      const donneValeur = derniere?.genre === 'expression' && !['affectation', 'increment', 'nouveau'].includes(derniere.expression.genre)
      const tache: Tache = { genre, monde, donneValeur, source, numero, execution: this.interprete.executer(programme), reveil: this.tempsProgramme, finie: images > this.imagesRecues ? () => this.imagesRecues >= images : null, debut: this.tempsProgramme, lieu: { source, position: 0 }, avant, ligne: null }
      this.taches.push(tache)
      return tache
    } catch (erreur) {
      this.signaler(erreur, { genre, source, numero })
      return null
    }
  }

  private poursuivre(tache: Tache) {
    this.courante = tache
    this.mondeCourant = tache.monde
    this.interprete.sourceCourante = tache.lieu.source
    this.interprete.positionCourante = tache.lieu.position
    this.continuer(tache)
    tache.lieu = this.lieu()
    this.courante = null
    // Finie, ou sa fenêtre vient de se fermer.
    if (!this.taches.includes(tache)) tache.execution.return()
  }

  private lieu = (): Lieu => ({ source: this.interprete.sourceCourante, position: this.interprete.positionCourante })

  private continuer(tache: Tache) {
    tache.avant?.()
    tache.avant = null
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
    if (tache.genre === 'commande') {
      const valeur = tache.donneValeur ? this.interprete.derniereValeur : undefined
      if (valeur !== undefined) this.ajouterMessage({ genre: 'reponse', texte: enTexte(valeur) })
      this.annoncer({ genre: 'finCommande', numero: tache.numero, erreur: null })
    }
    if (tache.genre !== 'programme') return
    const secondes = (this.tempsProgramme - tache.debut) / 1000
    this.ajouterMessage({ genre: 'info', texte: secondes < 0.1 ? 'Programme terminé.' : `Programme terminé en ${secondes.toFixed(1).replace('.', ',')} s.` })
    this.annoncer({ genre: 'finProgramme', numero: tache.numero, erreur: null })
  }

  /** `position` : endroit du programme à montrer si l'erreur n'en indique pas. */
  private signaler(erreur: unknown, tache: Pick<Tache, 'genre' | 'source' | 'numero'>, position = 0) {
    const affichee = versErreurAffichee(erreur, tache.source, position)
    const source = (erreur instanceof ErreurTangara && erreur.source) || tache.source
    const fichier = this.charges.get(source)
    const ici = fichier ? `Dans ${fichier}, ligne` : 'Ligne'
    const dans = source === this.sourceProgramme ? 'programme' : tache.genre === 'commande' ? 'commande' : null
    const ligne = dans === 'programme' ? affichee.ligne : tache.genre === 'evenement' && !fichier ? this.ligneDeCommande(tache.source) : null
    const details = { aide: affichee.aide, erreur: affichee, ligne, dans, ...(tache.genre === 'commande' ? { essai: tache.numero } : {}) } as const
    if (tache.genre === 'programme') {
      this.annoncer({ genre: 'finProgramme', numero: tache.numero, erreur: affichee })
      this.ajouterMessage({ genre: 'erreur', texte: `${ici} ${affichee.ligne} : ${affichee.titre}. ${affichee.aide}`, ...details })
    } else if (tache.genre === 'commande') {
      this.annoncer({ genre: 'finCommande', numero: tache.numero, erreur: affichee })
      this.ajouterMessage({ genre: 'erreur', texte: `${affichee.titre}. ${affichee.aide}`, ...details })
    } else {
      // Un minuteur répète la même erreur sans fin : une fois suffit.
      const texte = `${fichier ? `${ici} ${affichee.ligne}` : `Dans la commande ${tache.source}`} : ${affichee.titre}. ${affichee.aide}`
      if (texte !== this.derniereErreur) this.ajouterMessage({ genre: 'erreur', texte, ...details })
      this.derniereErreur = texte
    }
  }

  private abandonnerTaches() {
    const abandonnees = this.taches
    this.taches = []
    for (const tache of abandonnees) {
      tache.execution.return()
      if (tache.genre === 'commande') this.annoncer({ genre: 'finCommande', numero: tache.numero, erreur: null })
    }
  }

  private toutEffacer() {
    this.abandonnerTaches()
    this.suites.clear()
    this.enPause = this.construction = false
    this.monde.vider()
    this.interprete.vider()
    this.monde.titre = null
    this.monde.lieu = ''
    this.messages = []
    this.messagesIgnores = this.lettres = 0
    this.derniereErreur = ''
    this.sourceProgramme = ''
    this.avertis.clear()
    this.charges.clear()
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

  private readonly avertir = (texte: string, aide: string) => {
    // Un minuteur recommence la même chose sans fin. Une commande essayée mérite toujours sa réponse.
    if (this.courante?.genre !== 'commande' && this.avertis.has(texte)) return
    this.avertis.add(texte)
    this.ajouterMessage({ genre: 'avertissement', texte, aide })
  }

  /** La ligne du programme où l'élève a écrit cette commande entre guillemets, si on la retrouve. */
  private ligneDeCommande(commande: string): number | null {
    for (const ecrite of [`"${commande}"`, JSON.stringify(commande)]) {
      const position = this.sourceProgramme.indexOf(ecrite)
      if (position >= 0) return positionVersLigne(this.sourceProgramme, position).ligne
    }
    return null
  }

  /** Cherchée seulement pour les messages gardés : un programme peut en écrire des milliers. */
  private preparer({ lieu, ...message }: MessageConsole & { lieu?: Lieu }): MessageConsole {
    if (!lieu || message.ligne !== undefined) return message
    return { ...message, ligne: lieu.source === this.sourceProgramme ? positionVersLigne(lieu.source, lieu.position).ligne : this.ligneDeCommande(lieu.source) }
  }

  private ajouterMessage(message: MessageConsole) {
    const { length } = message.texte
    const texte = length > LETTRES_PAR_MESSAGE ? `${message.texte.slice(0, LETTRES_PAR_MESSAGE)}… (texte coupé : il a ${length} caractères)` : message.texte
    this.messages.push({ ...message, texte, ...(this.courante?.genre === 'commande' ? { essai: this.courante.numero } : {}), ...(this.courante && message.genre !== 'info' && message.genre !== 'reponse' ? { lieu: this.lieu() } : {}) })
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
    const { ecoutes } = this.monde
    const silence = this.enPause || this.construction || this.monde.fige
    const sonsChangent = ecoutes.change || (silence !== this.dernierSilence && !ecoutes.vide)
    if (this.imageEnAttente || (etat === this.dernierEtat && ligne === this.derniereLigne && this.messages.length === 0 && !this.monde.change && !sonsChangent)) return
    const messages = this.messages.map((m) => this.preparer(m))
    if (this.messagesIgnores > 0) messages.unshift({ genre: 'info', texte: `(${this.messagesIgnores} messages plus anciens ne sont pas affichés)` })
    const scene = this.monde.change ? this.scene(this.monde) : null
    const fenetres = scene ? this.monde.fenetres(this.scene) : []
    this.annoncer({ genre: 'image', programme: this.programme, placement: this.placement, etat, messages, scene, ...(fenetres.length ? { fenetres } : {}), ligne, titre: this.monde.titre, dialogue: this.monde.dialogue(), clavier: this.monde.claviers.size > 0, sons: sonsChangent ? ecoutes.lectures(this.monde.temps, silence) : null })
    this.messages = []
    this.messagesIgnores = this.lettres = 0
    this.monde.change = false
    ecoutes.change = false
    this.dernierSilence = silence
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
  const texte = connue.source ?? source
  const zone = connue.zone ?? { debut: position, fin: position }
  return { titre: connue.titre, aide: connue.aide, ligne: positionVersLigne(texte, zone.debut).ligne, debut: zone.debut, fin: zone.fin, correctif: connue.correctif, objet: connue.objet, extrait: extraire(texte, zone) }
}

const EXTRAIT_MAX = 160

/** La ligne où se trouve la zone, sans les espaces du début. */
function extraire(source: string, zone: { debut: number; fin: number }): ErreurAffichee['extrait'] {
  const debutLigne = source.lastIndexOf('\n', zone.debut - 1) + 1
  const finLigne = source.indexOf('\n', zone.debut)
  const ligne = source.slice(debutLigne, finLigne < 0 ? undefined : finLigne)
  const retrait = ligne.length - ligne.trimStart().length
  // Une ligne immense : on montre la partie où se trouve la faute.
  const depart = zone.debut - debutLigne > EXTRAIT_MAX - 40 ? zone.debut - debutLigne - 40 : retrait
  const texte = ligne.slice(depart, depart + EXTRAIT_MAX).trimEnd()
  const dans = (position: number) => Math.max(0, Math.min(texte.length, position - debutLigne - depart))
  return { texte, debut: dans(zone.debut), fin: dans(zone.fin) }
}
