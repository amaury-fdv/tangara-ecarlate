import { ErreurTangara } from '../langage'
import type { LectureSon } from '../moteur/protocole'

/** Un son que le programme fait écouter. Les moments sont en millisecondes depuis le début du fichier. */
export interface Ecoute {
  readonly numero: number
  readonly source: string
  readonly depuis: number
  readonly fin: number
  /** Quand il a commencé, dans le temps du monde. */
  readonly depart: number
  volume: number
  /** L'interface le connaît déjà. */
  annoncee: boolean
  /** L'écran de l'objet qui le fait écouter. */
  readonly ecran: unknown
}

const ECOUTES_MAX = 50
/** Un son fini reste un peu dans la liste : l'interface peut être en retard, et le couperait avant la fin. */
const MARGE_MS = 2000

/** Tout ce qui s'entend. L'interface reçoit la liste entière à chaque changement, et s'y conforme. */
export class Ecoutes {
  private liste: Ecoute[] = []
  private prochaine = 1
  /** Vrai si l'interface doit recevoir la liste. */
  change = false

  lancer(source: string, depuis: number, fin: number, volume: number, temps: number, ecran: unknown = null): Ecoute {
    this.liste = this.liste.filter((e) => temps - e.depart < e.fin - e.depuis + MARGE_MS)
    if (this.liste.filter((e) => !this.finie(e, temps)).length >= ECOUTES_MAX) throw new ErreurTangara('il y a trop de sons en même temps', `Tangara en accepte ${ECOUTES_MAX}. Vérifie que ta boucle s'arrête bien.`)
    const ecoute = { numero: this.prochaine++, source, depuis, fin, depart: temps, volume, annoncee: false, ecran }
    this.liste.push(ecoute)
    this.change = true
    return ecoute
  }

  arreter(ecoute: Ecoute) {
    this.liste = this.liste.filter((e) => e !== ecoute)
    this.change = true
  }

  /** Une fenêtre se ferme. */
  arreterDe(ecran: unknown) {
    for (const ecoute of this.liste) if (ecoute.ecran === ecran) this.arreter(ecoute)
  }

  regler(ecoute: Ecoute, volume: number) {
    if (ecoute.volume === volume) return
    ecoute.volume = volume
    this.change = true
  }

  place(ecoute: Ecoute, temps: number): number {
    return Math.min(ecoute.fin, ecoute.depuis + temps - ecoute.depart)
  }

  finie(ecoute: Ecoute, temps: number): boolean {
    return this.place(ecoute, temps) >= ecoute.fin || !this.liste.includes(ecoute)
  }

  /** Plus rien ne s'entend. */
  vider() {
    if (this.liste.length > 0) this.change = true
    this.liste = []
  }

  get vide(): boolean {
    return this.liste.length === 0
  }

  /** Pendant une pause, rien ne s'entend, et chaque son reprendra là où il en était. */
  lectures(temps: number, silence: boolean): LectureSon[] {
    if (silence) return []
    return this.liste.map((e) => {
      const depuis = Math.round(e.annoncee ? this.place(e, temps) : e.depuis)
      e.annoncee = true
      return { numero: e.numero, source: e.source, depuis, fin: e.fin, volume: e.volume }
    })
  }
}
