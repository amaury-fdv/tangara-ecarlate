import { Moteur } from './moteur'
import type { Annonce, Demande } from './protocole'

/** Le moteur tourne ici, dans un fil séparé : même une boucle sans fin ne peut pas figer l'interface. */
const moteur = new Moteur(() => performance.now(), (annonce: Annonce) => postMessage(annonce))
const relance = new MessageChannel()
let minuterie: ReturnType<typeof setTimeout> | undefined
let relancePrevue = false

function avancer() {
  clearTimeout(minuterie)
  const delai = moteur.avancer()
  if (delai === null) return
  if (delai > 0) minuterie = setTimeout(avancer, delai)
  else if (!relancePrevue) {
    relancePrevue = true
    relance.port2.postMessage(null)
  }
}

relance.port1.onmessage = () => {
  relancePrevue = false
  avancer()
}

self.onmessage = (evenement: MessageEvent<Demande>) => {
  moteur.recevoir(evenement.data)
  avancer()
}
