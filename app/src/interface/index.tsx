import '@fontsource/atkinson-hyperlegible-next/latin-400.css'
import '@fontsource/atkinson-hyperlegible-next/latin-600.css'
import '@fontsource/atkinson-hyperlegible-next/latin-800.css'
import '@fontsource/atkinson-hyperlegible-mono/latin-400.css'
import '@fontsource/atkinson-hyperlegible-mono/latin-700.css'
import './style.css'
import { createRoot } from 'react-dom/client'
import type { Pont } from '../principal/pont'
import { Application } from './application'
import { Interface } from './composants/Interface'
import { Lecteur } from './lecteur'

declare global {
  interface Window {
    pont: Pont
  }
}

const app = new Application(window.pont, (recevoir, perdu) => new Lecteur(recevoir, perdu))

// Une panne d'affichage recharge la page : la session contient déjà tout le travail.
let recharge = false
const racine = createRoot(document.getElementById('racine')!, {
  onUncaughtError: (erreur) => {
    console.error(erreur)
    if (recharge) return
    recharge = true
    void app.toutEnregistrer().finally(() => setTimeout(() => location.reload(), 1000))
  },
})
racine.render(<Interface app={app} />)
void app.demarrer()
