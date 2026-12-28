import { app, BrowserWindow, dialog, ipcMain, Menu, net, protocol, shell } from 'electron'
import { mkdirSync } from 'node:fs'
import { join, normalize, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { ecrireSurement, enregistrerProgramme, estProgramme, fiche, lireProgramme, lireSession, listerProgrammes, messagePourEleve, nomLibre, renommerProgramme, verifierSession } from './fichiers'
import type { Demarrage, Reponse } from './pont'

const ADRESSE = 'tangara://app/'
const INTERFACE = join(__dirname, '..', 'interface')
const SECURITE = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'"
const ATTENTE_FERMETURE_MS = 3000
const DELAI_BLOCAGE_MS = 10_000
const FILTRE = [{ name: 'Programmes Tangara', extensions: ['tgr'] }]

// Les tests utilisent leurs propres dossiers, pour ne jamais toucher aux programmes de la personne.
if (process.env.TANGARA_DONNEES) app.setPath('userData', process.env.TANGARA_DONNEES)
const dossierProgrammes = () => process.env.TANGARA_DOSSIER ?? join(app.getPath('documents'), 'Tangara')
const cheminSession = () => join(app.getPath('userData'), 'session.json')

let fenetre: BrowserWindow | null = null
let demande: string | null = process.argv.slice(1).find(estProgramme) ?? null
let pannes: number[] = []
let apresPanne = false

protocol.registerSchemesAsPrivileged([{ scheme: 'tangara', privileges: { standard: true, secure: true, supportFetchAPI: true } }])

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_, args) => ouvrirDepuisLOrdinateur(args.find(estProgramme)))
  app.on('open-file', (evenement, chemin) => {
    evenement.preventDefault()
    ouvrirDepuisLOrdinateur(chemin)
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(demarrer)
}

function demarrer() {
  protocol.handle('tangara', async (requete) => {
    const chemin = normalize(join(INTERFACE, decodeURIComponent(new URL(requete.url).pathname)))
    if (!chemin.startsWith(INTERFACE + sep)) return new Response(null, { status: 403 })
    const reponse = await net.fetch(pathToFileURL(chemin).href).catch(() => new Response(null, { status: 404 }))
    const entetes = new Headers(reponse.headers)
    entetes.set('Content-Security-Policy', SECURITE)
    return new Response(reponse.body, { status: reponse.status, headers: entetes })
  })
  installerMenu()
  installerDemandes()
  creerFenetre()
}

function creerFenetre() {
  const nouvelle = new BrowserWindow({
    width: 1360, height: 860, minWidth: 900, minHeight: 600, show: false, title: 'Tangara', backgroundColor: '#11191D',
    ...(process.platform === 'linux' ? { icon: join(INTERFACE, 'tangara.png') } : {}),
    webPreferences: { preload: join(__dirname, 'passerelle.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  })
  fenetre = nouvelle
  nouvelle.once('ready-to-show', () => {
    // Pendant les tests, la fenêtre ne prend pas le clavier de la personne qui travaille.
    if (process.env.TANGARA_TEST) return nouvelle.showInactive()
    nouvelle.maximize()
    nouvelle.show()
  })
  nouvelle.on('enter-full-screen', () => nouvelle.webContents.send('pleinEcran', true))
  nouvelle.on('leave-full-screen', () => nouvelle.webContents.send('pleinEcran', false))

  // Avant de fermer, l'interface enregistre. Si elle ne répond pas, on ferme quand même : tout est déjà gardé à chaque frappe.
  nouvelle.on('close', (evenement) => {
    evenement.preventDefault()
    nouvelle.webContents.send('fermeture')
    setTimeout(() => nouvelle.isDestroyed() || nouvelle.destroy(), ATTENTE_FERMETURE_MS)
  })
  nouvelle.on('closed', () => (fenetre = null))

  nouvelle.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  nouvelle.webContents.on('will-navigate', (evenement) => evenement.preventDefault())
  nouvelle.webContents.session.setPermissionRequestHandler((_, __, repondre) => repondre(false))
  nouvelle.webContents.on('render-process-gone', () => relancer(nouvelle))
  let blocage: NodeJS.Timeout | undefined
  nouvelle.on('unresponsive', () => (blocage = setTimeout(() => relancer(nouvelle), DELAI_BLOCAGE_MS)))
  nouvelle.on('responsive', () => clearTimeout(blocage))
  void nouvelle.loadURL(ADRESSE + 'index.html')
}

/** L'interface est tombée en panne : on la recharge, et elle retrouve la session. */
function relancer(cible: BrowserWindow) {
  if (cible.isDestroyed()) return
  const maintenant = Date.now()
  pannes = [...pannes.filter((t) => maintenant - t < 60_000), maintenant]
  if (pannes.length > 3) {
    dialog.showErrorBox('Tangara doit se fermer', 'Tes programmes sont enregistrés. Rouvre Tangara pour continuer.')
    cible.destroy()
    return
  }
  apresPanne = true
  // Interface bloquée : l'arrêter déclenche « render-process-gone », qui la recharge.
  if (!cible.webContents.isCrashed()) return cible.webContents.forcefullyCrashRenderer()
  void cible.loadURL(ADRESSE + 'index.html')
}

function ouvrirDepuisLOrdinateur(chemin: string | undefined) {
  if (fenetre) {
    if (fenetre.isMinimized()) fenetre.restore()
    fenetre.focus()
    if (chemin) fenetre.webContents.send('fichier', chemin)
  } else if (chemin) demande = chemin
}

/** macOS a besoin d'un menu pour que copier et coller fonctionnent. Ailleurs, le menu de Tangara est dans la page. */
function installerMenu() {
  if (process.platform !== 'darwin') return Menu.setApplicationMenu(null)
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: 'Tangara', submenu: [{ role: 'about', label: 'À propos de Tangara' }, { type: 'separator' }, { role: 'hide', label: 'Masquer Tangara' }, { role: 'hideOthers', label: 'Masquer les autres' }, { type: 'separator' }, { role: 'quit', label: 'Quitter Tangara' }] },
      { label: 'Édition', submenu: [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' }, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }] },
      { label: 'Fenêtre', submenu: [{ role: 'minimize', label: 'Réduire' }, { role: 'zoom', label: 'Agrandir' }] },
    ]),
  )
}

function installerDemandes() {
  const repondre = (action: string, reponse: (...valeurs: any[]) => unknown) =>
    ipcMain.handle(action, (evenement, ...valeurs) => {
      if (!evenement.senderFrame?.url.startsWith(ADRESSE)) throw new Error('Demande refusée')
      return reponse(...valeurs)
    })
  const essayer = async <T>(action: () => Promise<T>): Promise<Reponse<T>> => {
    try {
      return { ok: true, valeur: await action() }
    } catch (erreur) {
      return { ok: false, message: messagePourEleve(erreur) }
    }
  }

  repondre('demarrer', async (): Promise<Demarrage> => {
    const session = await lireSession(cheminSession())
    const fichiers = await Promise.all(
      session.ouverts.map(async ({ chemin, brouillon, surDisque }) => {
        if (brouillon !== null) return [{ ...fiche(chemin), contenu: brouillon, surDisque, modifie: true }]
        return lireProgramme(chemin).then((contenu) => [{ ...fiche(chemin), contenu, surDisque: true, modifie: false }], () => [])
      }),
    )
    const reponse = { session, fichiers: fichiers.flat(), demande, mac: process.platform === 'darwin', apresPanne }
    demande = null
    apresPanne = false
    return reponse
  })
  repondre('lister', () => listerProgrammes(dossierProgrammes()))
  repondre('proposer', async (nom: string, pris: string[]) => fiche(await nomLibre(dossierProgrammes(), nom, pris)))
  repondre('choisir', async () => {
    const choix = await dialog.showOpenDialog(fenetre!, { title: 'Ouvrir un programme', defaultPath: dossierProgrammes(), filters: FILTRE, properties: ['openFile'] })
    const chemin = choix.filePaths[0]
    if (!chemin) return null
    const lu = await essayer(() => lireProgramme(chemin))
    if (lu.ok) return { ...fiche(chemin), contenu: lu.valeur }
    await dialog.showMessageBox(fenetre!, { type: 'warning', message: 'Tangara ne peut pas ouvrir ce fichier', detail: lu.message })
    return null
  })
  repondre('lire', (chemin: string) => essayer(async () => ({ ...fiche(chemin), contenu: await lireProgramme(chemin) })))
  repondre('enregistrer', (chemin: string, contenu: string, creer: boolean) => essayer(() => enregistrerProgramme(chemin, contenu, creer)))
  repondre('enregistrerSous', async (nom: string, contenu: string) => {
    const choix = await dialog.showSaveDialog(fenetre!, { title: 'Enregistrer sous', defaultPath: join(dossierProgrammes(), nom), filters: FILTRE })
    if (!choix.filePath) return null
    const chemin = estProgramme(choix.filePath) ? choix.filePath : `${choix.filePath}.tgr`
    return essayer(() => enregistrerProgramme(chemin, contenu, false))
  })
  repondre('renommer', (chemin: string, nom: string, surDisque: boolean) => essayer(() => renommerProgramme(chemin, nom, surDisque)))
  repondre('montrerDossier', async () => {
    mkdirSync(dossierProgrammes(), { recursive: true })
    await shell.openPath(dossierProgrammes())
  })
  repondre('garderSession', (session: unknown) => ecrireSurement(cheminSession(), Buffer.from(JSON.stringify(verifierSession(session)))))
  repondre('pleinEcran', (actif: boolean) => fenetre?.setFullScreen(actif))
  repondre('quitter', () => fenetre?.close())
  repondre('fermeturePrete', () => fenetre?.destroy())
}
