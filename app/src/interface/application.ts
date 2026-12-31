import { ficheParNom, type PageAide } from '../aide/fiches'
import { IMAGES_DEMO } from '../aide/images'
import { EXEMPLES } from './exemples'
import { SONS_DEMO } from '../aide/sons'
import { VIDEOS_DEMO } from '../aide/videos'
import { convertirVideo, mesurerVideo } from './video'
import { analyser, sansAccents } from '../langage'
import { remettreEnRetrait } from '../langage/retrait'
import { versErreurAffichee } from '../moteur/moteur'
import { SON_MAX_MO, type Dessin, type DessinAEnregistrer, type Dialogue, type ErreurAffichee, type EtatMoteur, type FichierImage, type FichierSon, type MessageConsole, type ReponseArbre, type ReponseProgramme, type ReponseVideo, type FenetreOuverte, type Annonce, type Demande, type DemandeArbre, type Geste, type SonAEnregistrer } from '../moteur/protocole'
import { Demo } from './demo'
import { dessinEnImage, resumerImage } from './feuille'
import { enImage, photographier } from './photo'
import { ajouter, creerEntree, debutDeLigne, rajeunir, suivreLigne, vieillir, type Entree } from './journal'
import { ajoutCadre, aUnCadre, ecrirePlacement, placements, planifier } from './placement'
import { lireSonFourni, Sono } from './sono'
import { lignesAvec, type LigneTrouvee } from '../principal/chercher'
import { estImage, estSon, estVideo, FILM_MAX_S, type VideoPourJar, type Dossier, type Fiche, type Fichier, type Media, type Mode, type Pont, type ProgrammeTrouve, type Reponse, type Session } from '../principal/pont'
import { REGLAGES_DEPART, type Reglages } from '../principal/reglages'
import type { Wav } from '../principal/wav'

export const BIENVENUE = 'Bienvenue'
/** Une fiche s'ouvre dans un onglet dont l'adresse est ce mot suivi de son nom. */
export const FICHE = 'fiche:'
/** Adresse de l'onglet des réglages. */
export const REGLAGES = 'reglages:'
const ATTENTE_ENREGISTREMENT_MS = 700
const ATTENTE_MAXIMUM_MS = 3000
const ATTENTE_NOUVEL_ESSAI_MS = 5000

/** Place d'un objet à l'écran, et sa taille pour un Cadre. */
export interface Place {
  x: number
  y: number
  largeur: number
  hauteur: number
}

export type Panneau = 'programmes' | 'recherche' | 'objets' | 'historique' | 'aide'
/** Les colonnes dont la largeur se règle. */
export type Colonne = 'cote' | 'ecran'
export type Enregistrement = 'enregistre' | 'attente' | 'echec'

export interface Programme extends Fiche {
  /** Reste le même quand le programme change de nom. */
  id: number
  contenu: string
  /** Faux tant que le fichier n'a pas été créé. Un programme vide n'encombre pas le dossier. */
  surDisque: boolean
  enregistrement: Enregistrement
  heure: string | null
  message: string | null
}

export interface Etat {
  pret: boolean
  mac: boolean
  reglages: Reglages
  panneau: Panneau | null
  mode: Mode
  /** Largeurs choisies en tirant le bord d'une colonne, en pixels. */
  largeurCote: number | null
  largeurEcran: number | null
  /** En mode avancé, l'écran peut n'être plus qu'un logo à droite. */
  ecranRange: boolean
  /** Colonne qui va se fermer si l'élève lâche la souris. */
  ferme: Colonne | null
  programmes: Record<string, Programme>
  /** Images ouvertes dans un onglet, seulement pour les regarder. */
  images: Record<string, Media>
  onglets: string[]
  actif: string | null
  /** Le dossier ouvert dans l'explorateur, et tout ce qu'il contient. */
  racine: Dossier | null
  problemeDossier: string | null
  deplies: string[]
  /** Dossier choisi dans l'explorateur : les nouveaux fichiers y vont. */
  cible: string | null
  /** Nom en cours d'écriture dans l'explorateur. */
  saisie: { genre: 'fichier' | 'dossier'; dans: string } | null
  /** Tous les fichiers du dossier ouvert, sans les dossiers. */
  liste: Fiche[]
  recents: string[]
  reprise: string | null
  marche: EtatMoteur
  ligne: number | null
  erreur: (ErreurAffichee & { chemin: string }) | null
  dit: string
  scene: Dessin[]
  /** Les fenêtres ouvertes par le programme. La dernière est devant. */
  fenetres: FenetreOuverte[]
  /** Mode construction : l'élève place les objets à la souris pendant que le programme attend. */
  construction: boolean
  /** Objet choisi en mode construction, ou point de l'écran dont on lit les coordonnées. */
  choisi: number | null
  point: { x: number; y: number } | null
  /** Ce que le programme écrit, ses avertissements et ses erreurs. Vidé à chaque exécution. */
  console: Entree[]
  /** Titre choisi par le programme avec tangara.définirTitre. */
  titre: string | null
  /** La petite fenêtre qui attend une réponse. */
  dialogue: Dialogue | null
  /** Vrai si le programme écoute le clavier. */
  clavier: boolean
  /** Les commandes essayées, et ce qu'elles ont donné. */
  commandes: Entree[]
  /** Texte en cours d'écriture dans la ligne de commande. */
  commande: string
  bas: 'console' | 'commandes'
  /** Vrai si la console a reçu quelque chose pendant qu'on regardait les commandes. */
  nouveau: boolean
  filtre: 'tout' | 'erreur' | 'avertissement'
  cherche: string
  /** Lignes ouvertes ou repliées par l'élève. */
  plis: Record<number, boolean>
  /** Hauteur choisie en tirant le bord du haut, en pixels. */
  hauteurBas: number | null
  /** Le panneau du bas est réduit à ses onglets, ou agrandi. */
  tailleBas: 'normal' | 'replie' | 'grand'
  recherche: null | 'tout' | 'programmes'
  renommage: string | null
  /** L'élève veut exporter un programme qui n'a pas de Cadre. */
  cadreManquant: boolean
  /** La recherche dans tous les programmes. `vise` change quand son champ doit prendre le clavier. */
  partout: { texte: string; trouves: ProgrammeTrouve[]; partiel: boolean; vise: number }
  avis: Avis | null
  /** Ligne et colonne du curseur dans le programme affiché. */
  curseur: [ligne: number, colonne: number]
  /** Un son dure depuis un moment, même si le programme est fini. */
  joue: boolean
  micro: boolean
  etapesFaites: number[]
}

/** Un message en bas à droite. Il reste jusqu'à ce que l'élève le ferme, ou qu'un autre le remplace. */
export interface Avis {
  genre: 'info' | 'fait' | 'attention'
  titre: string
  texte: string
  /** De 0 à 1, pour un travail qui dure. */
  avance?: number
}

export interface Modification {
  debut: number
  fin: number
  texte: string
}

/** Ce que l'application attend de l'éditeur de code. */
export interface Editeur {
  /** `surPlace` : le curseur reste où il est. */
  modifier(chemin: string, modifications: Modification[], surPlace?: boolean): void
  remplacer(chemin: string, contenu: string): void
  /** Garde les lettres tapées jusqu'à « viser » : l'élève n'attend pas que l'éditeur soit prêt. */
  retenir(): void
  /** Met le curseur dans le code dès qu'il est affiché, puis y écrit les lettres retenues. */
  viser(): void
  /** Met le curseur au début de cette ligne, ou choisit ces lettres de la ligne. */
  montrerLigne(chemin: string, ligne: number, lettres?: { debut: number; fin: number }): void
  /** Ouvre la barre pour chercher, ou pour remplacer. */
  chercher(remplacer: boolean): void
  nePlusViser(): void
}

export interface Moteur {
  demander(demande: Demande): void
  arreter(): void
  fermer(): void
}
export type CreerMoteur = (recevoir: (annonce: Annonce) => void, perdu: (seul: boolean) => void) => Moteur

const DEPART: Etat = {
  pret: false, mac: false, reglages: REGLAGES_DEPART, panneau: 'programmes', mode: 'avance', largeurCote: null, largeurEcran: null, ecranRange: false, ferme: null, programmes: {}, images: {}, onglets: [], actif: null, racine: null, problemeDossier: null, deplies: [], cible: null, saisie: null, liste: [], recents: [],
  reprise: null, marche: 'repos', ligne: null, erreur: null, dit: 'Prêt', scene: [], fenetres: [], dialogue: null, clavier: false, titre: null, construction: false, choisi: null, point: null, console: [], commandes: [], commande: '', bas: 'commandes', nouveau: false, filtre: 'tout', cherche: '', plis: {}, hauteurBas: null, tailleBas: 'normal',
  partout: { texte: '', trouves: [], partiel: false, vise: 0 }, recherche: null, renommage: null, cadreManquant: false, avis: null, curseur: [1, 1], joue: false, micro: false, etapesFaites: [],
}

/** Un nom facile à lire pour l'objet qui montre ce fichier, et pas encore utilisé. */
export function nomDeVariable(fichier: string, programme: string): string {
  let nom = fichier.replace(/\.[^.]*$/, '').normalize().replace(/[^\p{L}\d]+(.)?/gu, (_, lettre?: string) => lettre?.toUpperCase() ?? '')
  nom = nom.charAt(0).toLowerCase() + nom.slice(1)
  try {
    analyser(`${nom} = 1;`)
  } catch {
    // Un nombre, ou un mot comme « for ».
    nom = 'image'
  }
  const mots = new Set(programme.normalize().split(/[^\p{L}\d_]+/u))
  let libre = nom
  for (let n = 2; mots.has(libre); n++) libre = `${nom}${n}`
  return libre
}

/** Le contenu d'un fichier fourni avec Tangara, dans une adresse « data: ». */
async function enAdresse(source: string): Promise<string> {
  // Une petite image est déjà écrite dans la page.
  if (source.startsWith('data:')) return source
  const contenu = await (await fetch(source)).blob()
  return new Promise((suite, echec) => {
    const lecteur = new FileReader()
    lecteur.onload = () => suite(lecteur.result as string)
    lecteur.onerror = () => echec(lecteur.error)
    lecteur.readAsDataURL(contenu)
  })
}

/** « 2 + 3 » montre une valeur dans Commandes, mais ne serait qu'une erreur dans un programme. */
function peutServir(commande: string): boolean {
  try {
    analyser(commande, { pointVirguleFinalFacultatif: true })
    return true
  } catch {
    return false
  }
}

/**
 * Tout ce que Tangara sait faire, sans une ligne d'affichage.
 * Les composants lisent `etat` et appellent les méthodes ; les tests aussi.
 */
export class Application {
  etat: Etat = DEPART
  editeur: Editeur | null = null
  private readonly abonnes = new Set<() => void>()
  private readonly minuteries = new Map<string, { calme: ReturnType<typeof setTimeout>; limite: ReturnType<typeof setTimeout> }>()
  private readonly ecritures = new Map<string, Promise<void>>()
  private minuterieSession: ReturnType<typeof setTimeout> | undefined
  private compteur = 0
  private creation = false
  private programmeLance = 0
  private cheminLance: string | null = null
  /** Dossier où le programme lancé trouve ses images. */
  private dossierLance: string | null = null
  private readonly images = new Map<string, Promise<HTMLImageElement>>()
  /** Le programme dont l'écran montre les objets, même pendant qu'on lit une fiche ou qu'on regarde une image. */
  private ecranDe: string | null = null
  /** Démos modifiées par l'élève, gardées tant que leur onglet est ouvert. */
  private readonly demos = new Map<string, string>()
  /** Le programme dont la console montre les messages. */
  private cheminConsole: string | null = null
  /** Vrai tant que ce programme n'a pas changé depuis qu'il a été lancé. */
  private intact = false
  /** Le programme tel qu'il a été exécuté. */
  private contenuLance = ''
  /** Où sont maintenant les lignes du programme exécuté : la réponse sert à toutes les lignes de la console. */
  private suivi: { base: string; contenu: string; places: Map<number, number | null> } | null = null
  /** Le programme que la première commande est en train de créer. */
  private premier: Promise<void> | null = null
  private enRetouche = false
  private dernierPanneau: Panneau = 'programmes'
  /** Nom de l'objet à choisir dès qu'il apparaît à l'écran. */
  private aChoisir: string | null = null
  private dernierPlacement = 0
  /** Taille du panneau du bas avant le mode construction, qui le replie. */
  private tailleAvant: Etat['tailleBas'] = 'normal'
  /** Ce que le mode construction a écrit dans le programme pendant qu'il tourne : ses lignes ont bougé. */
  private retouches: { debut: number; fin: number; longueur: number; ligne: number; lignes: number }[] = []
  /** Vrai quand le moteur ne fait que vider l'écran : « Programme terminé » n'aurait pas de sens. */
  private silencieux = false
  private readonly pont: Pont
  private readonly moteur: Moteur
  private readonly sono: Sono
  /** Ce qu'on entend, et si le micro est ouvert : pour le programme, et pour la démo d'une fiche. */
  private readonly bruits = new Map<Sono, { moteur: Moteur; joue: boolean; film: boolean; micro: boolean }>()
  private readonly creerMoteur: CreerMoteur

  constructor(pont: Pont, creerMoteur: CreerMoteur) {
    this.pont = pont
    this.creerMoteur = creerMoteur
    const { moteur, sono } = this.creerSonore((annonce) => this.recevoir(annonce), (seul) => this.moteurPerdu(seul), (texte) => this.noter([{ genre: 'erreur', texte }]))
    this.moteur = moteur
    this.sono = sono
  }

  // ----- État -----

  abonner = (suite: () => void) => {
    this.abonnes.add(suite)
    return () => void this.abonnes.delete(suite)
  }

  changer(changement: Partial<Etat>) {
    this.etat = { ...this.etat, ...changement }
    for (const suite of this.abonnes) suite()
  }

  private changerProgramme(chemin: string, changement: Partial<Programme>) {
    const programme = this.etat.programmes[chemin]
    if (programme) this.changer({ programmes: { ...this.etat.programmes, [chemin]: { ...programme, ...changement } } })
  }

  get programmeActif(): Programme | null {
    return (this.etat.actif && this.etat.programmes[this.etat.actif]) || null
  }

  get ficheActive(): PageAide | null {
    return ficheDe(this.etat.actif) ?? null
  }

  /** Le nom écrit sur un onglet. */
  nomDe(chemin: string): string {
    if (chemin === REGLAGES) return 'Réglages'
    return (this.etat.programmes[chemin] ?? this.etat.images[chemin] ?? ficheDe(chemin))?.nom ?? BIENVENUE
  }

  // ----- Démarrage et fermeture -----

  async demarrer() {
    const { session, fichiers, demande, mac, dossierPerdu, apresPanne } = await this.pont.demarrer()
    this.pont.surFichier((chemin) => void this.ouvrir(chemin))
    this.pont.surFermeture(() => this.quitterFenetre())

    // Un texte jamais écrit sur le disque est toujours rendu, même si l'élève préfère la page de démarrage.
    const rouverts = fichiers.filter((f) => session.reglages.rouvrir || apresPanne || f.modifie)
    const programmes = Object.fromEntries(rouverts.map((f) => [f.chemin, this.programmeOuvert(f, f.surDisque, f.modifie ? 'attente' : 'enregistre')]))
    const onglets = rouverts.map((f) => f.chemin)
    const actif = onglets.includes(session.actif ?? '') ? session.actif! : (onglets[0] ?? BIENVENUE)
    const { depart } = session.reglages
    const mode = depart === 'dernier' ? session.disposition.mode : depart
    for (const sono of this.bruits.keys()) sono.reglerForce(session.reglages.volume / 100)
    this.changer({
      pret: true, mac, mode, reglages: session.reglages, largeurCote: session.disposition.cote, largeurEcran: session.disposition.ecran, ecranRange: session.disposition.range, programmes, onglets: onglets.length ? onglets : [BIENVENUE], actif, recents: session.recents, etapesFaites: session.etapesFaites,
      reprise: onglets.length && !demande && mode === 'avance' ? actif : null, deplies: session.deplies,
      avis: apresPanne ? { genre: 'attention', titre: 'Tangara s\'est relancé', texte: 'Il a eu un problème. Ton travail est là.' }
        : dossierPerdu ? { genre: 'attention', titre: 'Dossier introuvable', texte: 'Le dossier de la dernière fois n\'est plus là. Tangara a ouvert ton dossier habituel.' } : null,
    })
    for (const f of rouverts) if (f.modifie) this.prevoirEnregistrement(f.chemin)
    await this.actualiserListe()
    if (this.programmeActif) this.reveler(this.programmeActif.dossier)
    if (demande) await this.ouvrir(demande)
    // Note aussi la date : le mode choisi est oublié quand Tangara n'a pas servi pendant longtemps.
    this.prevoirSession()
  }

  /** Sur Mac, les menus sont en haut de l'écran : voir actions.ts. */
  ecouterMenus(suite: (cle: string) => void) {
    this.pont.surMenu(suite)
  }

  /** Les boutons de la fenêtre viennent de l'ordinateur : ils doivent connaître le thème et le zoom. */
  habiller(theme: Reglages['theme'], zoom: Reglages['zoom']) {
    this.pont.habiller(theme, zoom)
  }

  /** Appelé quand tout est affiché. */
  pret() {
    this.pont.pret()
  }

  private programmeOuvert(f: Fichier, surDisque: boolean, enregistrement: Enregistrement): Programme {
    return { id: ++this.compteur, chemin: f.chemin, nom: f.nom, dossier: f.dossier, contenu: f.contenu, surDisque, enregistrement, heure: null, message: null }
  }

  async actualiserListe() {
    const { racine, probleme } = await this.pont.explorer(this.etat.deplies)
    this.changer({ racine, problemeDossier: probleme, liste: tousLesFichiers(racine) })
  }

  // ----- Explorateur -----

  /** Plie ou déplie un dossier, qui devient l'endroit où créer. */
  basculerDossier(dossier: Dossier) {
    const ouvert = this.estDeplie(dossier.chemin)
    this.changer({ cible: dossier.chemin, saisie: null, deplies: this.pliage(dossier.chemin, !ouvert) })
    if (!ouvert && !dossier.lu) void this.actualiserListe()
    this.prevoirSession()
  }

  /** Le dossier ouvert est déplié au départ, les autres sont pliés : on ne note que ce qui change. */
  estDeplie(chemin: string): boolean {
    return this.etat.deplies.includes(chemin) !== (chemin === this.etat.racine?.chemin)
  }

  private pliage(chemin: string, deplier: boolean): string[] {
    if (this.estDeplie(chemin) === deplier) return this.etat.deplies
    return this.etat.deplies.includes(chemin) ? this.etat.deplies.filter((d) => d !== chemin) : [...this.etat.deplies, chemin]
  }

  toutReplier() {
    this.changer({ deplies: [], cible: null, saisie: null })
    this.prevoirSession()
  }

  /** Déplie tout ce qu'il faut pour voir ce dossier. */
  private reveler(dossier: string) {
    for (const chemin of (this.etat.racine && cheminVers(this.etat.racine, dossier)) ?? []) this.changer({ deplies: this.pliage(chemin, true) })
  }

  /** Où créer : le dossier choisi, sinon celui du programme affiché, sinon le dossier ouvert. */
  private async endroit(): Promise<string> {
    if (!this.etat.racine) await this.actualiserListe()
    const { cible } = this.etat
    const racine = this.etat.racine!
    const souhait = cible ?? this.programmeActif?.dossier
    return souhait && cheminVers(racine, souhait) ? souhait : racine.chemin
  }

  /** Ouvre un champ dans l'explorateur pour écrire le nom du fichier ou du dossier à créer. */
  async nommer(genre: 'fichier' | 'dossier') {
    this.passerEnAvance()
    const dans = await this.endroit()
    this.reveler(dans)
    this.changer({ panneau: 'programmes', saisie: { genre, dans } })
  }

  /** Renvoie un message si le nom ne convient pas. */
  async creer(nom: string): Promise<string | null> {
    const { saisie } = this.etat
    if (!saisie || this.creation) return null
    if (!nom.trim()) {
      this.changer({ saisie: null })
      return null
    }
    this.creation = true
    try {
      const reponse = await (saisie.genre === 'dossier' ? this.pont.creerDossier(saisie.dans, nom) : this.pont.creerFichier(saisie.dans, nom))
      if (!reponse.ok) return reponse.message
      this.changer({ saisie: null })
      await this.actualiserListe()
      if (saisie.genre === 'dossier') this.changer({ cible: reponse.valeur.chemin })
      else await this.ouvrir(reponse.valeur.chemin)
      return null
    } finally {
      this.creation = false
    }
  }

  /** Comme dans VS Code, changer de dossier range les onglets de l'ancien. Un programme impossible à enregistrer reste ouvert. */
  async ouvrirDossier() {
    if (!(await this.pont.choisirDossier())) return
    await this.toutEnregistrer()
    const programmes = Object.fromEntries(Object.entries(this.etat.programmes).filter(([, p]) => p.enregistrement === 'echec'))
    const onglets = this.etat.onglets.filter((o) => o === BIENVENUE || o === REGLAGES || programmes[o] || ficheDe(o))
    this.viderEcran()
    this.changer({ programmes, images: {}, onglets, actif: onglets[0] ?? null, reprise: null, panneau: 'programmes', deplies: [], cible: null, saisie: null })
    await this.actualiserListe()
    this.prevoirSession()
  }

  /** Quand on revient dans la fenêtre : reprend les fichiers changés par un autre logiciel. */
  async revenir() {
    await this.actualiserListe()
    for (const { chemin, contenu, enregistrement, surDisque } of Object.values(this.etat.programmes)) {
      if (!surDisque || enregistrement !== 'enregistre') continue
      const lu = await this.pont.lire(chemin)
      const encore = this.etat.programmes[chemin]
      if (lu.ok && lu.valeur.contenu !== contenu && encore?.contenu === contenu && encore.enregistrement === 'enregistre') {
        this.changerProgramme(chemin, { contenu: lu.valeur.contenu })
        this.editeur?.remplacer(chemin, lu.valeur.contenu)
      }
    }
  }

  // ----- Enregistrement -----

  /** Appelé à chaque frappe par l'éditeur. */
  modifie(chemin: string, contenu: string) {
    const programme = this.etat.programmes[chemin]
    if (!programme || programme.contenu === contenu) return
    this.changerProgramme(chemin, { contenu, enregistrement: 'attente' })
    if (this.etat.erreur?.chemin === chemin) this.changer({ erreur: null, dit: 'Prêt' })
    // Après une retouche du mode construction, les places notées dans les erreurs ne sont plus celles du départ.
    const revenu = chemin === this.cheminConsole && contenu === this.contenuLance && this.retouches.length === 0
    if (chemin === this.cheminConsole && !this.enRetouche) this.intact = revenu
    const console = (revenu ? rajeunir : vieillir)(this.etat.console, chemin)
    if (console !== this.etat.console) this.changer({ console })
    if (this.etat.reprise) this.changer({ reprise: null })
    this.prevoirEnregistrement(chemin)
  }

  private prevoirEnregistrement(chemin: string) {
    // Sans enregistrement automatique, le texte est quand même gardé dans la session : une panne ne fait rien perdre.
    const enregistrer = () => void (this.etat.reglages.enregistrer ? this.enregistrer(chemin) : this.garderBrouillon(chemin))
    const avant = this.minuteries.get(chemin)
    if (avant) clearTimeout(avant.calme)
    // `limite` enregistre aussi quand l'élève écrit sans jamais s'arrêter.
    this.minuteries.set(chemin, { calme: setTimeout(enregistrer, ATTENTE_ENREGISTREMENT_MS), limite: avant?.limite ?? setTimeout(enregistrer, ATTENTE_MAXIMUM_MS) })
  }

  private garderBrouillon(chemin: string) {
    this.oublierMinuterie(chemin)
    return this.garderSession()
  }

  /** Quand l'élève quitte la fenêtre. */
  async quitterFenetre() {
    if (this.etat.reglages.enregistrer) await this.toutEnregistrer()
    else await this.garderSession()
  }

  private oublierMinuterie(chemin: string) {
    const minuterie = this.minuteries.get(chemin)
    if (!minuterie) return
    clearTimeout(minuterie.calme)
    clearTimeout(minuterie.limite)
    this.minuteries.delete(chemin)
  }

  /** Les écritures d'un programme se suivent ; renommer ou fermer attend qu'elles soient finies. */
  enregistrer(chemin: string): Promise<void> {
    this.oublierMinuterie(chemin)
    const suite = (this.ecritures.get(chemin) ?? Promise.resolve()).then(() => this.ecrire(chemin))
    this.ecritures.set(chemin, suite)
    return suite
  }

  private async ecrire(chemin: string) {
    const programme = this.etat.programmes[chemin]
    if (!programme || (programme.enregistrement === 'enregistre' && programme.surDisque)) return
    if (!programme.surDisque && programme.contenu.trim() === '') return this.changerProgramme(chemin, { enregistrement: 'enregistre' })
    const { contenu } = programme
    const reponse = await this.pont.enregistrer(chemin, contenu, !programme.surDisque).catch(() => ({ ok: false as const, message: 'Le disque ne répond pas.' }))
    const actuel = this.etat.programmes[chemin]
    if (!actuel) return
    if (reponse.ok) {
      const aJour = actuel.contenu === contenu
      if (reponse.valeur.chemin !== chemin) this.changerAdresse(chemin, reponse.valeur)
      this.changerProgramme(reponse.valeur.chemin, { surDisque: true, message: null, enregistrement: aJour ? 'enregistre' : 'attente', heure: heureActuelle() })
      // Le programme a pu changer de nom ou recevoir des lettres pendant l'écriture : il faut une nouvelle écriture.
      if (!aJour) this.prevoirEnregistrement(reponse.valeur.chemin)
      if (!programme.surDisque) void this.actualiserListe()
    } else {
      this.changerProgramme(chemin, { enregistrement: 'echec', message: reponse.message })
      const reessayer = setTimeout(() => void this.enregistrer(chemin), ATTENTE_NOUVEL_ESSAI_MS)
      if (!this.minuteries.has(chemin)) this.minuteries.set(chemin, { calme: reessayer, limite: reessayer })
      else clearTimeout(reessayer)
    }
    await this.garderSession()
  }

  /** Enregistre tout de suite, sans attendre la fin de la frappe. */
  async toutEnregistrer() {
    for (const chemin of Object.keys(this.etat.programmes)) await this.enregistrer(chemin)
    await this.garderSession()
  }

  /** Note ce qui est ouvert. Un texte qui n'a pas pu être écrit dans son fichier est gardé ici. */
  private async garderSession() {
    const { reglages, mode, largeurCote, largeurEcran, ecranRange, programmes, onglets, actif, racine, deplies, recents, etapesFaites } = this.etat
    const session: Session = {
      reglages, disposition: { mode, cote: largeurCote, ecran: largeurEcran, range: ecranRange }, actif, deplies, recents, etapesFaites, dossier: racine?.chemin ?? null,
      ouverts: onglets.flatMap((chemin) => {
        const p = programmes[chemin]
        if (!p || (!p.surDisque && p.contenu.trim() === '')) return []
        return [{ chemin, surDisque: p.surDisque, brouillon: p.surDisque && p.enregistrement === 'enregistre' ? null : p.contenu }]
      }),
    }
    await this.pont.garderSession(session).catch(() => undefined)
  }

  private prevoirSession() {
    clearTimeout(this.minuterieSession)
    this.minuterieSession = setTimeout(() => void this.garderSession(), 200)
  }

  private changerAdresse(avant: string, apres: Fiche) {
    const { [avant]: programme, ...autres } = this.etat.programmes
    if (!programme) return
    const suivre = (chemin: string) => (chemin === avant ? apres.chemin : chemin)
    this.oublierMinuterie(avant)
    this.changer({
      programmes: { ...autres, [apres.chemin]: { ...programme, ...apres } },
      onglets: this.etat.onglets.map(suivre), recents: this.etat.recents.map(suivre),
      actif: this.etat.actif && suivre(this.etat.actif), reprise: this.etat.reprise && suivre(this.etat.reprise),
      erreur: this.etat.erreur && { ...this.etat.erreur, chemin: suivre(this.etat.erreur.chemin) },
      console: this.etat.console.map((e) => (e.chemin === avant ? { ...e, chemin: apres.chemin } : e)),
    })
    if (this.cheminConsole === avant) this.cheminConsole = apres.chemin
    if (this.cheminLance === avant) this.cheminLance = apres.chemin
    if (this.ecranDe === avant) this.ecranDe = apres.chemin
  }

  // ----- Programmes ouverts -----

  private montrer(chemin: string, changement: Partial<Etat> = {}) {
    if (chemin !== this.etat.actif) {
      this.quitterConstruction()
      if (this.programmeActif) this.ecranDe = this.programmeActif.chemin
      // Lire une fiche ne dérange pas le programme : seul un autre programme a besoin de l'écran.
      if (this.etat.programmes[chemin]) {
        if (chemin !== this.ecranDe) this.viderEcran(this.etat.erreur)
        this.ecranDe = chemin
      }
    }
    if (!this.etat.programmes[chemin]) this.passerEnAvance()
    const recents = !this.etat.programmes[chemin] ? this.etat.recents : [chemin, ...this.etat.recents.filter((r) => r !== chemin)].slice(0, 10)
    this.changer({ ...changement, actif: chemin, recents, recherche: null, cible: null, saisie: null, onglets: this.etat.onglets.includes(chemin) ? this.etat.onglets : [...this.etat.onglets, chemin] })
    const programme = this.programmeActif
    const fichier = programme ?? this.etat.images[chemin]
    if (fichier) this.reveler(fichier.dossier)
    this.prevoirSession()
    this.viser()
  }

  montrerBienvenue() {
    this.montrer(BIENVENUE, { reprise: null })
  }

  async ouvrir(chemin: string) {
    if (chemin === BIENVENUE || chemin === REGLAGES || ficheDe(chemin) || this.etat.programmes[chemin] || this.etat.images[chemin]) return this.montrer(chemin)
    if (estImage(chemin) || estSon(chemin) || estVideo(chemin)) return this.ouvrirMedia(chemin)
    const lu = await this.pont.lire(chemin)
    if (lu.ok) this.ajouterProgramme(lu.valeur, true)
    else {
      this.changer({ avis: attention(REFUS, lu.message), recents: this.etat.recents.filter((r) => r !== chemin) })
      await this.actualiserListe()
    }
  }

  ouvrirFiche(nom: string) {
    if (ficheParNom(nom)) this.montrer(FICHE + nom)
  }

  montrerReglages() {
    this.montrer(REGLAGES)
  }

  montrerAide() {
    this.montrerPanneau('aide')
  }

  montrerPanneau(panneau: Panneau) {
    this.passerEnAvance()
    this.changer({ panneau })
  }

  creerDemo(fiche: PageAide): Demo {
    return new Demo(this.demos.get(fiche.nom) ?? fiche.exemple!.code, (recevoir, perdu) => this.creerMoteurDeDemo(recevoir, perdu), (code) => this.demos.set(fiche.nom, code))
  }

  /** Une démo n'a que ses propres images, et n'écrit rien sur le disque. */
  private creerMoteurDeDemo: CreerMoteur = (recevoir, perdu) => {
    const preparer = () => moteur.demander({ genre: 'images', numero: 0, images: IMAGES_DEMO, sons: SONS_DEMO })
    const refuser = (nom: string) => `Une fiche n'enregistre rien. Ouvre la démo dans un fichier pour garder ${nom}.`
    const arbres = new Map<string, string>()
    const { moteur } = this.creerSonore((annonce) => {
      if (this.servir(moteur, annonce, null)) return
      if (annonce.genre === 'enregistrerSon') moteur.demander({ genre: 'sonPret', numero: annonce.numero, son: null, probleme: refuser(annonce.son.nom) })
      else if (annonce.genre === 'enregistrerImage') moteur.demander({ genre: 'imageEnregistree', numero: annonce.numero, image: null, probleme: refuser(annonce.dessin.nom) })
      else if (annonce.genre === 'arbre') {
        // Gardés le temps de la démo : on peut les relire tout de suite.
        const { nom, ecrire } = annonce.demande
        if (ecrire) arbres.set(nom, ecrire.contenu)
        moteur.demander({ genre: 'arbreFini', numero: annonce.numero, reponse: { contenu: ecrire ? null : arbres.get(nom) ?? null, existe: false, noms: [...arbres.keys()], probleme: null } })
      } else if (annonce.genre === 'lireVideo') {
        moteur.demander({ genre: 'videoLue', numero: annonce.numero, reponse: { video: VIDEOS_DEMO.find((v) => v.nom === annonce.nom.replace(/(\.mov)?$/i, '.mov')) ?? null, noms: VIDEOS_DEMO.map((v) => v.nom) } })
      } else if (annonce.genre === 'lireProgramme') {
        const exemples = Object.values(EXEMPLES)
        const nom = annonce.nom.replace(/(\.tgr)?$/i, '.tgr')
        moteur.demander({ genre: 'programmeLu', numero: annonce.numero, reponse: { nom, contenu: exemples.find((e) => e.nom === nom)?.contenu ?? null, noms: exemples.map((e) => e.nom) } })
      } else recevoir(annonce)
    }, (seul) => {
      preparer()
      perdu(seul)
    }, (texte) => this.changer({ avis: attention('Problème de son', texte) }))
    preparer()
    return moteur
  }

  /** Copie une démo dans un nouveau programme, que l'élève peut garder, avec les images, les sons et les vidéos dont elle a besoin. */
  async ouvrirDemo(fiche: PageAide, code: string) {
    const utile = ({ nom }: { nom: string }) => code.includes(nom)
    const copies = [
      ...IMAGES_DEMO.filter(utile).map(({ nom, source }) => async (dossier: string) => this.pont.enregistrerImage(dossier, nom, await enAdresse(source), false)),
      ...SONS_DEMO.filter(utile).map(({ nom, source }) => async (dossier: string) => this.pont.enregistrerSon(dossier, nom, await lireSonFourni(source), false)),
      ...VIDEOS_DEMO.filter(utile).map(({ nom, source }) => async (dossier: string) => this.pont.copierVideo(dossier, nom, new Uint8Array(await (await fetch(source)).arrayBuffer()))),
    ]
    for (const copier of copies) {
      const copie = await copier(await this.endroit())
      if (!copie.ok) this.changer({ avis: attention('Copie impossible', copie.message) })
    }
    return this.nouveau(`${code.trimEnd()}\n`, `${sansAccents(fiche.nom.toLowerCase()).replace(/[^a-z0-9]+/g, '-')}.tgr`)
  }

  private async ouvrirMedia(chemin: string) {
    const lue = await this.pont.lireMedia(chemin)
    if (!lue.ok) return this.changer({ avis: attention(REFUS, lue.message) })
    this.changer({ images: { ...this.etat.images, [lue.valeur.chemin]: lue.valeur } })
    this.montrer(lue.valeur.chemin, { reprise: null, ...this.oublierRefus() })
  }

  private ajouterProgramme(fichier: Fichier, surDisque: boolean, enregistrement: Enregistrement = 'enregistre') {
    if (!this.etat.programmes[fichier.chemin]) {
      this.changer({ programmes: { ...this.etat.programmes, [fichier.chemin]: this.programmeOuvert(fichier, surDisque, enregistrement) } })
    }
    this.montrer(fichier.chemin, { reprise: null, ...this.oublierRefus() })
  }

  /** Un fichier s'ouvre : le message sur celui qui ne s'ouvrait pas ne sert plus. */
  private oublierRefus() {
    return this.etat.avis?.titre === REFUS ? { avis: null } : {}
  }

  async nouveau(contenu = '', nom = 'sans-titre.tgr') {
    // En mode simplifié, on repart d'un écran vide, comme la première fois : la première commande créera le programme.
    if (this.etat.mode === 'simplifie' && !contenu) return this.repartir()
    this.passerEnAvance()
    this.editeur?.retenir()
    await this.nouveauProgramme(contenu, nom)
  }

  private repartir() {
    this.quitterConstruction()
    if (this.programmeActif) this.viderEcran()
    this.ecranDe = null
    this.changer({ actif: BIENVENUE, onglets: this.etat.onglets.includes(BIENVENUE) ? this.etat.onglets : [BIENVENUE, ...this.etat.onglets], recherche: null })
    this.montrerBas('commandes', { commande: '', commandes: [] })
    this.prevoirSession()
  }

  private async nouveauProgramme(contenu = '', nom = 'sans-titre.tgr') {
    let fiche: Fiche
    try {
      fiche = await this.pont.proposer(await this.endroit(), nom, Object.keys(this.etat.programmes))
    } catch (erreur) {
      this.editeur?.nePlusViser()
      throw erreur
    }
    this.ajouterProgramme({ ...fiche, contenu }, false, contenu ? 'attente' : 'enregistre')
    if (contenu) this.prevoirEnregistrement(fiche.chemin)
  }

  /** Ouvre un exemple fourni avec Tangara. Une copie déjà ouverte et intacte est réutilisée. */
  async ouvrirExemple(nom: string, contenu: string) {
    const intact = Object.values(this.etat.programmes).find((p) => p.contenu === contenu)
    if (intact) return this.montrer(intact.chemin)
    const surDisque = this.etat.liste.find((f) => f.nom === nom)
    if (surDisque) {
      const lu = await this.pont.lire(surDisque.chemin)
      if (lu.ok && lu.valeur.contenu === contenu) return this.ajouterProgramme(lu.valeur, true)
    }
    await this.nouveau(contenu, nom)
  }

  async fermer(chemin: string) {
    if (this.etat.programmes[chemin]) {
      await this.enregistrer(chemin)
      if (this.etat.programmes[chemin]?.enregistrement === 'echec') {
        return this.changer({ avis: attention('Ce programme n\'est pas encore enregistré', `${this.etat.programmes[chemin].message} Enregistre-le ailleurs avec Fichier, Enregistrer sous.`) })
      }
    }
    const place = this.etat.onglets.indexOf(chemin)
    if (place < 0) return
    if (chemin === this.ecranDe || (chemin === this.etat.actif && this.programmeActif)) {
      this.viderEcran()
      this.ecranDe = null
    }
    this.demos.delete(chemin.slice(FICHE.length))
    const onglets = this.etat.onglets.filter((o) => o !== chemin)
    const { [chemin]: _, ...programmes } = this.etat.programmes
    const { [chemin]: __, ...images } = this.etat.images
    this.changer({ onglets, programmes, images, reprise: null, erreur: this.etat.erreur?.chemin === chemin ? null : this.etat.erreur })
    if (this.etat.actif === chemin) {
      const suivant = onglets[Math.min(place, onglets.length - 1)]
      if (suivant) this.montrer(suivant)
      else this.changer({ actif: null })
    }
    this.prevoirSession()
  }

  async enregistrerSous() {
    const programme = this.programmeActif
    if (!programme) return
    const reponse = await this.pont.enregistrerSous(programme.dossier, programme.nom, programme.contenu)
    if (!reponse) return
    if (!reponse.ok) return this.changer({ avis: attention('Enregistrement impossible', reponse.message) })
    if (reponse.valeur.chemin !== programme.chemin) {
      const { [reponse.valeur.chemin]: _, ...programmes } = this.etat.programmes
      this.changer({ programmes, onglets: this.etat.onglets.filter((o) => o !== reponse.valeur.chemin) })
      this.changerAdresse(programme.chemin, reponse.valeur)
    }
    this.changerProgramme(reponse.valeur.chemin, { surDisque: true, enregistrement: 'enregistre', message: null, heure: heureActuelle() })
    await this.actualiserListe()
    this.prevoirSession()
  }

  /** Un programme mal écrit n'est pas exporté : l'élève voit l'erreur tout de suite, pas ceux à qui il l'envoie. */
  async exporter() {
    const programme = this.programmeActif
    if (!programme) return
    try {
      analyser(programme.contenu)
    } catch (erreur) {
      const affichee = versErreurAffichee(erreur, programme.contenu)
      const entree = creerEntree(++this.compteur, { genre: 'erreur', texte: affichee.titre, aide: affichee.aide, ligne: affichee.ligne, erreur: affichee, dans: 'programme' }, { chemin: programme.chemin })
      this.montrerConsole({ console: ajouter(this.etat.console, [entree]) })
      return this.changer({ erreur: { ...affichee, chemin: programme.chemin }, dit: `Erreur à la ligne ${affichee.ligne}`, avis: attention('Il y a une erreur dans ton programme', 'Corrige d\'abord l\'erreur montrée dans la console, puis exporte ton programme.') })
    }
    if (!aUnCadre(programme.contenu)) return this.changer({ cadreManquant: true })
    // Les autres programmes qu'il lance sont lus sur le disque.
    if (/fen[êe]tre|chargerprogramme/i.test(programme.contenu)) await this.toutEnregistrer()
    if (!(await this.pont.choisirJar(programme.dossier, programme.nom))) return
    const { videos, laissees } = await this.preparerVideos(programme.dossier, programme.contenu)
    const reponse = await this.pont.exporter(programme.contenu, programme.dossier, videos, laissees)
    if (!reponse.ok) return this.changer({ avis: attention('Export impossible', reponse.message) })
    const { nom, laisses } = reponse.valeur
    const manque = laisses.length > 0 ? ` Attention, il n'a pas ${laisses.join(', ')} : au-delà de ${SON_MAX_MO} Mo, un son est trop gros.` : ''
    const film = laissees.length > 0 ? ` Attention, il n'a pas ${laissees.join(', ')} : toutes les vidéos ensemble doivent durer moins de ${FILM_MAX_S / 60} minutes.` : ''
    this.changer({ avis: { genre: manque || film ? 'attention' : 'fait', titre: `${nom} est prêt`, texte: `Double-clique dessus pour lancer ton programme. L'ordinateur doit avoir Java 11 ou plus récent.${manque}${film}` } })
  }

  /** Java ne lit pas les vidéos : Tangara les lui prépare. */
  private async preparerVideos(dossier: string, contenu: string): Promise<{ videos: VideoPourJar[]; laissees: string[] }> {
    const demandees = await this.pont.videosDemandees(dossier, contenu).catch(() => [])
    const [videos, laissees]: [VideoPourJar[], string[]] = [[], []]
    let reste = FILM_MAX_S
    for (const { nom, source } of demandees) {
      // Une vidéo abîmée n'empêche pas d'exporter le reste.
      const video = await convertirVideo(nom, source, reste, (part) => this.changer({ avis: { genre: 'info', titre: 'Préparation du .jar', texte: `Conversion de ${nom} : ${Math.round(part * 100)} %`, avance: part } })).catch(() => undefined)
      if (video) {
        videos.push(video)
        reste -= video.duree / 1000
      } else if (video === null) laissees.push(nom)
    }
    return { videos, laissees }
  }

  /** Écrit un cadre au début du programme : une boucle sans fin l'empêcherait d'être créé s'il était à la fin. */
  exporterAvecCadre() {
    const programme = this.programmeActif
    this.changer({ cadreManquant: false })
    if (!programme) return
    this.modifier(programme, ajoutCadre(programme.contenu, this.nomDeCadre()))
    return this.exporter()
  }

  /** Range les lignes du programme : seuls les espaces au début des lignes changent. */
  mettreEnForme() {
    const programme = this.programmeActif
    if (!programme) return
    try {
      const retraits = remettreEnRetrait(programme.contenu, this.etat.reglages.retrait)
      if (retraits.length > 0) this.modifier(programme, retraits, true)
      this.changer({ dit: retraits.length > 0 ? 'Programme remis en forme' : 'Le programme est déjà en forme' })
    } catch (erreur) {
      const { titre, ligne } = versErreurAffichee(erreur, programme.contenu)
      this.changer({ avis: attention('Remise en forme impossible', `Corrige d'abord la ligne ${ligne} : ${titre}.`) })
    }
  }

  /** Renvoie un message si le nom ne convient pas. */
  async renommer(chemin: string, nom: string): Promise<string | null> {
    await this.enregistrer(chemin)
    const programme = this.etat.programmes[chemin]
    if (!programme) return null
    const reponse = await this.pont.renommer(chemin, nom, programme.surDisque)
    if (!reponse.ok) return reponse.message
    if (reponse.valeur.chemin !== chemin) this.changerAdresse(chemin, reponse.valeur)
    this.changer({ renommage: null })
    await this.actualiserListe()
    this.prevoirSession()
    return null
  }

  /** Range un fichier dans un dossier de l'explorateur. Un programme ouvert y est suivi, avec son texte. */
  async deplacer(chemin: string, dans: string) {
    const programme = this.etat.programmes[chemin]
    if (programme && !programme.surDisque) return this.changer({ avis: attention('Ce programme n\'est pas encore enregistré', 'Écris quelque chose dedans, puis range-le.') })
    if (programme) await this.enregistrer(chemin)
    const reponse = await this.pont.deplacer(chemin, dans)
    if (!reponse.ok) return this.changer({ avis: attention('Ce fichier n\'a pas été déplacé', reponse.message) })
    const { chemin: arrivee } = reponse.valeur
    if (arrivee === chemin) return
    this.changerAdresse(chemin, reponse.valeur)
    if (this.etat.images[chemin]) {
      const affichee = this.etat.actif === chemin
      this.fermer(chemin)
      if (affichee) await this.ouvrir(arrivee)
    }
    this.changer({ deplies: this.pliage(dans, true) })
    await this.actualiserListe()
    this.prevoirSession()
  }

  copier = (texte: string) => this.pont.copier(texte)

  montrerDossier() {
    void this.pont.montrerDossier()
  }

  quitter() {
    this.pont.quitter()
  }

  // ----- Exécution -----

  /** Un moteur avec ses haut-parleurs et son micro. */
  private creerSonore(recevoir: (annonce: Annonce) => void, perdu: (seul: boolean) => void, probleme: (texte: string) => void): { moteur: Moteur; sono: Sono } {
    const signaler = (bruit: { joue?: boolean; film?: boolean; micro?: boolean }) => {
      const avant = this.bruits.get(sono)
      if (!avant) return
      Object.assign(avant, bruit)
      const bruits = [...this.bruits.values()]
      const [joue, micro] = [bruits.some((b) => b.joue || b.film), bruits.some((b) => b.micro)]
      if (joue !== this.etat.joue || micro !== this.etat.micro) this.changer({ joue, micro })
    }
    const sono: Sono = new Sono((source) => this.lireSon(source), { joue: (joue) => signaler({ joue }), micro: (micro) => signaler({ micro }), microPerdu: () => dedans.demander({ genre: 'fermerMicro', probleme: 'Le micro ne répond plus. Ce qui a été enregistré avant est gardé.' }), probleme })
    const dedans = this.creerMoteur((annonce) => {
      if (annonce.genre === 'micro') return void suivreMicro(annonce)
      if (annonce.genre === 'image' && annonce.sons) sono.montrer(annonce.sons)
      if (annonce.genre === 'image' && annonce.scene) signaler({ film: [annonce.scene, ...(annonce.fenetres ?? []).map((f) => f.scene)].flat().some((d) => d.genre === 'video' && d.marche) })
      recevoir(annonce)
    }, (seul) => {
      sono.couper()
      signaler({ film: false })
      perdu(seul)
    })
    const suivreMicro = async ({ numero, etape }: Extract<Annonce, { genre: 'micro' }>) => {
      if (etape === 'abandonner') return sono.fermerMicro()
      if (etape === 'finir') return dedans.demander({ genre: 'sonPret', numero, ...(await sono.finirMicro()) })
      const ouvert = await sono.ouvrirMicro()
      if (ouvert !== 'abandon') dedans.demander({ genre: 'microOuvert', numero, ...ouvert })
    }
    const moteur: Moteur = {
      demander: (demande) => {
        // Le moteur peut être remplacé à ce moment-là, et ne plus rien dire de ses anciens sons.
        if (demande.genre === 'executer') {
          sono.couper()
          sono.toutOublier()
        }
        dedans.demander(demande)
      },
      arreter: () => dedans.arreter(),
      fermer: () => {
        sono.couper()
        signaler({ joue: false, film: false, micro: false })
        this.bruits.delete(sono)
        dedans.fermer()
      },
    }
    sono.reglerForce(this.etat.reglages.volume / 100)
    this.bruits.set(sono, { moteur, joue: false, film: false, micro: false })
    return { moteur, sono }
  }

  private async lireSon(source: string): Promise<Wav> {
    if (SONS_DEMO.some((s) => s.source === source)) return lireSonFourni(source)
    const lu = await this.pont.lireSon(source)
    if (!lu.ok) throw new Error(lu.message)
    return lu.valeur
  }

  /** Une musique continue après la fin du programme : l'élève peut l'arrêter. */
  couperSons() {
    for (const { moteur } of this.bruits.values()) moteur.demander({ genre: 'couperSons' })
  }

  /** Le programme peut finir sans fermer le micro. Ce qui est enregistré est gardé, comme avec arrêter(). */
  fermerMicro() {
    for (const { moteur, micro } of this.bruits.values()) if (micro) moteur.demander({ genre: 'fermerMicro', probleme: null })
  }

  /** Donne au moteur les images et les sons du dossier. Il attend cette liste avant de commencer, même si elle est vide. */
  private async envoyerImages(numero: number, dossier: string | null) {
    const [images, sons] = dossier === null ? [[], []] : await Promise.all([this.pont.images(dossier).catch(() => []), this.pont.sons(dossier).catch(() => [])])
    this.moteur.demander({ genre: 'images', numero, images, sons })
  }

  /** Lit une image une seule fois par exécution : l'élève peut la modifier entre deux. */
  chercherImage = (source: string): Promise<HTMLImageElement> => {
    let lecture = this.images.get(source)
    if (!lecture) {
      lecture = this.ouvrirImageDe(source)
      this.images.set(source, lecture)
    }
    return lecture
  }

  /** Les mesures d'un son, pour montrer sa forme. */
  chercherSon = async (source: string): Promise<Wav> => {
    for (const sono of this.bruits.keys()) {
      const wav = sono.mesures(source)
      if (wav) return wav
    }
    return this.lireSon(source)
  }

  private async ouvrirImageDe(source: string): Promise<HTMLImageElement> {
    const image = document.createElement('img')
    if (IMAGES_DEMO.some((i) => i.source === source)) image.src = source
    else {
      const lue = await this.pont.lireMedia(source)
      if (!lue.ok) throw new Error(lue.message)
      image.src = lue.valeur.source
    }
    await image.decode()
    return image
  }

  /** Ce qu'un moteur demande de la même façon pour un programme et pour la démo d'une fiche. */
  private servir(moteur: Moteur, annonce: Annonce, dossier: string | null): boolean {
    if (annonce.genre === 'masque') void this.lireMasque(moteur, annonce)
    else if (annonce.genre === 'photo') void this.prendrePhoto(moteur, annonce)
    else if (annonce.genre === 'garderPhoto') {
      const image = enImage(annonce.largeur, annonce.hauteur, annonce.pixels)
      image.catch(() => undefined)
      this.images.set(annonce.source, image)
    } else if (annonce.genre === 'choisirFichier') void this.choisirFichier(moteur, annonce, dossier)
    else return false
    return true
  }

  private async prendrePhoto(moteur: Moteur, { numero, zone, scene }: Extract<Annonce, { genre: 'photo' }>) {
    const pixels = await photographier(zone, scene, { image: this.chercherImage, son: this.chercherSon }).catch(() => null)
    moteur.demander({ genre: 'photoPrise', numero, pixels })
  }

  private async choisirFichier(moteur: Moteur, { numero, enregistrer }: Extract<Annonce, { genre: 'choisirFichier' }>, dossier: string | null) {
    const choix = await this.pont.choisirFichier(dossier, enregistrer).catch(() => null)
    moteur.demander({ genre: 'fichierChoisi', numero, choix })
  }

  private async lireMasque(moteur: Moteur, { numero, image, couleur }: Extract<Annonce, { genre: 'masque' }>) {
    moteur.demander({ genre: 'masqueLu', numero, resume: await resumerImage(image, couleur, this.chercherImage) })
  }

  private async enregistrerDessin(numero: number, dessin: DessinAEnregistrer) {
    const dossier = this.dossierLance
    let reponse: Reponse<FichierImage>
    try {
      if (!dossier) throw new Error('Enregistre d\'abord ton programme.')
      reponse = await this.pont.enregistrerImage(dossier, dessin.nom, await dessinEnImage(dessin, this.chercherImage), true)
    } catch (erreur) {
      reponse = { ok: false, message: erreur instanceof Error ? erreur.message : 'Un problème est survenu.' }
    }
    if (reponse.ok) this.images.delete(reponse.valeur.source)
    this.moteur.demander({ genre: 'imageEnregistree', numero, image: reponse.ok ? { ...reponse.valeur, nom: dessin.nom } : null, probleme: reponse.ok ? null : `${dessin.nom} n'est pas enregistré. ${reponse.message}` })
    if (reponse.ok) await this.actualiserListe()
  }

  private async enregistrerSon(numero: number, son: SonAEnregistrer) {
    const dossier = this.dossierLance
    let reponse: Reponse<FichierSon>
    try {
      if (!dossier) throw new Error('Enregistre d\'abord ton programme.')
      reponse = await this.pont.enregistrerSon(dossier, son.nom, await this.sono.extraire(son), true)
    } catch (erreur) {
      reponse = { ok: false, message: erreur instanceof Error ? erreur.message : 'Un problème est survenu.' }
    }
    if (reponse.ok) this.sono.oublier(reponse.valeur.source)
    this.moteur.demander({ genre: 'sonPret', numero, son: reponse.ok ? { ...reponse.valeur, nom: son.nom } : null, probleme: reponse.ok ? null : `${son.nom} n'est pas enregistré. ${reponse.message}` })
    if (reponse.ok) await this.actualiserListe()
  }

  private async servirArbre(numero: number, { nom, ecrire }: DemandeArbre) {
    const dossier = this.dossierLance
    const rate = (raison: string): ReponseArbre => ({ contenu: null, existe: false, noms: [], probleme: ecrire ? `${nom} n'est pas enregistré. ${raison}` : raison })
    let reponse: ReponseArbre
    if (!dossier) reponse = rate('Enregistre d\'abord ton programme.')
    else {
      const lue = await (ecrire ? this.pont.ecrireArbre(dossier, nom, ecrire.contenu, ecrire.remplacer) : this.pont.lireArbre(dossier, nom))
      reponse = lue.ok ? lue.valeur : rate(lue.message)
    }
    this.moteur.demander({ genre: 'arbreFini', numero, reponse })
    if (ecrire && !reponse.probleme && !reponse.existe) await this.actualiserListe()
  }

  /** Un autre programme que celui-ci lance. S'il est ouvert dans un onglet, c'est ce que l'élève y voit qui compte. */
  private async servirProgramme(numero: number, nom: string) {
    const dossier = this.dossierLance
    const lu = dossier === null ? null : await this.pont.lireAutreProgramme(dossier, nom)
    const { chemin, ...reponse } = lu?.ok ? lu.valeur : { nom, contenu: null, noms: [], chemin: null }
    const ouvert = chemin === null ? undefined : this.etat.programmes[chemin]
    this.moteur.demander({ genre: 'programmeLu', numero, reponse: ouvert ? { ...reponse, contenu: ouvert.contenu } : reponse })
  }

  private async servirVideo(numero: number, nom: string) {
    const lue = this.dossierLance === null ? null : await this.pont.trouverVideo(this.dossierLance, nom)
    const reponse: ReponseVideo = { video: null, noms: lue?.ok ? lue.valeur.noms : [] }
    if (lue?.ok && lue.valeur.source !== null) {
      const { nom: trouve, source } = lue.valeur
      const mesure = await mesurerVideo(source)
      if (mesure) reponse.video = { nom: trouve, source, ...mesure }
    }
    this.moteur.demander({ genre: 'videoLue', numero, reponse })
  }

  executer() {
    const programme = this.programmeActif
    if (!programme) return
    // Exécuter, c'est vouloir voir le résultat.
    if (this.etat.mode === 'avance' && this.etat.ecranRange) this.rangerEcran(false)
    this.programmeLance = ++this.compteur
    this.cheminLance = this.cheminConsole = programme.chemin
    this.intact = true
    this.contenuLance = programme.contenu
    this.silencieux = false
    this.retouches = []
    this.changer({ ...this.sortieConstruction(), marche: 'encours', erreur: null, ligne: null, reprise: null, dit: 'Exécution en cours' })
    this.montrerConsole({ console: [creerEntree(++this.compteur, { genre: 'info', texte: `Exécution de ${programme.nom}` })], plis: {} })
    const { commandes } = this.etat
    if (commandes.length && commandes.at(-1)!.genre !== 'info') this.changer({ commandes: ajouter(commandes, [creerEntree(++this.compteur, { genre: 'info', texte: 'Écran remis à zéro : le programme recommence.' })]) })
    this.images.clear()
    this.dossierLance = programme.dossier
    this.moteur.demander({ genre: 'executer', source: programme.contenu, numero: this.programmeLance, images: this.programmeLance })
    void this.envoyerImages(this.programmeLance, programme.dossier)
    void this.enregistrer(programme.chemin)
  }

  arreter() {
    this.moteur.arreter()
    this.changer({ ...this.sortieConstruction(), marche: 'repos', ligne: null, dit: 'Programme arrêté' })
  }

  basculerPause() {
    const enPause = this.etat.marche === 'pause'
    this.moteur.demander({ genre: enPause ? 'reprendre' : 'pause' })
    this.changer({ dit: enPause ? 'Exécution en cours' : 'En pause' })
  }

  async essayer(source: string) {
    const texte = source.trim()
    if (!texte) return
    // En mode simplifié, on peut commencer sans programme : la première commande en crée un.
    if (!this.programmeActif && this.etat.mode === 'simplifie') {
      this.changer({ commande: '' })
      this.premier ??= this.nouveauProgramme().finally(() => (this.premier = null))
      await this.premier
    }
    const numero = ++this.compteur
    this.changer({ commandes: ajouter(this.etat.commandes, [this.commande(numero, texte)]) })
    this.changer({ bas: 'commandes', commande: '' })
    this.dossierLance = this.programmeActif?.dossier ?? this.dossierLance
    this.moteur.demander({ genre: 'commande', source: texte, numero, images: numero })
    void this.envoyerImages(numero, this.dossierLance)
  }

  /** Écrit une commande à la place de l'élève, qui n'a plus qu'à la compléter ou à valider. */
  preparer(commande: string) {
    this.editeur?.nePlusViser()
    this.montrerBas('commandes', { commande })
  }

  effacerEcran() {
    this.viderEcran()
  }

  /** Ouvrir un autre programme garde l'erreur du premier : la console la montre encore. */
  private viderEcran(erreur: Etat['erreur'] = null) {
    this.programmeLance = ++this.compteur
    this.cheminLance = null
    this.silencieux = true
    this.moteur.demander({ genre: 'executer', source: '', numero: this.programmeLance })
    this.changer({ ...this.sortieConstruction(), choisi: null, marche: 'repos', ligne: null, erreur, scene: [], fenetres: [], dialogue: null, clavier: false, titre: null, dit: 'Prêt' })
  }

  // ----- Mode construction -----

  /** N'existe qu'en mode simplifié : il y a alors la place pour les règles et la liste des objets. */
  construire() {
    if (!this.programmeActif || this.etat.mode !== 'simplifie' || this.etat.construction) return
    this.tailleAvant = this.etat.tailleBas
    this.moteur.demander({ genre: 'construire', actif: true })
    const { scene, choisi } = this.etat
    const depart = scene.find((d) => d.id === choisi) ?? scene.find((d) => d.genre === 'personnage') ?? scene.find((d) => d.genre !== 'cadre') ?? scene[0]
    this.changer({ construction: true, tailleBas: 'replie', choisi: depart?.id ?? null, point: null, dit: 'Mode construction' })
  }

  /** Le programme repart avec les objets là où l'élève les a mis. */
  quitterConstruction() {
    if (!this.etat.construction) return
    this.moteur.demander({ genre: 'construire', actif: false })
    this.changer({ ...this.sortieConstruction(), dit: 'Prêt' })
  }

  /** Le panneau du bas, replié pendant la construction, reprend sa taille. */
  private sortieConstruction(): Partial<Etat> {
    return { construction: false, point: null, ...(this.etat.construction ? { tailleBas: this.tailleAvant } : {}) }
  }

  choisir(id: number) {
    if (this.etat.choisi !== id || this.etat.point) this.changer({ choisi: id, point: null })
  }

  viserPoint(x: number, y: number) {
    this.changer({ point: { x: Math.round(x), y: Math.round(y) } })
  }

  /** Place un objet, et note les commandes équivalentes comme si l'élève les avait écrites. */
  placer(id: number, place: Place, auClavier = false) {
    const avant = this.etat.scene.find((d) => d.id === id)
    if (!avant) return
    const cadre = avant.genre === 'cadre'
    const apres: Dessin = { ...avant, x: place.x, y: place.y, ...(cadre ? { largeur: place.largeur, hauteur: place.hauteur } : {}) }
    this.dernierPlacement = ++this.compteur
    this.moteur.demander({ genre: 'placer', numero: this.dernierPlacement, objet: id, x: place.x, y: place.y, largeur: cadre ? place.largeur : null, hauteur: cadre ? place.hauteur : null })
    this.changer({ scene: this.etat.scene.map((d) => (d.id === id ? apres : d)), choisi: id, point: null })
    const { nom } = apres
    if (!nom) return
    const anciennes = placements(avant).map((p) => ecrirePlacement(nom, p))
    const nouvelles = placements(apres).filter((p) => !anciennes.includes(ecrirePlacement(nom, p)))
    // Dix appuis sur une flèche ne font qu'une ligne dans l'historique.
    const derniere = this.etat.commandes.at(-1)
    const suite = auClavier && nouvelles.length === 1 && derniere?.texte.startsWith(`${nom}.${nouvelles[0]!.commande}(`)
    if (suite) this.changer({ commandes: this.etat.commandes.slice(0, -1) })
    this.changer({ commandes: ajouter(this.etat.commandes, nouvelles.map((p) => this.commande(++this.compteur, ecrirePlacement(nom, p), true))) })
  }

  private nomDeCadre(): string {
    const pris = (nom: string) => this.etat.scene.some((d) => d.nom === nom) || this.programmeActif?.contenu.includes(nom)
    let nom = 'cadre'
    for (let n = 2; pris(nom); n++) nom = `cadre${n}`
    return nom
  }

  /** Ce que l'élève voit du plan de travail. */
  montrerVue(largeur: number, hauteur: number) {
    this.moteur.demander({ genre: 'vue', largeur, hauteur })
  }

  ajouterCadre() {
    const nom = this.aChoisir = this.nomDeCadre()
    this.essayer(`${nom} = new Cadre(); ${nom}.définirPosition(50, 50); ${nom}.définirLargeur(540); ${nom}.définirHauteur(390);`)
  }

  /** Écrit la place de l'objet choisi dans le programme, sans déranger le programme qui attend. */
  mettreDansLeProgramme() {
    const programme = this.programmeActif
    const dessin = this.etat.scene.find((d) => d.id === this.etat.choisi)
    if (!programme || !dessin) return
    const { modifications } = planifier(programme.contenu, dessin)
    if (modifications.length === 0) return
    this.modifier(programme, modifications)
    this.changer({ dit: 'Position écrite dans le programme' })
  }

  /** Change le programme sans déranger celui qui tourne ou qui attend. */
  private modifier(programme: Programme, modifications: Modification[], surPlace = false) {
    if (this.cheminLance === programme.chemin) this.retoucher(programme.contenu, modifications)
    this.enRetouche = true
    this.editeur?.modifier(programme.chemin, modifications, surPlace)
    this.enRetouche = false
  }

  private retoucher(contenu: string, modifications: Modification[]) {
    // De la fin vers le début : une modification ne change pas la place des précédentes.
    for (const { debut, fin, texte } of [...modifications].reverse()) {
      const lignes = texte.split('\n').length - contenu.slice(debut, fin).split('\n').length
      this.retouches.push({ debut, fin, longueur: texte.length, ligne: contenu.slice(0, debut).split('\n').length, lignes })
    }
    if (this.etat.ligne) this.changer({ ligne: this.retouches.slice(-modifications.length).reduce((l, r) => (l > r.ligne ? l + r.lignes : l), this.etat.ligne) })
  }

  private ligneActuelle = (ligne: number) => this.retouches.reduce((l, r) => (l > r.ligne ? l + r.lignes : l), ligne)
  private positionActuelle = (position: number) => this.retouches.reduce((p, r) => (p >= r.fin ? p + r.longueur - (r.fin - r.debut) : p), position)

  agir = (geste: Geste) => this.moteur.demander(geste)

  private recevoir(annonce: Annonce) {
    if (annonce.genre === 'image') {
      if (annonce.programme !== this.programmeLance && this.programmeLance) return
      this.changer({ ligne: annonce.ligne && this.ligneActuelle(annonce.ligne), marche: annonce.etat, titre: annonce.titre, dialogue: annonce.dialogue, clavier: annonce.clavier, ...(annonce.scene && annonce.placement >= this.dernierPlacement ? { scene: annonce.scene } : {}), ...(annonce.scene ? { fenetres: annonce.fenetres ?? [] } : {}) })
      const nouveau = this.aChoisir && annonce.scene?.find((d) => d.nom === this.aChoisir)
      if (nouveau) {
        this.aChoisir = null
        this.choisir(nouveau.id)
      }
      // Le programme attend une réponse : il faut la voir.
      if (annonce.dialogue && !annonce.dialogue.fenetre && this.etat.ecranRange) this.rangerEcran(false)
      const messages = this.silencieux ? annonce.messages.filter((m) => m.genre !== 'info') : annonce.messages
      if (messages.length) this.noter(messages)
    } else if (this.servir(this.moteur, annonce, this.dossierLance)) return
    else if (annonce.genre === 'quitter') this.changer({ dit: 'Programme arrêté' })
    else if (annonce.genre === 'enregistrerImage') void this.enregistrerDessin(annonce.numero, annonce.dessin)
    else if (annonce.genre === 'enregistrerSon') void this.enregistrerSon(annonce.numero, annonce.son)
    else if (annonce.genre === 'arbre') void this.servirArbre(annonce.numero, annonce.demande)
    else if (annonce.genre === 'lireVideo') void this.servirVideo(annonce.numero, annonce.nom)
    else if (annonce.genre === 'lireProgramme') void this.servirProgramme(annonce.numero, annonce.nom)
    else if (annonce.genre === 'finProgramme') {
      if (annonce.numero !== this.programmeLance || this.cheminLance === null) return
      const erreur = annonce.erreur && this.erreurActuelle(annonce.erreur)
      this.changer({ marche: 'repos', ligne: null, dit: erreur ? `Erreur à la ligne ${erreur.ligne}` : 'Programme terminé', erreur: erreur && { ...erreur, chemin: this.cheminLance } })
      this.cheminLance = null
      // L'élève qui écrit une commande n'est pas interrompu : la barre du bas et l'onglet lui montrent l'erreur.
      if (erreur && !this.etat.commande) this.montrerBas('console')
    } else if (annonce.genre === 'finCommande') {
      const { numero, erreur } = annonce
      this.changer({ commandes: this.etat.commandes.map((c) => (c.id === numero ? { ...c, reussie: !erreur && peutServir(c.texte) } : c)) })
      const ratee = erreur && this.etat.commandes.find((c) => c.id === numero)
      // On rend la commande ratée pour que l'élève la corrige au lieu de tout retaper.
      if (ratee && !this.etat.commande) this.changer({ commande: ratee.texte })
    }
  }

  private erreurActuelle(erreur: ErreurAffichee): ErreurAffichee {
    const { correctif } = erreur
    return {
      ...erreur, ligne: this.ligneActuelle(erreur.ligne), debut: this.positionActuelle(erreur.debut), fin: this.positionActuelle(erreur.fin),
      correctif: correctif && { ...correctif, debut: this.positionActuelle(correctif.debut), fin: this.positionActuelle(correctif.fin) },
    }
  }

  // ----- Console et commandes -----

  private commande = (numero: number, texte: string, reussie = false) => creerEntree(numero, { genre: 'commande', texte, essai: numero }, { reussie })

  /** Range chaque message : les commandes essayées d'un côté, le programme de l'autre. */
  private noter(messages: MessageConsole[]) {
    // Si l'élève a écrit pendant que le mode construction déplaçait des objets, on ne sait plus où sont les lignes.
    const base = this.intact ? (this.etat.programmes[this.cheminConsole ?? '']?.contenu ?? null) : this.retouches.length ? null : this.contenuLance
    const entrees = messages.map((m) => {
      const erreur = m.erreur && m.dans === 'programme' ? this.erreurActuelle(m.erreur) : m.erreur
      return creerEntree(++this.compteur, { ...m, ...(erreur ? { erreur } : {}) }, {
        ...(m.ligne ? { chemin: this.cheminConsole, ligne: this.ligneActuelle(m.ligne) } : {}),
        // Le programme a changé pendant qu'il tournait : cette erreur parle de l'ancien.
        passee: m.genre === 'erreur' && m.essai === undefined && !this.intact && this.cheminConsole !== null,
        base,
      })
    })
    const essais = entrees.filter((e) => e.essai !== null)
    const autres = entrees.filter((e) => e.essai === null)
    if (essais.length) this.changer({ commandes: ajouter(this.etat.commandes, essais) })
    if (autres.length) this.changer({ console: ajouter(this.etat.console, autres), nouveau: this.etat.bas !== 'console' })
  }

  montrerConsole(changement: Partial<Etat> = {}) {
    this.changer({ bas: 'console', nouveau: false, ...changement })
  }

  /** Choisir un onglet, ou avoir quelque chose à y lire, rouvre le panneau réduit. */
  montrerBas(bas: Etat['bas'], changement: Partial<Etat> = {}) {
    this.changer({ bas, ...(bas === 'console' ? { nouveau: false } : {}), ...(this.etat.tailleBas === 'replie' ? { tailleBas: 'normal' as const } : {}), ...changement })
  }

  /** Depuis la barre du bas, où que l'on soit. */
  async ouvrirConsole() {
    if (!this.programmeActif) {
      const chemin = this.cheminConsole ?? this.ecranDe ?? this.etat.onglets.findLast((o) => this.etat.programmes[o])
      if (chemin) await this.ouvrir(chemin)
    }
    this.montrerBas('console', { filtre: 'tout', cherche: '' })
  }

  /** Ouvre le fichier d'une ligne de la console, à l'endroit dont elle parle. */
  async allerA(entree: Entree) {
    const { chemin } = entree
    if (!chemin || !entree.ligne) return
    this.passerEnAvance()
    await this.ouvrir(chemin)
    if (this.etat.programmes[chemin]) this.editeur?.montrerLigne(chemin, this.ligneDe(entree) ?? entree.ligne)
  }

  /** Où est maintenant la ligne dont parle ce message, ou null si elle a changé ou disparu. */
  ligneDe({ chemin, ligne, base }: Entree): number | null {
    const contenu = chemin && this.etat.programmes[chemin]?.contenu
    if (!ligne || base === null || typeof contenu !== 'string') return null
    if (contenu === base) return ligne
    if (this.suivi?.base !== base || this.suivi.contenu !== contenu) this.suivi = { base, contenu, places: new Map() }
    const { places } = this.suivi
    if (!places.has(ligne)) places.set(ligne, suivreLigne(base, contenu, ligne))
    return places.get(ligne)!
  }

  /** La correction proposée, à sa place dans le programme d'aujourd'hui. Null si la ligne fautive a changé. */
  private correctifActuel(e: Entree) {
    const correctif = e.erreur?.correctif
    const ligne = this.ligneDe(e)
    if (!correctif || !ligne || !e.ligne) return null
    const contenu = this.etat.programmes[e.chemin!]!.contenu
    if (contenu === e.base) return correctif
    const avant = debutDeLigne(e.base!, e.ligne)
    // Une correction qui dépasse de sa ligne n'est sûre que dans le programme d'origine.
    if (correctif.debut < avant || correctif.fin > avant + e.base!.split('\n')[e.ligne - 1]!.length) return null
    const decalage = debutDeLigne(contenu, ligne) - avant
    return { ...correctif, debut: correctif.debut + decalage, fin: correctif.fin + decalage }
  }

  peutCorriger = (e: Entree) => !!e.erreur?.correctif && (e.dans === 'commande' || (e.dans === 'programme' && this.correctifActuel(e) !== null))

  /** Applique la correction proposée sous l'erreur. */
  async corriger(entree: Entree) {
    const correctif = entree.erreur?.correctif
    if (!correctif || !this.peutCorriger(entree)) return
    if (entree.dans === 'commande') {
      const commande = this.etat.commandes.find((c) => c.id === entree.essai)?.texte
      if (commande !== undefined) this.preparer(commande.slice(0, correctif.debut) + correctif.texte + commande.slice(correctif.fin))
      return
    }
    await this.ouvrir(entree.chemin!)
    const actuel = this.correctifActuel(entree)
    if (!actuel) return
    this.editeur?.modifier(entree.chemin!, [actuel])
    this.changer({ erreur: null, dit: 'Corrigé : tu peux exécuter à nouveau' })
  }

  viderBas() {
    this.changer(this.etat.bas === 'console' ? { console: [], plis: {} } : { commandes: [] })
  }

  /** `seul` : le programme s'est arrêté de lui-même, sans que l'élève l'ait demandé. */
  private moteurPerdu(seul: boolean) {
    this.dernierPlacement = 0
    this.changer({ ...this.sortieConstruction(), choisi: null, marche: 'repos', ligne: null, scene: [], fenetres: [], dialogue: null, clavier: false, titre: null, dit: 'Programme arrêté' })
    if (seul) {
      this.noter([{ genre: 'erreur', texte: 'ce programme a demandé trop de mémoire : Tangara l\'a arrêté', aide: 'Vérifie que tes boucles et tes fonctions s\'arrêtent bien.' }])
      this.montrerBas('console')
    }
    this.cheminLance = null
  }

  // ----- Aide à l'écriture -----

  /** Écrit la commande qui montre cette image ou cette vidéo, ou qui charge ce son. */
  async insererMedia(media: Fiche) {
    const programme = this.programmeActif ?? this.etat.programmes[this.ecranDe ?? this.etat.onglets.findLast((o) => this.etat.programmes[o]) ?? '']
    const dossier = programme?.dossier ?? this.etat.racine?.chemin
    const suite = dossier ? await this.pont.nommer(dossier, media.chemin) : null
    if (suite === null) return this.changer({ avis: attention(`${media.nom} est trop loin`, 'Range ce fichier dans le dossier de ton programme, ou dans un de ses dossiers, pour pouvoir l\'utiliser.') })
    await this.inserer(`${nomDeVariable(media.nom, programme?.contenu ?? '')} = new ${estSon(media.nom) ? 'Son' : estVideo(media.nom) ? 'Projecteur' : 'Image'}(${JSON.stringify(suite)});`)
  }

  /** Ajoute une commande à la fin du programme. */
  async inserer(commande: string) {
    const ligne = /[;}]\s*$/.test(commande) ? commande : `${commande};`
    // Depuis une fiche ou une image, la commande va dans le dernier programme utilisé.
    if (!this.programmeActif) {
      const dernier = this.ecranDe ?? this.etat.onglets.findLast((o) => this.etat.programmes[o])
      if (dernier) this.montrer(dernier)
    }
    const programme = this.programmeActif
    if (!programme) return this.etat.mode === 'simplifie' ? this.nouveauProgramme(`${ligne}\n`) : this.nouveau(`${ligne}\n`)
    const fin = programme.contenu.trimEnd().length
    this.editeur?.modifier(programme.chemin, [{ debut: fin, fin: programme.contenu.length, texte: `${fin ? '\n' : ''}${ligne}\n` }])
    if (this.etat.mode === 'simplifie') this.changer({ dit: 'Commande ajoutée au programme' })
    this.viser()
  }

  // ----- Fenêtre et réglages -----

  regler(changement: Partial<Reglages>) {
    this.changer({ reglages: { ...this.etat.reglages, ...changement } })
    if (changement.volume !== undefined) for (const sono of this.bruits.keys()) sono.reglerForce(changement.volume / 100)
    if (changement.enregistrer) void this.toutEnregistrer()
    this.prevoirSession()
  }

  finirEtape(numero: number) {
    this.changer({ etapesFaites: [...new Set([...this.etat.etapesFaites, numero])] })
    this.prevoirSession()
  }

  /** Rien n'est relancé : l'écran, le programme, la console et les commandes restent. */
  async changerMode(mode: Mode) {
    if (mode === this.etat.mode) return
    if (mode === 'avance') {
      this.passerEnAvance()
      return this.viser()
    }
    if (!this.programmeActif) {
      const dernier = this.ecranDe ?? this.etat.onglets.findLast((o) => this.etat.programmes[o]) ?? this.etat.recents[0]
      if (dernier) await this.ouvrir(dernier)
    }
    this.editeur?.nePlusViser()
    this.changer({ mode, recherche: null, reprise: null })
    this.prevoirSession()
  }

  chercherIci(remplacer: boolean) {
    this.passerEnAvance()
    this.editeur?.chercher(remplacer)
  }

  montrerRecherche() {
    this.montrerPanneau('recherche')
    this.changer({ partout: { ...this.etat.partout, vise: this.etat.partout.vise + 1 } })
    // Les programmes ont pu changer depuis la dernière recherche.
    void this.chercherPartout(this.etat.partout.texte)
  }

  private rangRecherche = 0
  /** Le texte des programmes ouverts vient d'ici : il n'est peut-être pas encore enregistré. */
  async chercherPartout(texte: string) {
    const rang = ++this.rangRecherche
    this.changer({ partout: { ...this.etat.partout, texte } })
    if (!texte.trim()) return this.changer({ partout: { ...this.etat.partout, trouves: [], partiel: false } })
    const ailleurs = await this.pont.chercher(texte, Object.keys(this.etat.programmes)).catch(() => [])
    if (rang !== this.rangRecherche) return
    const ici = Object.values(this.etat.programmes).map(({ nom, chemin, contenu }): ProgrammeTrouve => ({ nom, chemin, lignes: lignesAvec(contenu, texte) }))
    this.changer({ partout: { ...this.etat.partout, trouves: [...ici.filter((p) => p.lignes.length > 0), ...(ailleurs ?? [])], partiel: ailleurs === null } })
  }

  async allerAuMot(chemin: string, { ligne, debut, fin }: LigneTrouvee) {
    await this.ouvrir(chemin)
    if (this.etat.programmes[chemin]) this.editeur?.montrerLigne(chemin, ligne, { debut, fin })
  }

  private passerEnAvance() {
    if (this.etat.mode === 'avance') return
    this.quitterConstruction()
    this.changer({ mode: 'avance', recherche: null })
    this.prevoirSession()
  }

  /** En mode simplifié, le programme n'est pas affiché : le clavier reste où il est. */
  private viser() {
    if (this.programmeActif && this.etat.mode === 'avance') this.editeur?.viser()
  }

  /** Null : la largeur de départ. */
  reglerColonne(colonne: Colonne, largeur: number | null) {
    this.changer(colonne === 'cote' ? { largeurCote: largeur } : { largeurEcran: largeur })
    this.prevoirSession()
  }

  fermerColonne(colonne: Colonne) {
    if (colonne === 'cote') this.basculerPanneau(this.etat.panneau)
    else this.rangerEcran(true)
  }

  /** Un clic sur le panneau déjà ouvert ferme la colonne. Sans nom, elle se rouvre sur le dernier. */
  basculerPanneau(panneau: Panneau | null = this.etat.panneau) {
    const ouvert = this.etat.panneau
    if (ouvert) this.dernierPanneau = ouvert
    this.changer({ panneau: ouvert && ouvert === panneau ? null : (panneau ?? this.dernierPanneau) })
  }

  rangerEcran(ecranRange: boolean) {
    this.changer({ ecranRange })
    this.prevoirSession()
  }
}

const REFUS = 'Ouverture impossible'
const attention = (titre: string, texte: string): Avis => ({ genre: 'attention', titre, texte })

function heureActuelle(): string {
  return new Date().toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function tousLesFichiers(dossier: Dossier): Fiche[] {
  return [...dossier.fichiers, ...dossier.dossiers.flatMap(tousLesFichiers)]
}

/** Les dossiers à traverser depuis la racine pour arriver à un dossier, lui compris. Null s'il est ailleurs. */
export function cheminVers(racine: Dossier, dossier: string): string[] | null {
  if (racine.chemin === dossier) return [dossier]
  for (const d of racine.dossiers) {
    const suite = cheminVers(d, dossier)
    if (suite) return [racine.chemin, ...suite]
  }
  return null
}

const ficheDe = (chemin: string | null) => (chemin?.startsWith(FICHE) ? ficheParNom(chemin.slice(FICHE.length)) : undefined)
