import type { FichierSon, LectureSon, SonAEnregistrer } from '../moteur/protocole'
import { couperWav, lireWav, type Wav } from '../principal/wav'

/** Ce que la fenêtre montre à l'élève. */
export interface Signes {
  /** Un son dure depuis un moment. */
  joue(actif: boolean): void
  micro(ouvert: boolean): void
  /** Le micro s'est arrêté tout seul, par exemple parce qu'il est débranché. */
  microPerdu(): void
  /** Un son n'a pas pu être écouté. */
  probleme(texte: string): void
}

interface Lecture {
  /** Null pendant qu'on lit le fichier. */
  sortie: { noeud: AudioBufferSourceNode; force: GainNode } | null
  volume: number
  arretee: boolean
  finie: boolean
}

const FREQUENCE_MICRO = 44_100
/** Un peu plus que la limite du moteur, qui finit l'enregistrement normalement. */
const MICRO_MAX_MS = 125_000
/** Un son coupé net claque : il s'éteint en un centième de seconde. */
const FONDU_S = 0.01
/** Un cri de chat est déjà fini : inutile de proposer de le couper. */
const DELAI_SIGNE_MS = 1500
const REPOS_MS = 10_000
/** Début de la source d'un son qui vient du micro. */
const MICRO = 'micro:'

/** Les haut-parleurs et le micro, pour un moteur. Il suit la liste de sons que le moteur envoie. */
export class Sono {
  private contexte: AudioContext | null = null
  /** Le volume choisi dans les réglages, de 0 à 1. */
  private force = 1
  private repos: ReturnType<typeof setTimeout> | undefined
  private signe: ReturnType<typeof setTimeout> | undefined
  private readonly lectures = new Map<number, Lecture>()
  private readonly sons = new Map<string, Promise<AudioBuffer>>()
  private readonly voix = new Map<string, Wav>()
  /** Compté pour toutes les fenêtres : une voix se retrouve par sa source seule. */
  private static numeroVoix = 0
  /** Change à chaque ouverture et à chaque fermeture : une réponse tardive du système est alors ignorée. */
  private ouverture = 0
  private micro: { flux: MediaStream; appareil: MediaRecorder; morceaux: Blob[]; arrete: Promise<unknown>; limite: ReturnType<typeof setTimeout> } | null = null
  private readonly lireFichier: (source: string) => Promise<Wav>
  private readonly signes: Signes

  constructor(lireFichier: (source: string) => Promise<Wav>, signes: Signes) {
    this.lireFichier = lireFichier
    this.signes = signes
  }

  // ----- Écouter -----

  montrer(voulues: LectureSon[]) {
    for (const [numero, lecture] of this.lectures) {
      if (voulues.some((v) => v.numero === numero)) continue
      this.lectures.delete(numero)
      this.taire(lecture)
    }
    for (const voulue of voulues) {
      const lecture = this.lectures.get(voulue.numero)
      if (!lecture) void this.jouer(voulue)
      else if (lecture.volume !== voulue.volume) {
        lecture.volume = voulue.volume
        if (lecture.sortie) lecture.sortie.force.gain.value = voulue.volume * this.force
      }
    }
    this.signaler()
  }

  reglerForce(force: number) {
    this.force = force
    for (const { sortie, volume, arretee } of this.lectures.values()) if (sortie && !arretee) sortie.force.gain.value = volume * force
  }

  private async jouer({ numero, source, depuis, fin, volume }: LectureSon) {
    const lecture: Lecture = { sortie: null, volume, arretee: false, finie: fin <= depuis }
    this.lectures.set(numero, lecture)
    if (lecture.finie) return
    try {
      clearTimeout(this.repos)
      const contexte = (this.contexte ??= new AudioContext())
      const son = await this.charger(source, contexte)
      if (lecture.arretee) return
      const force = new GainNode(contexte, { gain: lecture.volume * this.force })
      const noeud = new AudioBufferSourceNode(contexte, { buffer: son })
      noeud.connect(force).connect(contexte.destination)
      noeud.onended = () => this.finir(lecture)
      noeud.start(0, depuis / 1000, (fin - depuis) / 1000)
      lecture.sortie = { noeud, force }
    } catch (erreur) {
      this.sons.delete(source)
      if (!lecture.arretee) this.signes.probleme(erreur instanceof Error ? erreur.message : 'Ce son ne peut pas être écouté.')
      this.finir(lecture)
    }
  }

  private charger(source: string, contexte: AudioContext): Promise<AudioBuffer> {
    let son = this.sons.get(source)
    if (!son) {
      son = this.lire(source).then(({ frequence, canaux, mesures }) => {
        const tampon = contexte.createBuffer(canaux, Math.max(1, mesures.length / canaux), frequence)
        for (let c = 0; c < canaux; c++) {
          const voie = tampon.getChannelData(c)
          for (let n = 0; n < voie.length; n++) voie[n] = (mesures[n * canaux + c] ?? 0) / 32768
        }
        return tampon
      })
      this.sons.set(source, son)
    }
    return son
  }

  /** Les mesures d'un son, pour montrer sa forme. Null si cet enregistrement vient d'ailleurs. */
  mesures(source: string): Promise<Wav> | null {
    return source.startsWith(MICRO) && !this.voix.has(source) ? null : this.lire(source)
  }

  private lire(source: string): Promise<Wav> {
    if (!source.startsWith(MICRO)) return this.lireFichier(source)
    const voix = this.voix.get(source)
    return voix ? Promise.resolve(voix) : Promise.reject(new Error('Cet enregistrement n\'existe plus.'))
  }

  private taire(lecture: Lecture) {
    lecture.arretee = true
    if (!lecture.sortie || lecture.finie || !this.contexte) return
    const { noeud, force } = lecture.sortie
    const fin = this.contexte.currentTime + FONDU_S
    force.gain.setValueAtTime(force.gain.value, this.contexte.currentTime)
    force.gain.linearRampToValueAtTime(0, fin)
    noeud.stop(fin)
  }

  private finir(lecture: Lecture) {
    lecture.finie = true
    this.signaler()
  }

  private signaler() {
    const joue = [...this.lectures.values()].some((l) => !l.finie)
    if (!joue) {
      clearTimeout(this.signe)
      this.signe = undefined
      this.signes.joue(false)
      // Sans bruit depuis un moment, on rend les haut-parleurs à l'ordinateur.
      clearTimeout(this.repos)
      if (this.contexte) this.repos = setTimeout(() => { void this.contexte?.close(); this.contexte = null }, REPOS_MS)
    } else this.signe ??= setTimeout(() => this.signes.joue(true), DELAI_SIGNE_MS)
  }

  // ----- Enregistrer -----

  /** Null si le micro est ouvert, « abandon » si l'élève n'en veut plus, sinon ce qui ne va pas. */
  async ouvrirMicro(): Promise<{ probleme: string | null } | 'abandon'> {
    this.fermerMicro()
    const ouverture = this.ouverture
    try {
      const flux = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (ouverture !== this.ouverture) {
        eteindre(flux)
        return 'abandon'
      }
      const appareil = new MediaRecorder(flux)
      const morceaux: Blob[] = []
      appareil.ondataavailable = (e) => void morceaux.push(e.data)
      const limite = setTimeout(() => this.eteindreMicro(), MICRO_MAX_MS)
      const arrete = new Promise((suite) => (appareil.onstop = suite))
      const micro = { flux, appareil, morceaux, arrete, limite }
      this.micro = micro
      for (const piste of flux.getTracks()) piste.onended = () => {
        if (this.micro !== micro) return
        this.eteindreMicro()
        this.signes.microPerdu()
      }
      const parti = new Promise((suite) => (appareil.onstart = suite))
      appareil.start()
      await parti
      if (ouverture !== this.ouverture) return 'abandon'
      this.signes.micro(true)
      return { probleme: null }
    } catch (erreur) {
      if (ouverture !== this.ouverture) return 'abandon'
      this.fermerMicro()
      const refuse = erreur instanceof DOMException && erreur.name === 'NotAllowedError'
      return { probleme: refuse ? 'Tangara n\'a pas le droit d\'utiliser le micro. Tu peux l\'autoriser dans les réglages de l\'ordinateur.' : 'Tangara ne trouve pas de micro qui marche. Branche un micro, puis réessaie.' }
    }
  }

  /** Ce qui a été enregistré, ou null si le micro n'était pas ouvert. */
  async finirMicro(): Promise<{ son: FichierSon | null; probleme: string | null }> {
    const { micro } = this
    // Tout de suite : pendant l'attente, un autre enregistrement peut commencer.
    this.fermerMicro()
    if (!micro) return { son: null, probleme: null }
    await micro.arrete
    try {
      const octets = await new Blob(micro.morceaux).arrayBuffer()
      const lu = await new OfflineAudioContext(1, 1, FREQUENCE_MICRO).decodeAudioData(octets)
      const mesures = Int16Array.from(lu.getChannelData(0), (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32768))))
      const source = `${MICRO}${++Sono.numeroVoix}`
      this.voix.set(source, { frequence: FREQUENCE_MICRO, canaux: 1, mesures })
      return { son: { nom: '', source, duree: Math.max(1, Math.floor((mesures.length * 1000) / FREQUENCE_MICRO)) }, probleme: null }
    } catch {
      return { son: null, probleme: 'Rien n\'a été enregistré. Attends un peu avant d\'arrêter l\'enregistrement.' }
    }
  }

  /** Ferme le micro, et oublie ce qu'il a entendu. */
  fermerMicro() {
    this.ouverture++
    this.eteindreMicro()
    this.micro = null
  }

  private eteindreMicro() {
    if (!this.micro) return
    clearTimeout(this.micro.limite)
    if (this.micro.appareil.state !== 'inactive') this.micro.appareil.stop()
    eteindre(this.micro.flux)
    this.signes.micro(false)
  }

  // ----- Fichiers -----

  /** La partie d'un son à écrire dans un fichier. */
  async extraire({ source, debut, fin }: SonAEnregistrer): Promise<Wav> {
    return couperWav(await this.lire(source), debut, fin)
  }

  /** Ce fichier vient de changer. */
  oublier(source: string) {
    this.sons.delete(source)
  }

  /** Un nouveau programme commence : ses fichiers ont pu changer. */
  toutOublier() {
    this.sons.clear()
    this.voix.clear()
  }

  /** Silence tout de suite, sans attendre le moteur. */
  couper() {
    this.montrer([])
    this.fermerMicro()
  }
}

const eteindre = (flux: MediaStream) => flux.getTracks().forEach((piste) => piste.stop())

/** Un son fourni avec Tangara. */
export async function lireSonFourni(source: string): Promise<Wav> {
  const wav = lireWav(new Uint8Array(await (await fetch(source)).arrayBuffer()))
  if (!wav) throw new Error('Ce son ne peut pas être lu.')
  return wav
}
