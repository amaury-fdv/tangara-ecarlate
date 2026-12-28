import type { Annonce, Demande } from '../moteur/protocole'
import Travailleur from '../moteur/travailleur?worker'

const DELAI_ARRET_MS = 500

/** Tient le fil séparé où tourne le programme de l'élève, et le remplace s'il ne répond plus. */
export class Lecteur {
  private fil: Worker
  private minuterie: ReturnType<typeof setTimeout> | undefined
  /** Demandes faites pendant que le programme s'arrête : son fil va peut-être disparaître. */
  private retenues: Demande[] = []
  private readonly recevoir: (annonce: Annonce) => void
  private readonly perdu: (seul: boolean) => void

  constructor(recevoir: (annonce: Annonce) => void, perdu: (seul: boolean) => void) {
    this.recevoir = recevoir
    this.perdu = perdu
    this.fil = this.creer()
  }

  demander(demande: Demande) {
    if (this.minuterie === undefined) return this.fil.postMessage(demande)
    this.retenues.push(demande)
    // Un nouveau programme n'attend pas l'ancien : il part tout de suite dans un fil neuf.
    if (demande.genre !== 'executer') return
    this.changerDeFil()
    this.relacher()
  }

  /** S'arrête toujours : si le programme n'obéit pas en une demi-seconde, son fil est supprimé. */
  arreter() {
    // Déjà en train de s'arrêter.
    if (this.minuterie !== undefined) return void (this.retenues = [])
    this.demander({ genre: 'arreter' })
    this.minuterie = setTimeout(() => this.remplacer(false), DELAI_ARRET_MS)
  }

  fermer() {
    clearTimeout(this.minuterie)
    this.fil.onmessage = this.fil.onerror = null
    this.fil.terminate()
  }

  private creer(): Worker {
    const fil = new Travailleur()
    fil.onmessage = ({ data }: MessageEvent<Annonce>) => {
      if (fil !== this.fil) return
      if (data.genre === 'arrete') this.relacher()
      else this.recevoir(data)
      if (data.genre === 'image') apresAffichage(() => this.demander({ genre: 'imageAffichee' }))
    }
    fil.onerror = (evenement) => {
      evenement.preventDefault()
      if (fil === this.fil) this.remplacer(true)
    }
    return fil
  }

  private remplacer(seul: boolean) {
    this.changerDeFil()
    this.perdu(seul)
    this.relacher()
  }

  private changerDeFil() {
    this.fil.terminate()
    this.fil = this.creer()
  }

  /** Le programme est arrêté : les demandes reprennent leur cours. */
  private relacher() {
    clearTimeout(this.minuterie)
    this.minuterie = undefined
    const { retenues } = this
    this.retenues = []
    for (const demande of retenues) this.fil.postMessage(demande)
  }
}

/** Attend que la page soit dessinée. Une fenêtre cachée ne dessine pas : on n'attend alors qu'un instant. */
function apresAffichage(suite: () => void) {
  let fait = false
  const une = () => {
    if (fait) return
    fait = true
    suite()
  }
  requestAnimationFrame(une)
  setTimeout(une, 200)
}
