import { ErreurTangara, nomProche } from './erreurs'
import { Caractere, enTexte, estNombre, LONGUEUR_TEXTE_MAX, nomDuGenre, Reel, Tableau, versNombre, type Valeur } from './valeurs'

type Fonction = (...valeurs: Valeur[]) => Valeur

function nombre(v: Valeur | undefined): number {
  if (v !== undefined && estNombre(v)) return versNombre(v)
  throw new ErreurTangara('il faut un nombre ici', `Tu donnes ${nomDuGenre(v)}.`)
}

function entier(v: Valeur | undefined): number {
  const n = nombre(v)
  if (Number.isInteger(n)) return n
  throw new ErreurTangara('il faut un nombre entier ici', `${n} a une virgule.`)
}

function texte(v: Valeur | undefined): string {
  if (typeof v === 'string') return v
  if (v instanceof Caractere) return v.c
  throw new ErreurTangara('il faut un texte ici', `Tu donnes ${nomDuGenre(v)}. Un texte s'écrit entre guillemets.`)
}

const reel = (f: (...x: number[]) => number): Fonction => (...v) => new Reel(f(...v.map(nombre)))

/** Garde le genre du résultat : max(2, 3) donne 3, et max(2, 3.0) donne 3.0. */
const memeGenre = (f: (...x: number[]) => number): Fonction => (...v) => {
  const resultat = f(...v.map(nombre))
  if (v.some((x) => x instanceof Reel)) return new Reel(resultat, !v.some((x) => x instanceof Reel && !x.court))
  return v.some((x) => typeof x === 'bigint') ? BigInt(resultat) : resultat | 0
}

function nombreDepuisTexte(t: Valeur | undefined, entierSeulement: boolean): number {
  const ecrit = texte(t).trim()
  const modele = entierSeulement ? /^[+-]?\d+$/ : /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/
  if (!modele.test(ecrit)) throw new ErreurTangara(`"${ecrit}" n'est pas un nombre${entierSeulement ? ' entier' : ''}`, 'Le texte doit contenir seulement des chiffres.')
  return Number(ecrit)
}

export function lireEntier(t: Valeur | undefined): number {
  const n = nombreDepuisTexte(t, true)
  if (n > 2147483647 || n < -2147483648) throw new ErreurTangara('ce nombre est trop grand', 'Un nombre entier va jusqu\'à 2147483647.')
  return n
}

interface Outil {
  fonctions: Record<string, { taille: number[]; appel: Fonction }>
  constantes: Record<string, Valeur>
}

const f = (taille: number | number[], appel: Fonction) => ({ taille: Array.isArray(taille) ? taille : [taille], appel })

/** Les quelques classes de Java utiles à un élève. */
export const OUTILS_JAVA: Record<string, Outil> = {
  Math: {
    fonctions: {
      random: f(0, () => new Reel(Math.random())),
      abs: f(1, memeGenre(Math.abs)),
      max: f(2, memeGenre(Math.max)),
      min: f(2, memeGenre(Math.min)),
      sqrt: f(1, reel(Math.sqrt)),
      pow: f(2, reel(Math.pow)),
      floor: f(1, reel(Math.floor)),
      ceil: f(1, reel(Math.ceil)),
      round: f(1, (v) => BigInt(Math.floor(nombre(v) + 0.5))),
      sin: f(1, reel(Math.sin)),
      cos: f(1, reel(Math.cos)),
      tan: f(1, reel(Math.tan)),
      atan2: f(2, reel(Math.atan2)),
      toRadians: f(1, reel((x) => (x * Math.PI) / 180)),
      toDegrees: f(1, reel((x) => (x * 180) / Math.PI)),
    },
    constantes: { PI: new Reel(Math.PI), E: new Reel(Math.E) },
  },
  Integer: {
    fonctions: { parseInt: f(1, lireEntier), valueOf: f(1, lireEntier), toString: f(1, (v) => enTexte(v ?? null)) },
    constantes: { MAX_VALUE: 2147483647, MIN_VALUE: -2147483648 },
  },
  Double: {
    fonctions: { parseDouble: f(1, (v) => new Reel(nombreDepuisTexte(v, false))), toString: f(1, (v) => enTexte(v ?? null)) },
    constantes: {},
  },
  String: { fonctions: { valueOf: f(1, (v) => enTexte(v ?? null)) }, constantes: {} },
}

const TYPE_TEXTE = { nom: 'String', simple: false, dimensions: 0, debut: 0, fin: 0 }

function dansLeTexte(t: string, position: number, max: number): number {
  if (position >= 0 && position <= max) return position
  throw new ErreurTangara(`la position ${position} est hors du texte`, `Ce texte a ${t.length} caractères : les positions vont de 0 à ${t.length - 1}.`)
}

const METHODES_TEXTE: Record<string, { taille: number[]; appel: (t: string, v: Valeur[]) => Valeur }> = {
  length: { taille: [0], appel: (t) => t.length },
  isEmpty: { taille: [0], appel: (t) => t === '' },
  charAt: { taille: [1], appel: (t, v) => new Caractere(t[dansLeTexte(t, entier(v[0]), t.length - 1)]!) },
  substring: {
    taille: [1, 2],
    appel: (t, v) => {
      const debut = dansLeTexte(t, entier(v[0]), t.length)
      const fin = v.length > 1 ? dansLeTexte(t, entier(v[1]), t.length) : t.length
      if (fin < debut) throw new ErreurTangara('la fin est avant le début', 'Donne d\'abord la position de début, puis celle de fin.')
      return t.slice(debut, fin)
    },
  },
  equals: { taille: [1], appel: (t, v) => t === v[0] },
  equalsIgnoreCase: { taille: [1], appel: (t, v) => typeof v[0] === 'string' && t.toLowerCase() === v[0].toLowerCase() },
  compareTo: {
    taille: [1],
    appel: (t, v) => {
      const autre = texte(v[0])
      for (let i = 0; i < Math.min(t.length, autre.length); i++) {
        const ecart = t.charCodeAt(i) - autre.charCodeAt(i)
        if (ecart !== 0) return ecart
      }
      return t.length - autre.length
    },
  },
  indexOf: { taille: [1, 2], appel: (t, v) => t.indexOf(texte(v[0]), v.length > 1 ? entier(v[1]) : 0) },
  lastIndexOf: { taille: [1], appel: (t, v) => t.lastIndexOf(texte(v[0])) },
  contains: { taille: [1], appel: (t, v) => t.includes(texte(v[0])) },
  startsWith: { taille: [1], appel: (t, v) => t.startsWith(texte(v[0])) },
  endsWith: { taille: [1], appel: (t, v) => t.endsWith(texte(v[0])) },
  toUpperCase: { taille: [0], appel: (t) => t.toUpperCase() },
  toLowerCase: { taille: [0], appel: (t) => t.toLowerCase() },
  trim: { taille: [0], appel: (t) => t.trim() },
  toString: { taille: [0], appel: (t: string) => t },
  concat: {
    taille: [1],
    appel: (t, v) => {
      limiter(t.length + texte(v[0]).length)
      return t + texte(v[0])
    },
  },
  replace: {
    taille: [2],
    appel: (t, v) => {
      const avant = texte(v[0])
      const apres = texte(v[1])
      const nombreFois = avant === '' ? t.length + 1 : t.split(avant).length - 1
      limiter(t.length + nombreFois * apres.length)
      return t.replaceAll(avant, () => apres)
    },
  },
  split: { taille: [1], appel: (t, v) => new Tableau(TYPE_TEXTE, t.split(texte(v[0]))) },
}

function limiter(longueur: number) {
  if (longueur > LONGUEUR_TEXTE_MAX) throw new ErreurTangara('ce texte devient beaucoup trop long', 'Vérifie que ta boucle s\'arrête bien.')
}

function verifierTaille(nom: string, tailles: number[], recu: number) {
  if (tailles.includes(recu)) return
  const attendu = tailles.join(' ou ')
  throw new ErreurTangara(`${nom} attend ${attendu} valeur${tailles.at(-1)! > 1 ? 's' : ''}`, `Tu en donnes ${recu}.`)
}

export function appelerSurTexte(t: string, nom: string, valeurs: Valeur[]): Valeur {
  const methode = Object.hasOwn(METHODES_TEXTE, nom) ? METHODES_TEXTE[nom] : undefined
  if (!methode) throw commandeInconnue(nom, 'un texte', Object.keys(METHODES_TEXTE))
  verifierTaille(nom, methode.taille, valeurs.length)
  return methode.appel(t, valeurs)
}

export function appelerOutilJava(outil: string, nom: string, valeurs: Valeur[]): Valeur {
  const fonctions = OUTILS_JAVA[outil]!.fonctions
  const fonction = Object.hasOwn(fonctions, nom) ? fonctions[nom] : undefined
  if (!fonction) throw commandeInconnue(nom, outil, Object.keys(fonctions))
  verifierTaille(nom, fonction.taille, valeurs.length)
  return fonction.appel(...valeurs)
}

export function commandeInconnue(nom: string, proprietaire: string, connues: string[]): ErreurTangara {
  const proche = nomProche(nom, connues)
  return new ErreurTangara(`${proprietaire} ne connaît pas ${nom}`, proche ? `Tu voulais peut-être écrire ${proche}.` : 'Vérifie le nom de la commande.')
}
