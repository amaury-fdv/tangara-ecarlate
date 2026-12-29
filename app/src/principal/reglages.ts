import { sansAccents } from '../langage'

/** Tous les réglages. Une ligne ici suffit pour qu'un réglage soit montré, gardé et vérifié ; il reste à l'appliquer. */

export interface Reglages {
  retraitAuto: boolean
  retrait: number
  fermer: boolean
  aide: boolean
  explications: boolean
  fautes: boolean
  theme: 'sombre' | 'clair'
  /** En pour cent. */
  zoom: number
  taille: number
  numeros: boolean
  guides: boolean
  repli: boolean
  apercu: boolean
  tailleConsole: number
  heures: boolean
  volume: number
  depart: 'dernier' | 'simplifie' | 'avance'
  rouvrir: boolean
  enregistrer: boolean
}

type Valeur = { [C in keyof Reglages]: Reglages[C] }[keyof Reglages]
type Sorte = { choix?: undefined; min?: undefined } | { choix: readonly (readonly [valeur: string | number, nom: string])[]; min?: undefined } | { choix?: undefined; min: number; max: number; pas: number; unite: string }

export type Reglage = { cle: keyof Reglages; nom: string; aide: string; /** Autres mots pour le trouver. */ mots?: string } & Sorte

export const REGLAGES_DEPART: Reglages = {
  retraitAuto: true, retrait: 4, fermer: true, aide: true, explications: true, fautes: true,
  theme: 'sombre', zoom: 100, taille: 14, numeros: true, guides: true, repli: false, apercu: true,
  tailleConsole: 12, heures: true, volume: 100, depart: 'dernier', rouvrir: true, enregistrer: true,
}

/** Au-delà de 150 %, les cartes n'ont plus leur place sur un petit écran. */
export const ZOOMS = [70, 80, 90, 100, 110, 125, 150]

/** Le zoom d'à côté. Au bout de la liste, il ne change plus. */
export const zoomVoisin = (zoom: number, sens: 1 | -1) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + sens))]!

export const CATEGORIES: { nom: string; reglages: Reglage[] }[] = [
  {
    nom: 'Écriture du code', reglages: [
      { cle: 'retraitAuto', nom: 'Indentation automatique', aide: 'Les lignes entre accolades se décalent toutes seules, quand tu écris et quand tu colles du code.', mots: 'indenter retrait espaces ranger aligner décaler mise en forme' },
      { cle: 'retrait', nom: 'Largeur de l\'indentation', aide: 'Le nombre d\'espaces ajoutés à chaque décalage, et par la touche Tab.', choix: [[2, '2 espaces'], [3, '3 espaces'], [4, '4 espaces'], [8, '8 espaces']], mots: 'indenter retrait tabulation tabuler espaces décaler' },
      { cle: 'fermer', nom: 'Fermer les parenthèses et les guillemets', aide: 'Quand tu ouvres une parenthèse, une accolade ou un guillemet, Tangara écrit aussi celui qui le ferme.', mots: 'crochets accolades automatique compléter' },
      { cle: 'aide', nom: 'Suggestions pendant l\'écriture', aide: 'Une liste propose les objets et les commandes dès les premières lettres.', mots: 'aide complétion autocomplétion compléter proposer proposition deviner' },
      { cle: 'explications', nom: 'Explications sous la souris', aide: 'Laisse la souris sur une commande : Tangara dit à quoi elle sert et montre un exemple.', mots: 'aide bulle survol info documentation' },
      { cle: 'fautes', nom: 'Souligner les fautes', aide: 'Une faute d\'écriture est soulignée en rouge avant même d\'exécuter le programme.', mots: 'aide erreurs corriger correction orthographe rouge' },
    ],
  },
  {
    nom: 'Affichage', reglages: [
      { cle: 'theme', nom: 'Thème', aide: 'Les couleurs de Tangara. Le thème clair se lit mieux au tableau.', choix: [['sombre', 'Sombre'], ['clair', 'Clair']], mots: 'couleurs colorer noir blanc sombre clair nuit jour apparence' },
      { cle: 'zoom', nom: 'Zoom de l\'interface', aide: 'Agrandit ou réduit tout Tangara : le texte, les menus, les boutons et l\'écran.', choix: ZOOMS.map((z) => [z, `${z} %`] as const), mots: 'taille texte police lettres grand gros petit agrandir réduire échelle loupe' },
      { cle: 'taille', nom: 'Taille du code', aide: 'La taille des lettres dans l\'éditeur.', min: 10, max: 40, pas: 1, unite: 'pixels', mots: 'texte police lettres caractères zoom grand petit agrandir' },
      { cle: 'numeros', nom: 'Afficher les numéros de ligne', aide: 'Les erreurs de la console donnent le numéro de la ligne.', mots: 'numéroter compter' },
      { cle: 'guides', nom: 'Traits d\'indentation', aide: 'De fins traits verticaux montrent où commence et où finit chaque bloc.', mots: 'retrait lignes indenter' },
      { cle: 'repli', nom: 'Retour à la ligne', aide: 'Une ligne trop longue continue dessous, au lieu de sortir de l\'éditeur.', mots: 'couper longue replier largeur' },
      { cle: 'apercu', nom: 'Vue d\'ensemble', aide: 'Montre tout le programme en miniature à droite, pour s\'y déplacer vite.', mots: 'minimap miniature carte plan défiler' },
    ],
  },
  {
    nom: 'Console et sons', reglages: [
      { cle: 'tailleConsole', nom: 'Taille du texte de la console', aide: 'Compte aussi pour l\'onglet Commandes.', min: 12, max: 30, pas: 1, unite: 'pixels', mots: 'texte police lettres caractères zoom grand petit agrandir messages' },
      { cle: 'heures', nom: 'Afficher l\'heure des messages', aide: 'Chaque ligne de la console commence par l\'heure où elle est arrivée.', mots: 'date temps horloge' },
      { cle: 'volume', nom: 'Volume des sons', aide: 'Pour tous les programmes et toutes les démos. À 0, Tangara est muet.', min: 0, max: 100, pas: 5, unite: '%', mots: 'bruit musique muet silence haut-parleur audio couper' },
    ],
  },
  {
    nom: 'Démarrage et fichiers', reglages: [
      { cle: 'depart', nom: 'Mode au démarrage', aide: 'Après 60 jours sans être utilisé, Tangara revient au mode simplifié.', choix: [['dernier', 'Le dernier utilisé'], ['simplifie', 'Simplifié'], ['avance', 'Avancé']], mots: 'ouvrir ouverture lancer commencer débutant' },
      { cle: 'rouvrir', nom: 'Rouvrir mon dernier programme au démarrage', aide: 'Sinon, Tangara s\'ouvre sur la page Bienvenue.', mots: 'ouvrir ouverture lancer reprendre récent session fichier' },
      { cle: 'enregistrer', nom: 'Enregistrement automatique', aide: 'Tes programmes s\'enregistrent tout seuls pendant que tu écris. Sinon, ils s\'enregistrent quand tu les exécutes, quand tu les fermes, ou avec Ctrl S.', mots: 'enregistrer sauvegarder sauvegarde garder fichier' },
    ],
  },
]

export const REGLAGES: Reglage[] = CATEGORIES.flatMap((c) => c.reglages)

const net = (texte: string) => sansAccents(texte.toLowerCase())

/** Null si rien n'est cherché. « enregistrer » trouve aussi « enregistrement » : si aucun réglage n'a le mot entier, son début suffit. */
export function chercherReglages(texte: string): Set<Reglage> | null {
  const mots = net(texte).split(/\s+/).filter(Boolean)
  if (mots.length === 0) return null
  const avec = (cherches: string[]) => new Set(CATEGORIES.flatMap((c) => c.reglages.filter((r) => {
    const dedans = net(`${r.nom} ${r.aide} ${r.mots ?? ''} ${c.nom} ${r.choix?.map(([, nom]) => nom).join(' ') ?? ''}`)
    return cherches.every((m) => dedans.includes(m))
  })))
  const exacts = avec(mots)
  return exacts.size > 0 ? exacts : avec(mots.map((m) => m.slice(0, Math.max(5, m.length - 3))))
}

function convient(r: Reglage, valeur: unknown): valeur is Valeur {
  if (r.choix) return r.choix.some(([v]) => v === valeur)
  if (r.min !== undefined) return typeof valeur === 'number' && Number.isInteger(valeur) && valeur >= r.min && valeur <= r.max
  return typeof valeur === 'boolean'
}

/** Une valeur abîmée, ou d'une autre version, reprend sa valeur d'origine. */
/** Les valeurs de départ de l'ancienne interface. Celles que l'élève n'a jamais changées prennent les nouvelles. */
const DEPART_1: Partial<Reglages> = { taille: 16, apercu: false, tailleConsole: 14 }
export function rajeunir(reglages: Reglages): Reglages {
  const anciens = (Object.keys(DEPART_1) as (keyof Reglages)[]).filter((cle) => reglages[cle] === DEPART_1[cle])
  return { ...reglages, ...Object.fromEntries(anciens.map((cle) => [cle, REGLAGES_DEPART[cle]])) }
}

export function verifierReglages(brut: unknown): Reglages {
  const b = (typeof brut === 'object' && brut !== null ? brut : {}) as Record<string, unknown>
  // Avant, un seul réglage décidait des suggestions, des explications et des fautes.
  const ancien = { explications: b.aide, fautes: b.aide, ...b }
  return Object.fromEntries(REGLAGES.map((r) => {
    const valeur = (ancien as Record<string, unknown>)[r.cle]
    return [r.cle, convient(r, valeur) ? valeur : REGLAGES_DEPART[r.cle]]
  })) as unknown as Reglages
}
