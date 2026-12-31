import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, net, protocol, screen, session, shell, systemPreferences } from 'electron'
import { mkdirSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, normalize, parse, relative, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { enregistrerImage, imagesDuDossier, imagesPourJar } from './images'
import { chercherDansProgrammes, lireAutreProgramme, programmesPourJar } from './programmes'
import { adresseVideo, copierVideo, servirVideo, trouverVideo, videoPermise, videosDemandees, videosEnEntrees } from './videos'
import { estVideo, type VideoPourJar } from './pont'
import { arbresPourJar, ecrireArbre, lireArbre } from './arbres'
import { decrireChoix } from './choix'
import { choisirOuEcrire, systemeDemande } from './remplacer'
import { MENUS } from './menus'
import { contenuDuJar } from './jar'
import { creerDossier, creerFichier, deplacerFichier, ecrireSession, ecrireSurement, enregistrerProgramme, estDans, estDossier, explorerDossier, fiche, lireMedia, lireProgramme, lieuPour, lireSession, lireSon, messagePourEleve, nomLibre, programmeDemande, renommerProgramme, vraiChemin } from './fichiers'
import type { Demarrage, Exploration, Reponse } from './pont'
import { enregistrerSon, sonsDuDossier, sonsLaisses, sonsPourJar } from './sons'
import { REGLAGES_DEPART, ZOOMS } from './reglages'
import type { Wav } from './wav'

const ADRESSE = 'tangara://app/'
const INTERFACE = join(__dirname, '..', 'interface')
const SECURITE = "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' data:; font-src 'self' data:; connect-src 'self'"
/** La barre de titre est dessinée par la page. Seuls les boutons de la fenêtre viennent de l'ordinateur. Couleurs de style.css. */
const HAUTEUR_TITRE = 38
/** Sans zoom. */
const PLUS_PETITE = { width: 800, height: 420 }
const BOUTONS_MAC = { x: 13, y: 12 }
const COULEURS = { sombre: { color: '#191B1D', symbolColor: '#C6CBCF' }, clair: { color: '#EFF2F4', symbolColor: '#2E3438' } }
const ATTENTE_FERMETURE_MS = 3000
const DELAI_BLOCAGE_MS = 10_000
const FILTRE = [{ name: 'Programmes Tangara', extensions: ['tgr'] }]

// Les tests utilisent leurs propres dossiers, pour ne jamais toucher aux programmes de la personne.
// Toujours le même dossier, même si le nom du logiciel change : l'élève y retrouve ses réglages.
app.setPath('userData', process.env.TANGARA_DONNEES ?? join(app.getPath('appData'), 'Tangara'))
const dossierHabituel = () => process.env.TANGARA_DOSSIER ?? join(app.getPath('documents'), 'Tangara')
const cheminSession = () => join(app.getPath('userData'), 'session.json')

let fenetre: BrowserWindow | null = null
let demande: string | null = programmeDemande(process.argv.slice(1), process.cwd()) ?? null
let pannes: number[] = []
let apresPanne = false
let montrerFenetre = () => {}
/** Dossier ouvert dans l'explorateur, s'il n'est pas le dossier habituel. */
let dossierChoisi: string | null = null
/** L'endroit que l'élève vient de choisir pour son .jar : la page ne peut pas en donner un autre. */
let jarChoisi: { chemin: string; titre: string } | null = null
const dossierOuvert = () => dossierChoisi ?? dossierHabituel()
/** Le disque entier ou le dossier personnel. */
const tresGrand = (dossier: string) => dossier === homedir() || dossier === parse(dossier).root

/** Le dossier ouvert est le projet : un programme rangé dedans voit les images et les sons de tout ce dossier. */
function projetDe(dossier: string): string {
  const ouvert = dossierOuvert()
  return typeof dossier === 'string' && estDans(ouvert, dossier) && !tresGrand(ouvert) ? ouvert : dossier
}

protocol.registerSchemesAsPrivileged([{ scheme: 'tangara', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

if (!app.requestSingleInstanceLock()) app.quit()
else {
  app.on('second-instance', (_, args, lieu) => ouvrirDepuisLOrdinateur(programmeDemande(args, lieu)))
  app.on('open-file', (evenement, chemin) => {
    evenement.preventDefault()
    ouvrirDepuisLOrdinateur(chemin)
  })
  app.on('window-all-closed', () => app.quit())
  void app.whenReady().then(demarrer)
}

function demarrer() {
  // Sans cela, Chromium demande un dictionnaire à Google à chaque ouverture, même quand rien n'est vérifié. Sans effet sur Mac, qui a le sien.
  session.defaultSession.setSpellCheckerLanguages([])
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
 * La fenêtre s'ouvre à la taille de l'écran. Sur Mac, elle doit l'avoir dès le départ : c'est la taille qu'elle reprend en sortant du plein écran du système.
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
    ...placeDeDepart(), minWidth: PLUS_PETITE.width, minHeight: PLUS_PETITE.height, show: false, title: 'Tangara Écarlate', backgroundColor: COULEURS.sombre.color,
    titleBarStyle: 'hidden', titleBarOverlay: { ...COULEURS.sombre, height: HAUTEUR_TITRE }, ...(process.platform === 'darwin' ? { trafficLightPosition: BOUTONS_MAC } : {}),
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
      nouvelle.maximize()
      nouvelle.show()
      nouvelle.webContents.focus()
    }
  }
  // La fenêtre attend que l'interface soit prête : une touche tapée trop tôt serait perdue. Jamais plus de trois secondes.
  montrerFenetre = montrer
  nouvelle.once('ready-to-show', () => setTimeout(montrer, 3000))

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

/** Les boutons de la fenêtre suivent le thème et le zoom choisis dans Tangara, pas ceux de l'ordinateur. */
function habiller(theme: keyof typeof COULEURS, zoom: number) {
  nativeTheme.themeSource = theme === 'clair' ? 'light' : 'dark'
  fenetre?.setBackgroundColor(COULEURS[theme].color)
  if (process.platform !== 'darwin') fenetre?.setTitleBarOverlay({ ...COULEURS[theme], height: Math.round(HAUTEUR_TITRE * zoom) })
  // Les boutons du Mac gardent leur taille : ils restent au milieu de la barre.
  else fenetre?.setWindowButtonPosition({ ...BOUTONS_MAC, y: BOUTONS_MAC.y + Math.round((HAUTEUR_TITRE * (zoom - 1)) / 2) })
  zoomer(zoom)
}

/** La fenêtre la plus petite grandit avec la page, sans dépasser l'écran. */
function zoomer(zoom: number) {
  if (!fenetre) return
  fenetre.webContents.setZoomFactor(zoom)
  const { workArea } = screen.getDisplayMatching(fenetre.getBounds())
  fenetre.setMinimumSize(Math.min(workArea.width, Math.round(PLUS_PETITE.width * zoom)), Math.min(workArea.height, Math.round(PLUS_PETITE.height * zoom)))
}

function ouvrirDepuisLOrdinateur(chemin: string | undefined) {
  if (fenetre) {
    if (fenetre.isMinimized()) fenetre.restore()
    fenetre.focus()
    if (chemin) fenetre.webContents.send('fichier', chemin)
  } else if (chemin) demande = chemin
}

/** Sur Mac, les menus sont en haut de l'écran : la page fait ce qu'ils demandent. Ailleurs, ils sont dans la page. */
function installerMenu() {
  if (process.platform !== 'darwin') return Menu.setApplicationMenu(null)
  const [fichier, edition, ...autres] = MENUS.map(({ nom, lignes }): Electron.MenuItemConstructorOptions => ({
    label: nom,
    submenu: lignes.map((l) => l ? { id: l.cle, label: l.nom, ...(l.touche ? { accelerator: l.toucheMac ?? l.touche } : {}), click: () => fenetre?.webContents.send('menu', l.cle) } : { type: 'separator' as const }),
  }))
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { label: 'Tangara Écarlate', submenu: [{ role: 'about', label: 'À propos de Tangara Écarlate' }, { type: 'separator' }, { role: 'hide', label: 'Masquer Tangara Écarlate' }, { role: 'hideOthers', label: 'Masquer les autres' }, { type: 'separator' }, { role: 'quit', label: 'Quitter Tangara Écarlate' }] },
      fichier!,
      { label: 'Édition', submenu: [{ role: 'undo', label: 'Annuler' }, { role: 'redo', label: 'Rétablir' }, { type: 'separator' }, { role: 'cut', label: 'Couper' }, { role: 'copy', label: 'Copier' }, { role: 'paste', label: 'Coller' }, { role: 'selectAll', label: 'Tout sélectionner' }, { type: 'separator' }, ...(edition!.submenu as Electron.MenuItemConstructorOptions[])] },
      ...autres.slice(0, -1),
      { label: 'Fenêtre', submenu: [{ role: 'minimize', label: 'Réduire' }, { role: 'zoom', label: 'Agrandir' }] },
      ...autres.slice(-1),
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

  /** La fenêtre du système pour choisir où écrire, puis la question de Tangara quand le système ne l'a pas posée. */
  const ouEcrire = (depart: string, fin: string | null, options: Electron.SaveDialogOptions) =>
    choisirOuEcrire(depart, fin, {
      systemeDemande,
      choisir: async (defaultPath) => (await dialog.showSaveDialog(fenetre!, { ...options, defaultPath, properties: ['createDirectory'] })).filePath,
      confirmer: async (nom) => (await dialog.showMessageBox(fenetre!, {
        type: 'warning', title: 'Tangara Écarlate', message: `« ${nom} » existe déjà.`, detail: 'Si tu le remplaces, ce qu\'il contient sera perdu.',
        buttons: ['Choisir un autre nom', 'Remplacer'], defaultId: 0, cancelId: 0, noLink: true,
      })).response === 1,
    })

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
    // Avant le premier dessin, pour que la page ne change pas de taille sous les yeux de l'élève. Toujours, même à 100 % :
    // Chromium garde le dernier zoom de son côté, et rendrait celui d'une ancienne version de Tangara.
    zoomer(session.reglages.zoom / 100)
    const reponse = { session, fichiers: uniques, demande, mac: process.platform === 'darwin', dossierPerdu, apresPanne }
    demande = null
    apresPanne = false
    return reponse
  })
  /** L'explorateur ne crée rien en dehors du dossier ouvert. */
  const dansLeDossier = (chemin: string) => {
    if (!estDans(dossierOuvert(), chemin)) throw new Error('Cet endroit n\'est pas dans le dossier ouvert.')
    return chemin
  }
  repondre('explorer', async (deplies: string[]): Promise<Exploration> => {
    const chemin = dossierOuvert()
    // Le disque entier ou le dossier personnel : on ne lit que ce que l'élève déplie.
    const seulementDeplies = tresGrand(chemin)
    const probleme = dossierChoisi && !(await estDossier(dossierChoisi)) ? 'Ce dossier n\'est plus là. Si c\'est une clé USB, rebranche-la.' : null
    return { racine: await explorerDossier(chemin, deplies, seulementDeplies ? 0 : undefined), probleme }
  })
  repondre('choisirDossier', async () => {
    const choix = await dialog.showOpenDialog(fenetre!, { title: 'Ouvrir un dossier', buttonLabel: 'Ouvrir', defaultPath: dossierOuvert(), properties: ['openDirectory', 'createDirectory'] })
    if (!choix.filePaths[0]) return false
    dossierChoisi = await vraiChemin(choix.filePaths[0])
    return true
  })
  repondre('choisirFichier', async (dossier: string | null, enregistrer: boolean) => {
    const defaultPath = dossier ?? dossierOuvert()
    const chemin = enregistrer
      ? await ouEcrire(defaultPath, null, { title: 'Choisir où enregistrer' })
      : (await dialog.showOpenDialog(fenetre!, { title: 'Choisir un fichier', buttonLabel: 'Choisir', defaultPath, properties: ['openFile'] })).filePaths[0]
    return chemin ? decrireChoix(chemin, dossier) : null
  })
  repondre('creerDossier', (dans: string, nom: string) => essayer(() => creerDossier(dansLeDossier(dans), nom)))
  repondre('creerFichier', (dans: string, nom: string) => essayer(() => creerFichier(dansLeDossier(dans), nom)))
  repondre('proposer', async (dans: string, nom: string, pris: string[]) => fiche(await nomLibre(dansLeDossier(dans), nom, pris)))
  repondre('lire', (chemin: string) => essayer(async () => ({ contenu: await lireProgramme(chemin), ...fiche(await vraiChemin(chemin)) })))
  repondre('lireMedia', (chemin: string) => essayer(async () => ({ source: await (estVideo(chemin) ? adresseVideo(chemin) : lireMedia(chemin)), ...fiche(await vraiChemin(chemin)) })))
  repondre('images', (dossier: string) => imagesDuDossier(dossier, projetDe(dossier)))
  repondre('sons', (dossier: string) => sonsDuDossier(dossier, projetDe(dossier)))
  repondre('nommer', (dossier: string, chemin: string) => {
    const depuis = estDans(dossier, chemin) ? dossier : projetDe(dossier)
    return estDans(depuis, chemin) ? relative(depuis, chemin).replaceAll('\\', '/') : null
  })
  repondre('lireSon', (chemin: string) => essayer(() => lireSon(chemin)))
  repondre('enregistrerImage', (dossier: string, nom: string, adresse: string, remplacer: boolean) => essayer(async () => enregistrerImage(...(await lieuPour(dossier, nom, projetDe(dossier))), adresse, remplacer)))
  repondre('enregistrerSon', (dossier: string, nom: string, wav: Wav, remplacer: boolean) => essayer(async () => enregistrerSon(...(await lieuPour(dossier, nom, projetDe(dossier))), wav, remplacer)))
  repondre('trouverVideo', (dossier: string, nom: string) => essayer(() => trouverVideo(dossier, nom, projetDe(dossier))))
  repondre('copierVideo', (dossier: string, nom: string, octets: Uint8Array) => essayer(() => copierVideo(dossier, nom, octets)))
  repondre('lireAutreProgramme', (dossier: string, nom: string) => essayer(() => lireAutreProgramme(dossier, nom, projetDe(dossier))))
  repondre('lireArbre', (dossier: string, nom: string) => essayer(() => lireArbre(dossier, nom, projetDe(dossier))))
  repondre('ecrireArbre', (dossier: string, nom: string, contenu: string, remplacer: boolean) => essayer(async () => ecrireArbre(...(await lieuPour(dossier, nom, projetDe(dossier))), contenu, remplacer)))
  repondre('enregistrer', (chemin: string, contenu: string, creer: boolean) => essayer(() => enregistrerProgramme(chemin, contenu, creer)))
  repondre('enregistrerSous', async (dossier: string, nom: string, contenu: string) => {
    const chemin = await ouEcrire(join(dossier, nom), '.tgr', { title: 'Enregistrer sous', filters: FILTRE })
    return chemin && essayer(async () => enregistrerProgramme(await vraiChemin(chemin), contenu, false))
  })
  repondre('choisirJar', async (dossier: string, nom: string) => {
    jarChoisi = null
    const titre = nom.replace(/\.tgr$/i, '')
    const chemin = await ouEcrire(join(dossier, `${titre}.jar`), '.jar', { title: 'Exporter en .jar', buttonLabel: 'Exporter', filters: [{ name: 'Application Java', extensions: ['jar'] }] })
    if (!chemin) return false
    jarChoisi = { chemin, titre }
    return true
  })
  repondre('videosDemandees', async (dossier: string, contenu: string) => videosDemandees(dossier, (await programmesPourJar(dossier, contenu, projetDe(dossier))).textes, projetDe(dossier)))
  repondre('exporter', (contenu: string, dossier: string, videos: VideoPourJar[], laissees: string[]) => essayer(async () => {
    if (!jarChoisi) throw new Error('Choisis d\'abord où ranger le .jar.')
    const { chemin, titre } = jarChoisi
    jarChoisi = null
    const projet = projetDe(dossier)
    const { textes, entrees } = await programmesPourJar(dossier, contenu, projet)
    await ecrireSurement(chemin, contenuDuJar(await readFile(join(__dirname, 'lecteur.jar')), titre, contenu, [...entrees, ...(await imagesPourJar(dossier, textes, projet)), ...(await sonsPourJar(dossier, textes, projet)), ...(await arbresPourJar(dossier, textes, projet)), ...videosEnEntrees(videos, laissees)]))
    return { ...fiche(chemin), laisses: await sonsLaisses(dossier, textes, projet) }
  }))
  repondre('renommer', (chemin: string, nom: string, surDisque: boolean) => essayer(() => renommerProgramme(chemin, nom, surDisque)))
  repondre('chercher', (texte: string, ouverts: string[]) => (tresGrand(dossierOuvert()) ? null : chercherDansProgrammes(dossierOuvert(), texte, ouverts)))
  repondre('deplacer', (chemin: string, dans: string) => essayer(() => deplacerFichier(dansLeDossier(chemin), dansLeDossier(dans))))
  repondre('copier', (texte: string) => clipboard.writeText(String(texte)))
  repondre('montrerDossier', async () => {
    if (!dossierChoisi) mkdirSync(dossierHabituel(), { recursive: true })
    await shell.openPath(dossierOuvert())
  })
  repondre('garderSession', (session: unknown) => ecrireSession(cheminSession(), session))
  repondre('habiller', (theme: unknown, zoom: unknown) => habiller(theme === 'clair' ? 'clair' : 'sombre', (ZOOMS.find((z) => z === zoom) ?? REGLAGES_DEPART.zoom) / 100))
  repondre('pret', () => montrerFenetre())
  repondre('quitter', () => fenetre?.close())
  repondre('fermeturePrete', () => fenetre?.destroy())
}
