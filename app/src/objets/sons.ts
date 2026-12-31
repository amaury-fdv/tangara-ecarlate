import { Attente, ErreurTangara, type Classe, type Objet } from '../langage'
import { CONSEIL_SON_TROP_GROS, type FichierSon } from '../moteur/protocole'
import type { Ecoute } from './ecoutes'
import { chercherFichier, enregistrerFichier, type Sorte } from './fichiers'
import type { Enregistreur, Minuterie, Monde } from './monde'

const SONS: Sorte = {
  fins: ['wav'],
  absent: (nom) => `il n'y a pas de son "${nom}" dans ton dossier`,
  ranger: 'Range le son dans le même dossier que ton programme.',
  trouves: 'Sons trouvés',
  abime: (nom) => [`le son "${nom}" est abîmé`, 'Le fichier est bien là, mais Tangara n\'arrive pas à le lire. Remplace-le par un autre fichier .wav.'],
  inconnu: (nom) => [`Tangara ne sait pas lire "${nom}"`, 'Choisis un son dont le nom finit par .wav.'],
  finsEcrites: ['wav'],
  nomInterdit: (nom) => [`"${nom}" ne peut pas être un nom de son`, 'Écris un nom simple, par exemple "voix.wav".'],
  finInterdite: (fin) => [`Tangara ne sait pas enregistrer un son en .${fin}`, 'Choisis un nom qui finit par .wav.'],
  remplacer: (nom) => `Le son ${nom} existe déjà. Le remplacer ?`,
  garder: 'Garder l\'ancien',
}

function chercherSon(monde: Monde, nom: string): FichierSon {
  const fichier = monde.sonsEnPlus.get(nom) ?? chercherFichier(monde.sons, nom, SONS, monde.lieu)
  if (fichier.abimee) throw new ErreurTangara(...SONS.abime(fichier.nom))
  if (fichier.tropGros) throw new ErreurTangara(`le son "${fichier.nom}" est trop gros`, CONSEIL_SON_TROP_GROS)
  return fichier
}

export const ENREGISTREMENT_MAX_MS = 120_000

/** Un son : un fichier, ou la voix de l'élève. Il ne se voit pas à l'écran. */
export class Son implements Enregistreur, Minuterie {
  readonly classe = CLASSE_SON
  /** Moment où l'enregistrement s'arrête de lui-même. */
  reveil: number | null = null
  readonly monde: Monde
  private fichier: FichierSon | null = null
  /** La partie gardée du fichier, en millisecondes : couper ne change pas le fichier. */
  private debut = 0
  private fin = 0
  private gain = 0
  private muet = false
  private ecoute: Ecoute | null = null
  /** Le micro est fermé, mais ce qu'il a entendu n'est pas encore arrivé. */
  private attendu = false
  /** Où le son reprendra après une pause. */
  private pauseA: number | null = null

  constructor(monde: Monde, nom: string | null) {
    this.monde = monde
    if (nom !== null) this.prendre(chercherSon(monde, nom))
  }

  private get enregistre() {
    return this.monde.micro === this
  }

  private get duree() {
    return this.fin - this.debut
  }

  private prendre(fichier: FichierSon) {
    this.fichier = fichier
    this.debut = 0
    this.fin = fichier.duree
    this.monde.change = true
  }

  /** Ce qu'AffichageSon montre, ou null si le son est vide. */
  partie(): { source: string; debut: number; fin: number } | null {
    return this.fichier && { source: this.fichier.source, debut: this.debut, fin: this.fin }
  }

  joue(): boolean {
    return this.ecoute !== null && !this.monde.ecoutes.finie(this.ecoute, this.monde.temps)
  }

  /** L'endroit qu'on écoute, ou celui de la pause, depuis le début de la partie gardée. */
  lecture(): number | null {
    if (this.pauseA !== null) return this.pauseA - this.debut
    return this.joue() ? this.monde.ecoutes.place(this.ecoute!, this.monde.temps) - this.debut : null
  }

  private nom() {
    return this.monde.nomDe(this) ?? 'son'
  }

  /** Un enregistrement en cours se termine d'abord : l'action porte alors sur ce qu'il a donné. */
  private apres(action: () => Attente | void): Attente | void {
    if (this.enregistre) this.finir()
    return this.attendu ? new Attente(0, () => !this.attendu, action) : action()
  }

  finir() {
    this.reveil = null
    this.monde.micro = null
    this.attendu = true
    this.monde.fermerMicro((fichier) => {
      if (fichier) this.prendre(fichier)
      this.attendu = false
    })
  }

  private contenu(): FichierSon {
    if (!this.fichier) throw new ErreurTangara('ce son est vide', `Charge un fichier avec ${this.nom()}.chargerSon("miaou.wav"), ou enregistre ta voix avec ${this.nom()}.enregistrer().`)
    return this.fichier
  }

  private taire() {
    if (this.ecoute) this.monde.ecoutes.arreter(this.ecoute)
    this.ecoute = this.pauseA = null
    this.monde.change = true
  }

  /** De 0 (rien) à 2. Le gain 0 donne 1, et 10 est la limite des ordinateurs. */
  private volume() {
    if (this.muet) return 0
    return this.gain >= 0 ? 10 ** ((0.6 * this.gain) / 20) : (1 + this.gain / 10) ** 2
  }

  private jouer(depuis: number) {
    const { source } = this.contenu()
    this.taire()
    this.ecoute = this.monde.ecoutes.lancer(source, depuis, this.fin, this.volume(), this.monde.temps, this.monde)
  }

  ecouter() {
    return this.apres(() => this.jouer(this.pauseA ?? this.debut))
  }

  ecouterDepuis(ms: number) {
    return this.apres(() => {
      this.contenu()
      this.verifierMoment(ms)
      this.jouer(this.debut + ms)
    })
  }

  pause() {
    return this.apres(() => {
      const { ecoutes, temps } = this.monde
      if (this.ecoute && !ecoutes.finie(this.ecoute, temps)) {
        const place = ecoutes.place(this.ecoute, temps)
        this.taire()
        this.pauseA = place
      } else if (this.pauseA !== null) this.jouer(this.pauseA)
      else this.monde.avertir(`${this.nom()} ne joue pas : il n'y a rien à mettre en pause.`, `Fais d'abord écouter le son avec ${this.nom()}.écouter();`)
    })
  }

  arreter() {
    return this.apres(() => this.taire())
  }

  definirGain(gain: number) {
    this.gain = Math.max(-10, Math.min(10, gain))
    this.regler()
  }

  rendreMuet(muet: boolean) {
    this.muet = muet
    this.regler()
  }

  private regler() {
    if (this.ecoute) this.monde.ecoutes.regler(this.ecoute, this.volume())
  }

  charger(nom: string) {
    const fichier = chercherSon(this.monde, nom)
    return this.apres(() => {
      this.taire()
      this.prendre(fichier)
    })
  }

  /** Le programme attend que le micro soit prêt : sinon, il manquerait le début. */
  enregistrer(): Attente | void {
    const { monde } = this
    if (this.enregistre) return monde.avertir(`${this.nom()} est déjà en train d'enregistrer.`, `Pour finir, écris ${this.nom()}.arrêter();`)
    if (this.attendu) return new Attente(0, () => !this.attendu, () => this.enregistrer())
    if (monde.micro) throw new ErreurTangara('le micro sert déjà à un autre son', 'Arrête d\'abord l\'autre enregistrement avec arrêter().')
    this.taire()
    monde.micro = this
    let pret = false
    monde.ouvrirMicro((ouvert) => {
      pret = true
      if (!this.enregistre) return
      if (!ouvert) return void (monde.micro = null)
      this.reveil = monde.temps + ENREGISTREMENT_MAX_MS
      monde.surveiller(this)
    })
    return new Attente(0, () => pret || !this.enregistre)
  }

  /** L'enregistrement dure depuis trop longtemps. */
  sonner() {
    this.finir()
    this.monde.avertir(`${this.nom()} n'enregistre plus.`, 'Un enregistrement dure deux minutes au maximum.')
  }

  private verifierMoment(ms: number) {
    if (ms < 0) throw new ErreurTangara('ce moment n\'existe pas', 'Écris un nombre positif. 1000 vaut une seconde.')
    if (ms >= this.duree) throw new ErreurTangara(`le son est plus court : il dure ${this.duree}`, `Choisis un nombre plus petit que ${this.duree}. 1000 vaut une seconde.`)
  }

  couperAvant(ms: number) {
    return this.couper(ms, () => (this.debut += ms))
  }

  couperApres(ms: number) {
    return this.couper(ms, () => (this.fin = this.debut + ms))
  }

  private couper(ms: number, faire: () => void) {
    return this.apres(() => {
      this.contenu()
      this.verifierMoment(ms)
      this.taire()
      faire()
      // Il doit toujours rester quelque chose à écouter.
      this.fin = Math.max(this.fin, this.debut + 1)
      this.monde.change = true
    })
  }

  sauvegarder(demande: string) {
    return this.apres(() => {
      const { source } = this.contenu()
      const { debut, fin } = this
      return enregistrerFichier(this.monde, demande, SONS, this.monde.sons, (nom, suite) =>
        this.monde.enregistrerSon({ nom, source, debut, fin }, (fichier) => {
          // Le fichier remplacé est peut-être celui-ci : ce qui était coupé n'y est plus.
          if (fichier) this.prendre(fichier)
          suite()
        }),
      )
    })
  }
}

const NOM = [{ nom: 'nom', type: 'texte' as const }]
const MOMENT = [{ nom: 'millisecondes', type: 'entier' as const }]

export const CLASSE_SON: Classe = {
  nom: 'Son',
  description: 'Fait écouter un son, ou enregistre ta voix.',
  constructeurs: [{ parametres: NOM, exemple: 'new Son("miaou.wav")' }, { parametres: [], exemple: 'new Son()' }],
  commandes: [
    { nom: 'écouter', description: 'Fait écouter le son.', parametres: [], exemple: 'écouter()', executer: (s: Son) => s.ecouter() },
    { nom: 'écouterDepuis', description: 'Fait écouter le son à partir d\'un moment. 1000 vaut une seconde.', parametres: MOMENT, exemple: 'écouterDepuis(200)', executer: (s: Son, [ms]) => s.ecouterDepuis(ms) },
    { nom: 'pause', description: 'Met le son en pause. Une deuxième fois, il continue.', parametres: [], exemple: 'pause()', executer: (s: Son) => s.pause() },
    { nom: 'arrêter', description: 'Arrête le son, ou l\'enregistrement.', parametres: [], exemple: 'arrêter()', executer: (s: Son) => s.arreter() },
    { nom: 'définirGain', description: 'Rend le son plus fort ou moins fort, de -10 à 10. 0 est le volume normal.', parametres: [{ nom: 'gain', type: 'entier' }], exemple: 'définirGain(5)', executer: (s: Son, [gain]) => s.definirGain(gain) },
    { nom: 'rendreMuet', description: 'Avec true, coupe le son. Avec false, le remet.', parametres: [{ nom: 'muet', type: 'booleen' }], exemple: 'rendreMuet(true)', executer: (s: Son, [muet]) => s.rendreMuet(muet) },
    { nom: 'enregistrer', description: 'Enregistre avec le micro, jusqu\'à arrêter().', parametres: [], exemple: 'enregistrer()', executer: (s: Son) => s.enregistrer() },
    { nom: 'supprimerAvant', description: 'Coupe tout ce qui est avant ce moment. 1000 vaut une seconde.', parametres: MOMENT, exemple: 'supprimerAvant(200)', executer: (s: Son, [ms]) => s.couperAvant(ms) },
    { nom: 'supprimerAprès', description: 'Coupe tout ce qui est après ce moment. 1000 vaut une seconde.', parametres: MOMENT, exemple: 'supprimerAprès(500)', executer: (s: Son, [ms]) => s.couperApres(ms) },
    { nom: 'sauvegarderSon', description: 'Garde le son dans un fichier, à côté du programme.', parametres: NOM, exemple: 'sauvegarderSon("voix.wav")', executer: (s: Son, [nom]) => s.sauvegarder(nom) },
    { nom: 'chargerSon', description: 'Prend un autre fichier de son.', parametres: NOM, exemple: 'chargerSon("miaou.wav")', executer: (s: Son, [nom]) => s.charger(nom) },
    { nom: 'supprimer', description: 'Arrête et supprime le son.', parametres: [], exemple: 'supprimer()', executer: (s: Son) => s.arreter() },
  ],
}
