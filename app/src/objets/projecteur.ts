import { Attente, ErreurTangara, type Classe } from '../langage'
import type { Dessin, FichierVideo, ReponseVideo } from '../moteur/protocole'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { chercherFichier } from './fichiers'
import { situer } from './noms'
import type { Monde } from './monde'

const VIDEOS = {
  fins: ['mov', 'mp4', 'm4v', 'webm'],
  absent: (nom: string) => `il n'y a pas de vidéo "${nom}" dans ton dossier`,
  ranger: 'Range la vidéo dans le même dossier que ton programme.',
  trouves: 'Vidéos trouvées',
  abime: (nom: string): [string, string] => [`Tangara n'arrive pas à lire la vidéo "${nom}"`, 'Le fichier est abîmé, ou filmé dans un format que Tangara ne connaît pas. Transforme-le en .mp4 (H.264) avec un logiciel de vidéo.'],
  inconnu: (nom: string): [string, string] => [`Tangara ne sait pas lire "${nom}"`, 'Choisis une vidéo dont le nom finit par .mp4, .mov ou .webm.'],
}
/** Au-delà, l'ordinateur ne suit plus. */
const VITESSE_MAX = 16
/** L'interface suit la vidéo toute seule. On lui redit de temps en temps où elle en est, pour qu'elles restent ensemble. */
const RAPPEL_MS = 1000

/** Montre une vidéo. Le programme calcule où elle en est : l'interface ne fait que la suivre. */
export class Projecteur extends ObjetSimple {
  readonly classe = CLASSE_PROJECTEUR
  /** Le programme attend que la vidéo soit trouvée : sa durée est alors connue. */
  pret: Attente | null = null
  private video: FichierVideo | null = null
  private demarre = false
  private boucle = false
  private vitesse = 1
  /** Où en était la vidéo, en millisecondes, au moment `depuis` du monde. */
  private moment = 0
  private depuis = 0
  private rappel = 0

  constructor(monde: Monde, nom: string | null) {
    super(monde, 300, 200)
    if (nom === null) return
    this.visible = false
    this.pret = this.charger(nom)
  }

  charger(nom: string): Attente {
    let reponse: ReponseVideo | null = null
    this.monde.lireVideo(situer(this.monde.lieu, nom), (r) => (reponse = r))
    return new Attente(0, () => reponse !== null, () => {
      const { video, noms, tropLongue } = reponse!
      if (!video) {
        // Un projecteur raté ne reste pas à l'écran.
        if (!this.visible) this.monde.retirer(this)
        if (tropLongue) throw new ErreurTangara(`la vidéo "${nom}" est trop longue pour un programme exporté`, 'Coupe-la avec un logiciel de vidéo, puis exporte à nouveau ton programme.')
        throw new ErreurTangara(...VIDEOS.abime(chercherFichier(noms.map((n) => ({ nom: n })), nom, VIDEOS).nom))
      }
      Object.assign(this, { video, visible: true, demarre: false, boucle: false, moment: 0 })
      this.monde.change = true
    })
  }

  /** Où en est la vidéo, en millisecondes. */
  private lieu(): number {
    const { duree } = this.video!
    const place = this.moment + (this.demarre ? (this.monde.temps - this.depuis) * this.vitesse : 0)
    return this.boucle ? ((place % duree) + duree) % duree : Math.max(0, Math.min(duree, place))
  }

  /** À appeler avant de changer quelque chose à sa marche. */
  private noter() {
    if (this.video) this.moment = this.lieu()
    this.depuis = this.rappel = this.monde.temps
    this.monde.change = true
  }

  private bout(): number {
    return this.vitesse > 0 ? this.video!.duree : 0
  }

  demarrer() {
    if (!this.video) throw new ErreurTangara('ce projecteur n\'a pas de vidéo', `Charge un fichier avec ${this.monde.nomDe(this) ?? 'film'}.chargerVidéo("video.mov").`)
    if (this.demarre || this.vitesse === 0) return
    this.noter()
    // Arrivée au bout, elle recommence.
    if (this.moment === this.bout()) this.moment = this.video.duree - this.bout()
    this.demarre = true
  }

  arreter() {
    this.noter()
    this.demarre = false
  }

  rembobiner() {
    this.noter()
    this.moment = 0
  }

  repeter(actif: boolean) {
    this.noter()
    this.boucle = actif
  }

  choisirVitesse(vitesse: number) {
    this.noter()
    this.vitesse = Math.max(-VITESSE_MAX, Math.min(VITESSE_MAX, vitesse))
    if (this.vitesse !== vitesse) this.monde.avertir(`La vitesse ${vitesse} est trop grande : la vidéo passe à la vitesse ${this.vitesse}.`, `La vitesse va de -${VITESSE_MAX} à ${VITESSE_MAX}.`)
    // Comme dans l'ancien Tangara, il faut ensuite démarrer à nouveau.
    if (vitesse === 0) this.demarre = false
  }

  recupererVitesse() {
    return this.vitesse
  }

  immobiliser() {
    this.arreter()
  }

  couper() {
    this.arreter()
  }

  enMarche(): boolean {
    return this.demarre
  }

  bouger() {
    const { temps } = this.monde
    if (!this.boucle && this.lieu() === this.bout()) return this.arreter()
    const tours = (t: number) => Math.floor((this.moment + (t - this.depuis) * this.vitesse) / this.video!.duree)
    // La vidéo recommence : son bruit aussi.
    if (temps - this.rappel < RAPPEL_MS && !(this.boucle && tours(temps) !== tours(this.rappel))) return
    this.rappel = temps
    this.monde.change = true
  }

  dessiner(): Dessin {
    return { ...this.place(), genre: 'video', video: this.video, moment: this.video ? Math.round(this.lieu()) : 0, vitesse: this.vitesse, marche: this.demarre && !this.monde.fige, boucle: this.boucle }
  }
}

const NOM = [{ nom: 'nom', type: 'texte' as const }]

export const CLASSE_PROJECTEUR: Classe = {
  nom: 'Projecteur',
  description: 'Montre une vidéo rangée avec ton programme.',
  constructeurs: [{ parametres: NOM, exemple: 'new Projecteur("video.mov")' }, { parametres: [], exemple: 'new Projecteur()' }],
  commandes: [
    { nom: 'démarrer', description: 'Lance la vidéo.', parametres: [], exemple: 'démarrer()', executer: (p: Projecteur) => p.demarrer() },
    { nom: 'arrêter', description: 'Arrête la vidéo. Elle reprendra au même endroit.', parametres: [], exemple: 'arrêter()', executer: (p: Projecteur) => p.arreter() },
    { nom: 'rembobiner', description: 'Revient au début de la vidéo.', parametres: [], exemple: 'rembobiner()', executer: (p: Projecteur) => p.rembobiner() },
    { nom: 'boucler', description: 'Avec true, recommence la vidéo quand elle est finie.', parametres: [{ nom: 'oui ou non', type: 'booleen' }], exemple: 'boucler(true)', executer: (p: Projecteur, [actif]) => p.repeter(actif) },
    { nom: 'définirVitesse', description: 'Change la vitesse : 1 est normale, 0.5 deux fois plus lente, -1 passe la vidéo à l\'envers.', parametres: [{ nom: 'vitesse', type: 'nombre' }], exemple: 'définirVitesse(0.5)', executer: (p: Projecteur, [vitesse]) => p.choisirVitesse(vitesse) },
    { nom: 'récupérerVitesse', description: 'Donne la vitesse.', parametres: [], exemple: 'récupérerVitesse()', executer: (p: Projecteur) => p.recupererVitesse() },
    { nom: 'chargerVidéo', description: 'Choisit une autre vidéo.', parametres: NOM, exemple: 'chargerVidéo("video.mov")', executer: (p: Projecteur, [nom]) => p.charger(nom) },
    ...COMMANDES_TAILLE.map((c) => ({ ...c, description: c.nom.endsWith('Largeur') ? 'Change la largeur du projecteur. La vidéo garde ses proportions.' : 'Change la hauteur du projecteur. La vidéo garde ses proportions.' })),
    ...COMMANDES_COMMUNES,
  ],
}
