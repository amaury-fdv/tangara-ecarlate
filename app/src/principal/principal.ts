import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, net, protocol, screen, shell, systemPreferences } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, normalize, parse, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { enregistrerImage, imagesDuDossier, imagesPourJar } from './images'
import { lireAutreProgramme, programmesPourJar } from './programmes'
import { adresseVideo, copierVideo, servirVideo, trouverVideo, videoPermise, videosDemandees, videosEnEntrees } from './videos'
import { estVideo, type VideoPourJar } from './pont'
import { arbresPourJar, ecrireArbre, lireArbre } from './arbres'
import { decrireChoix } from './choix'
import { contenuDuJar } from './jar'
import { creerDossier, creerFichier, ecrireSession, ecrireSurement, enregistrerProgramme, estDossier, estProgramme, explorerDossier, fiche, lireMedia, lireProgramme, lireSession, lireSon, messagePourEleve, nomLibre, renommerProgramme, vraiChemin } from './fichiers'
import type { Demarrage, Exploration, Reponse } from './pont'
import { enregistrerSon, sonsDuDossier, sonsLaisses, sonsPourJar } from './sons'
import type { Wav } from './wav'

const ADRESSE = 'tangara://app/'
const INTERFACE = join(__dirname, '..', 'interface')
const SECURITE = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; font-src 'self' data:; connect-src 'self'"
const ATTENTE_FERMETURE_MS = 3000
const DELAI_BLOCAGE_MS = 10_000
const FILTRE = [{ name: 'Programmes Tangara', extensions: ['tgr'] }]

// Les tests utilisent leurs propres dossiers, pour ne jamais toucher aux programmes de la personne.
// Toujours le même dossier, même si le nom du logiciel change : l'élève y retrouve ses réglages.
app.setPath('userData', process.env.TANGARA_DONNEES ?? join(app.getPath('appData'), 'Tangara'))
const dossierHabituel = () => process.env.TANGARA_DOSSIER ?? join(app.getPath('documents'), 'Tangara')
const cheminSession = () => join(app.getPath('userData'), 'session.json')

let fenetre: BrowserWindow | null = null
let demande: string | null = process.argv.slice(1).find(estProgramme) ?? null
let pannes: number[] = []
let apresPanne = false
/** Le plein écran demandé par la page, tant que l'ordinateur ne l'a pas fait. */
let pleinVoulu: boolean | null = null
let montrerFenetre = () => {}

let minuteriePlein: NodeJS.Timeout | undefined

/** Une fenêtre qui vient d'apparaître, ou qui change déjà, peut ignorer la demande sans rien dire : on la refait. */
function appliquerPlein(essais = 5) {
  clearTimeout(minuteriePlein)
  if (pleinVoulu === null || !fenetre || fenetre.isDestroyed()) return
  if (fenetre.isVisible()) fenetre.setFullScreen(pleinVoulu)
  if (essais > 1) minuteriePlein = setTimeout(() => appliquerPlein(essais - 1), 1500)
}
/** Dossier ouvert dans l'explorateur, s'il n'est pas le dossier habituel. */
let dossierChoisi: string | null = null
/** L'endroit que l'élève vient de choisir pour son .jar : la page ne peut pas en donner un autre. */
let jarChoisi: { chemin: string; titre: string } | null = null
const dossierOuvert = () => dossierChoisi ?? dossierHabituel()

protocol.registerSchemesAsPrivileged([{ scheme: 'tangara', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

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
    const video = videoPermise(requete.url)
    if (video) return servirVideo(video, requete.headers.get('Range'))
    const chemin = normalize(join(INTERFACE, decodeURIComponent(new URL(requete.url).pathname)))
    if (!chemin.startsWith(INTERFACE + sep)) return new Response(null, { status: 403 })
    if (estVideo(chemin)) return servirVideo(chemin, requete.headers.get('Range'))
    const reponse = await net.fetch(pathToFileURL(chemin).href).catch(() => new Response(null, { status: 404 }))
    const entetes = new Headers(reponse.headers)
    entetes.set('Content-Security-Policy', SECURITE)
    return new Response(reponse.body, { status: reponse.status, headers: entetes })
  })
  installerMenu()
  installerDemandes()
  creerFenetre()
}

/**
 * La fenêtre s'ouvre à la taille de l'écran. macOS garde cette taille quand on quitte le plein écran : elle doit donc être la bonne dès le départ.
 * Ailleurs, la fenêtre est agrandie juste après, et cette taille est celle qu'elle prend si l'élève la réduit.
 */
function placeDeDepart(): Electron.Rectangle {
  const { x, y, width, height } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  if (process.env.TANGARA_TEST) return { x, y, width: 1360, height: 860 }
  if (process.platform === 'darwin') return { x, y, width, height }
  const [largeur, hauteur] = [Math.min(1360, Math.round(width * 0.85)), Math.min(860, Math.round(height * 0.85))]
  return { x: x + Math.round((width - largeur) / 2), y: y + Math.round((height - hauteur) / 2), width: largeur, height: hauteur }
}

function creerFenetre() {
  const nouvelle = new BrowserWindow({
    ...placeDeDepart(), minWidth: 800, minHeight: 420, show: false, title: 'Tangara Écarlate', backgroundColor: '#11191D',
    ...(process.platform === 'linux' ? { icon: join(INTERFACE, 'tangara.png') } : {}),
    webPreferences: { preload: join(__dirname, 'passerelle.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
  })
  fenetre = nouvelle
  let montree = false
  const montrer = () => {
    if (montree || nouvelle.isDestroyed()) return
    montree = true
    // Pendant les tests, la fenêtre ne prend pas le clavier de la personne qui travaille.
    if (process.env.TANGARA_TEST) nouvelle.showInactive()
    else {
      // Agrandie même si elle passe ensuite en plein écran : elle garde ainsi la taille de l'écran quand on le quitte.
      if (!pleinVoulu || process.platform !== 'darwin') nouvelle.maximize()
      nouvelle.show()
      nouvelle.webContents.focus()
    }
    // En mode simplifié, la page a déjà demandé le plein écran : une fenêtre cachée ne peut pas le prendre.
    appliquerPlein()
  }
  // La fenêtre attend que l'interface soit prête : une touche tapée trop tôt serait perdue. Jamais plus de trois secondes.
  montrerFenetre = montrer
  nouvelle.once('ready-to-show', () => setTimeout(montrer, 3000))
  const change = (actif: boolean) => {
    // macOS met une seconde à changer, et oublie ce qu'on lui demande pendant ce temps.
    if (pleinVoulu === !actif) return appliquerPlein()
    pleinVoulu = null
    nouvelle.webContents.send('pleinEcran', actif)
  }
  nouvelle.on('enter-full-screen', () => change(true))
  nouvelle.on('leave-full-screen', () => change(false))

  // Avant de fermer, l'interface enregistre. Si elle ne répond pas, on ferme quand même : tout est déjà gardé à chaque frappe.
  nouvelle.on('close', (evenement) => {
    evenement.preventDefault()
    nouvelle.webContents.send('fermeture')
    setTimeout(() => nouvelle.isDestroyed() || nouvelle.destroy(), ATTENTE_FERMETURE_MS)
  })
  nouvelle.on('closed', () => (fenetre = null))

  nouvelle.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  nouvelle.webContents.on('will-navigate', (evenement) => evenement.preventDefault())
  // Seul le micro est permis : la page ne le demande que si le programme de l'élève enregistre un son.
  nouvelle.webContents.session.setPermissionRequestHandler((_, permission, repondre, details) => {
    const micro = permission === 'media' && details.requestingUrl.startsWith(ADRESSE) && 'mediaTypes' in details && details.mediaTypes?.join() === 'audio'
    // macOS pose lui-même la question à l'élève la première fois.
    if (micro && process.platform === 'darwin' && !process.env.TANGARA_TEST) void systemPreferences.askForMediaAccess('microphone').then(repondre, () => repondre(false))
    else repondre(micro)
  })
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
    dialog.showErrorBox('Tangara Écarlate doit se fermer', 'Tes programmes sont enregistrés. Rouvre Tangara pour continuer.')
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
      { label: 'Tangara Écarlate', submenu: [{ role: 'about', label: 'À propos de Tangara Écarlate' }, { type: 'separator' }, { role: 'hide', label: 'Masquer Tangara Écarlate' }, { role: 'hideOthers', label: 'Masquer les autres' }, { type: 'separator' }, { role: 'quit', label: 'Quitter Tangara Écarlate' }] },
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
      session.ouverts.map(async ({ chemin: ecrit, brouillon, surDisque }) => {
        const chemin = await vraiChemin(ecrit)
        if (brouillon !== null) return [{ ...fiche(chemin), contenu: brouillon, surDisque, modifie: true }]
        return lireProgramme(chemin).then((contenu) => [{ ...fiche(chemin), contenu, surDisque: true, modifie: false }], () => [])
      }),
    )
    // Le dossier habituel n'est créé qu'au premier programme : son absence est normale.
    const voulu = session.dossier === dossierHabituel() ? null : session.dossier
    const dossierPerdu = voulu !== null && !(await estDossier(voulu))
    dossierChoisi = dossierPerdu ? null : voulu
    const lus = fichiers.flat()
    // Un même fichier ouvert deux fois : on garde celui qui a du texte non enregistré.
    const uniques = lus.filter((f, n) => !lus.some((g, m) => g.chemin === f.chemin && (g.modifie === f.modifie ? m < n : g.modifie)))
    if (session.actif) session.actif = await vraiChemin(session.actif)
    const reponse = { session, fichiers: uniques, demande, mac: process.platform === 'darwin', dossierPerdu, apresPanne }
    demande = null
    apresPanne = false
    return reponse
  })
  /** L'explorateur ne crée rien en dehors du dossier ouvert. */
  const dansLeDossier = (chemin: string) => {
    const ecart = relative(dossierOuvert(), chemin)
    if (ecart.split(sep)[0] === '..' || isAbsolute(ecart)) throw new Error('Cet endroit n\'est pas dans le dossier ouvert.')
    return chemin
  }
  repondre('explorer', async (deplies: string[]): Promise<Exploration> => {
    const chemin = dossierOuvert()
    // Le disque entier ou le dossier personnel : on ne lit que ce que l'élève déplie.
    const tresGrand = chemin === homedir() || chemin === parse(chemin).root
    const probleme = dossierChoisi && !(await estDossier(dossierChoisi)) ? 'Ce dossier n\'est plus là. Si c\'est une clé USB, rebranche-la.' : null
    return { racine: await explorerDossier(chemin, deplies, tresGrand ? 0 : undefined), probleme }
  })
  repondre('choisirDossier', async () => {
    const choix = await dialog.showOpenDialog(fenetre!, { title: 'Ouvrir un dossier', buttonLabel: 'Ouvrir', defaultPath: dossierOuvert(), properties: ['openDirectory', 'createDirectory'] })
    if (!choix.filePaths[0]) return false
    dossierChoisi = await vraiChemin(choix.filePaths[0])
    return true
  })
  repondre('choisirFichier', async (dossier: string | null, enregistrer: boolean) => {
    const depart = { defaultPath: dossier ?? dossierOuvert() }
    const chemin = enregistrer
      ? (await dialog.showSaveDialog(fenetre!, { title: 'Choisir où enregistrer', ...depart, properties: ['createDirectory', 'showOverwriteConfirmation'] })).filePath
      : (await dialog.showOpenDialog(fenetre!, { title: 'Choisir un fichier', buttonLabel: 'Choisir', ...depart, properties: ['openFile'] })).filePaths[0]
    return chemin ? decrireChoix(chemin, dossier) : null
  })
  repondre('creerDossier', (dans: string, nom: string) => essayer(() => creerDossier(dansLeDossier(dans), nom)))
  repondre('creerFichier', (dans: string, nom: string) => essayer(() => creerFichier(dansLeDossier(dans), nom)))
  repondre('proposer', async (dans: string, nom: string, pris: string[]) => fiche(await nomLibre(dansLeDossier(dans), nom, pris)))
  repondre('lire', (chemin: string) => essayer(async () => ({ contenu: await lireProgramme(chemin), ...fiche(await vraiChemin(chemin)) })))
  repondre('lireMedia', (chemin: string) => essayer(async () => ({ source: await (estVideo(chemin) ? adresseVideo(chemin) : lireMedia(chemin)), ...fiche(await vraiChemin(chemin)) })))
  repondre('images', (dossier: string) => imagesDuDossier(dossier))
  repondre('sons', (dossier: string) => sonsDuDossier(dossier))
  repondre('lireSon', (chemin: string) => essayer(() => lireSon(chemin)))
  repondre('enregistrerImage', (dossier: string, nom: string, adresse: string, remplacer: boolean) => essayer(() => enregistrerImage(dossier, nom, adresse, remplacer)))
  repondre('enregistrerSon', (dossier: string, nom: string, wav: Wav, remplacer: boolean) => essayer(() => enregistrerSon(dossier, nom, wav, remplacer)))
  repondre('trouverVideo', (dossier: string, nom: string) => essayer(() => trouverVideo(dossier, nom)))
  repondre('copierVideo', (dossier: string, nom: string, octets: Uint8Array) => essayer(() => copierVideo(dossier, nom, octets)))
  repondre('lireAutreProgramme', (dossier: string, nom: string) => essayer(() => lireAutreProgramme(dossier, nom)))
  repondre('lireArbre', (dossier: string, nom: string) => essayer(() => lireArbre(dossier, nom)))
  repondre('ecrireArbre', (dossier: string, nom: string, contenu: string, remplacer: boolean) => essayer(() => ecrireArbre(dossier, nom, contenu, remplacer)))
  repondre('enregistrer', (chemin: string, contenu: string, creer: boolean) => essayer(() => enregistrerProgramme(chemin, contenu, creer)))
  repondre('enregistrerSous', async (nom: string, contenu: string) => {
    const choix = await dialog.showSaveDialog(fenetre!, { title: 'Enregistrer sous', defaultPath: join(dossierOuvert(), nom), filters: FILTRE })
    if (!choix.filePath) return null
    const chemin = estProgramme(choix.filePath) ? choix.filePath : `${choix.filePath}.tgr`
    return essayer(async () => enregistrerProgramme(await vraiChemin(chemin), contenu, false))
  })
  repondre('choisirJar', async (nom: string) => {
    jarChoisi = null
    const titre = nom.replace(/\.tgr$/i, '')
    const choix = await dialog.showSaveDialog(fenetre!, { title: 'Exporter en .jar', buttonLabel: 'Exporter', defaultPath: join(dossierOuvert(), `${titre}.jar`), filters: [{ name: 'Application Java', extensions: ['jar'] }] })
    if (!choix.filePath) return null
    const complet = /\.jar$/i.test(choix.filePath)
    const chemin = complet ? choix.filePath : `${choix.filePath}.jar`
    return essayer(async () => {
      // Le système n'a demandé s'il faut remplacer que pour le nom exact choisi.
      if (!complet && existsSync(chemin)) throw new Error('Un fichier porte déjà ce nom. Choisis-en un autre.')
      jarChoisi = { chemin, titre }
      return null
    })
  })
  repondre('videosDemandees', async (dossier: string, contenu: string) => videosDemandees(dossier, (await programmesPourJar(dossier, contenu)).textes))
  repondre('exporter', (contenu: string, dossier: string, videos: VideoPourJar[], laissees: string[]) => essayer(async () => {
    if (!jarChoisi) throw new Error('Choisis d\'abord où ranger le .jar.')
    const { chemin, titre } = jarChoisi
    jarChoisi = null
    const { textes, entrees } = await programmesPourJar(dossier, contenu)
    await ecrireSurement(chemin, contenuDuJar(await readFile(join(__dirname, 'lecteur.jar')), titre, contenu, [...entrees, ...(await imagesPourJar(dossier, textes)), ...(await sonsPourJar(dossier, textes)), ...(await arbresPourJar(dossier, textes)), ...videosEnEntrees(videos, laissees)]))
    return { ...fiche(chemin), laisses: await sonsLaisses(dossier, textes) }
  }))
  repondre('renommer', (chemin: string, nom: string, surDisque: boolean) => essayer(() => renommerProgramme(chemin, nom, surDisque)))
  repondre('copier', (texte: string) => clipboard.writeText(String(texte)))
  repondre('montrerDossier', async () => {
    if (!dossierChoisi) mkdirSync(dossierHabituel(), { recursive: true })
    await shell.openPath(dossierOuvert())
  })
  repondre('garderSession', (session: unknown) => ecrireSession(cheminSession(), session))
  repondre('pleinEcran', (actif: boolean) => {
    if (!fenetre) return
    pleinVoulu = fenetre.isFullScreen() === actif ? null : actif
    appliquerPlein()
  })
  repondre('pret', () => montrerFenetre())
  repondre('quitter', () => fenetre?.close())
  repondre('fermeturePrete', () => fenetre?.destroy())
}
