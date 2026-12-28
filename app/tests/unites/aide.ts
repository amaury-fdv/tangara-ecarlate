import { Moteur } from '../../src/moteur/moteur'
import { IMAGES_DEMO } from '../../src/aide/images'
import { SONS_DEMO } from '../../src/aide/sons'
import { resumer } from '../../src/objets/masque'
import type { Annonce, Demande, Dessin, DessinAEnregistrer, ErreurAffichee, EtatMoteur, FichierChoisi, LectureSon, MessageConsole, SonAEnregistrer, FenetreOuverte } from '../../src/moteur/protocole'

/** Moteur avec une horloge simulée : les attentes ne ralentissent pas les tests. */
export class Banc {
  temps = 0
  messages: string[] = []
  /** Les mêmes, avec les avertissements et tous les détails. */
  journal: MessageConsole[] = []
  erreurs: ErreurAffichee[] = []
  fins: { numero: number; erreur: ErreurAffichee | null }[] = []
  scene: Dessin[] = []
  etat: EtatMoteur = 'repos'
  images = 0
  ligne: number | null = null
  accuser = true
  dialogues: string[] = []
  /** Bouton choisi dans chaque petite fenêtre, ou null pour la laisser ouverte. */
  reponse: number | null = 0
  /** Ce que l'interface répond quand on lui demande où une image est transparente. */
  masque: string | null = null
  /** Pour certaines images : vrai aux endroits qui ne sont pas transparents. */
  formes: Record<string, (x: number, y: number) => boolean> = {}
  private dialogue: number | null = null
  /** Temps simulé qui passe à chaque lecture de l'horloge. */
  usure = 0
  private aAccuser = false
  readonly moteur = new Moteur(() => (this.temps += this.usure), (a) => this.recevoir(a))
  /** Dessins enregistrés par le programme. */
  ecrits: DessinAEnregistrer[] = []
  /** Ce que voit l'objet Photo en chaque point, ou null si la photo est ratée. */
  pellicule: ((x: number, y: number) => number) | null = () => 0xffffff
  /** Les fichiers .nod du dossier. */
  readonly arbres = new Map<string, string>()
  /** Les autres programmes du dossier. */
  readonly programmes = new Map([['deux-amis.tgr', 'milo = new Personnage("garçon"); tangara.attendre(600); milo.avancer(40);']])
  fenetres: FenetreOuverte[] = []
  photos: Extract<Annonce, { genre: 'photo' }>[] = []
  gardees: string[] = []
  /** Le fichier choisi avec un BoutonFichier, ou null si l'élève annule. Les choix demandés : vrai pour enregistrer. */
  fichier: FichierChoisi | null = null
  choix: boolean[] = []
  /** Ce qui s'entend. */
  sons: LectureSon[] = []
  sonsEcrits: SonAEnregistrer[] = []
  /** Ce qui est arrivé au micro, et ce qu'il répond. */
  micro: string[] = []
  problemeMicro: string | null = null
  dureeVoix = 3000

  constructor() {
    this.moteur.recevoir({ genre: 'images', numero: 0, images: IMAGES_DEMO, sons: SONS_DEMO })
  }

  private recevoir(a: Annonce) {
    if (a.genre === 'finProgramme') { if (a.erreur) this.erreurs.push(a.erreur) }
    else if (a.genre === 'finCommande') this.fins.push(a)
    else if (a.genre === 'enregistrerImage') {
      const { nom, largeur, hauteur } = a.dessin
      this.ecrits.push(a.dessin)
      this.moteur.recevoir({ genre: 'imageEnregistree', numero: a.numero, image: { nom, source: nom, largeur, hauteur }, probleme: null })
    }
    else if (a.genre === 'enregistrerSon') {
      const { nom, debut, fin } = a.son
      this.sonsEcrits.push(a.son)
      this.moteur.recevoir({ genre: 'sonPret', numero: a.numero, son: { nom, source: nom, duree: fin - debut }, probleme: null })
    }
    else if (a.genre === 'micro') {
      this.micro.push(a.etape)
      if (a.etape === 'commencer') this.moteur.recevoir({ genre: 'microOuvert', numero: a.numero, probleme: this.problemeMicro })
      if (a.etape === 'finir') this.moteur.recevoir({ genre: 'sonPret', numero: a.numero, son: { nom: '', source: 'micro:1', duree: this.dureeVoix }, probleme: null })
    }
    else if (a.genre === 'photo') {
      this.photos.push(a)
      const { largeur, hauteur } = a.zone
      this.moteur.recevoir({ genre: 'photoPrise', numero: a.numero, pixels: this.pellicule && Uint32Array.from({ length: largeur * hauteur }, (_, n) => this.pellicule!(n % largeur, Math.floor(n / largeur))) })
    }
    else if (a.genre === 'garderPhoto') this.gardees.push(a.source)
    else if (a.genre === 'choisirFichier') {
      this.choix.push(a.enregistrer)
      this.moteur.recevoir({ genre: 'fichierChoisi', numero: a.numero, choix: this.fichier })
    }
    else if (a.genre === 'lireProgramme') this.moteur.recevoir({ genre: 'programmeLu', numero: a.numero, reponse: { nom: a.nom, contenu: this.programmes.get(a.nom) ?? null, noms: [...this.programmes.keys()] } })
    else if (a.genre === 'lireVideo') this.moteur.recevoir({ genre: 'videoLue', numero: a.numero, reponse: { video: /^video(\.mov)?$/.test(a.nom) ? { nom: 'video.mov', source: 'v', largeur: 320, hauteur: 240, duree: 5000 } : null, noms: ['video.mov', 'abimee.mp4'] } })
    else if (a.genre === 'arbre') {
      const { nom, ecrire } = a.demande
      const existe = ecrire !== null && !ecrire.remplacer && this.arbres.has(nom)
      if (ecrire && !existe) this.arbres.set(nom, ecrire.contenu)
      this.moteur.recevoir({ genre: 'arbreFini', numero: a.numero, reponse: { contenu: ecrire ? null : this.arbres.get(nom) ?? null, existe, noms: [...this.arbres.keys()], probleme: null } })
    }
    else if (a.genre === 'masque') {
      const { nom, largeur, hauteur } = a.image
      const plein = this.formes[nom]
      this.moteur.recevoir({ genre: 'masqueLu', numero: a.numero, resume: plein ? resumer(largeur, hauteur, plein) : this.masque })
    }
    else if (a.genre === 'image') {
      this.images++
      this.ligne = a.ligne
      this.journal.push(...a.messages)
      this.messages.push(...a.messages.filter((m) => m.genre !== 'avertissement' && !m.texte.startsWith('Programme terminé')).map((m) => m.texte))
      if (a.scene) [this.scene, this.fenetres] = [a.scene, a.fenetres ?? []]
      if (a.sons) this.sons = a.sons
      if (a.dialogue && a.dialogue.id !== this.dialogue) this.dialogues.push(a.dialogue.texte)
      this.dialogue = a.dialogue?.id ?? null
      this.etat = a.etat
      this.aAccuser = true
    }
  }

  demander(d: Demande) {
    this.moteur.recevoir(d)
    return this
  }

  /** Laisse passer du temps simulé. */
  passer(ms: number) {
    const fin = this.temps + ms
    for (let tours = 0; tours < 200_000; tours++) {
      const delai = this.moteur.avancer()
      if (this.aAccuser && this.accuser) {
        this.aAccuser = false
        this.moteur.recevoir({ genre: 'imageAffichee' })
        if (this.dialogue !== null && this.reponse !== null) this.moteur.recevoir({ genre: 'repondre', dialogue: this.dialogue, choix: this.reponse })
        this.moteur.avancer()
        continue
      }
      if (delai === null || this.temps + delai > fin) break
      this.temps += delai
    }
    this.temps = Math.max(this.temps, fin)
    return this
  }

  lancer(source: string, ms = 50) {
    return this.demander({ genre: 'executer', source, numero: 1 }).passer(ms)
  }
}

export function ecrit(source: string): string[] {
  const b = new Banc().lancer(source, 1000)
  if (b.erreurs[0]) throw new Error(`ligne ${b.erreurs[0].ligne} : ${b.erreurs[0].titre} / ${b.erreurs[0].aide}`)
  return b.messages
}

export function erreur(source: string): ErreurAffichee {
  const b = new Banc().lancer(source, 1000)
  if (!b.erreurs[0]) throw new Error(`aucune erreur, messages : ${b.messages.join(' | ')}`)
  return b.erreurs[0]
}
