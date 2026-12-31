import { ErreurTangara } from './erreurs'
import type { TypeEcrit } from './arbre'

/** Nombre à virgule. Les entiers sont de simples `number`, pour distinguer 5 de 5.0 comme en Java. */
export class Reel {
  readonly v: number
  /** Vrai pour un float de Java, moins précis qu'un double. */
  readonly court: boolean
  constructor(v: number, court = false) {
    this.v = court ? Math.fround(v) : v
    this.court = court
  }
}

/** Un caractère entre apostrophes : 'a'. */
export class Caractere {
  readonly c: string
  constructor(c: string) {
    this.c = c
  }
}

export class Tableau {
  readonly type: TypeEcrit
  readonly elements: Valeur[]
  /** `type` est le type des éléments ; ses dimensions sont celles des éléments. */
  constructor(type: TypeEcrit, elements: Valeur[]) {
    this.type = type
    this.elements = elements
  }
}

/** Objet Tangara créé par l'élève (Personnage, Bouton) ou fourni (tangara, écran, outils). */
export interface Objet {
  readonly classe: Classe
  /** Les objets et les textes rangés dans celui-ci. */
  objetsRanges?(): readonly Valeur[]
  /** Ce qu'il faut attendre après sa création, avant la commande suivante. */
  readonly pret?: Attente | null
}

export type TypeParametre = 'entier' | 'nombre' | 'texte' | 'booleen' | 'tout'

export interface ParametreNatif {
  nom: string
  type: TypeParametre
}

/** Demande de pause renvoyée par une commande : l'interpréteur attend sans bloquer. */
export class Attente {
  readonly ms: number
  /** Si elle est donnée, l'attente dure jusqu'à ce que cette condition soit vraie, par exemple une réponse de l'élève. */
  readonly finie: (() => boolean) | null
  /** Ce que la commande fait après avoir attendu. */
  readonly suite: (() => Attente | Lancement | void) | null
  constructor(ms: number, finie: (() => boolean) | null = null, suite: (() => Attente | Lancement | void) | null = null) {
    this.ms = ms
    this.finie = finie
    this.suite = suite
  }
}

/** Demande renvoyée par une commande : exécuter un autre programme ici même, avant de continuer. */
export class Lancement {
  readonly source: string
  /** Appelée si ce programme a une erreur : il s'arrête, et celui qui l'a lancé continue. */
  readonly echouer: (erreur: unknown, position: number) => void
  constructor(source: string, echouer: (erreur: unknown, position: number) => void) {
    this.source = source
    this.echouer = echouer
  }
}

/** Une façon d'appeler une commande. Plusieurs signatures peuvent porter le même nom. */
export interface Commande<O = any> {
  /** Nom affiché, avec ses accents. */
  nom: string
  description: string
  parametres: ParametreNatif[]
  /** Texte inséré par l'aide à l'écriture, sans l'objet : avancer(100) */
  exemple: string
  executer: (objet: O, valeurs: any[]) => Valeur | Attente | Lancement | void
}

export interface Classe {
  /** Nom affiché, avec ses accents. */
  nom: string
  description: string
  commandes: Commande[]
  constructeurs: { parametres: ParametreNatif[]; exemple: string }[]
}

export type Valeur = number | bigint | Reel | Caractere | string | boolean | null | Tableau | Objet

export const LONGUEUR_TEXTE_MAX = 1_000_000
export const TAILLE_TABLEAU_MAX = 1_000_000

export function estObjet(v: unknown): v is Objet {
  return typeof v === 'object' && v !== null && 'classe' in v
}

export function estNombre(v: Valeur): v is number | bigint | Reel | Caractere {
  return typeof v === 'number' || typeof v === 'bigint' || v instanceof Reel || v instanceof Caractere
}

/** Valeur numérique ordinaire, pour les calculs à virgule et l'affichage. */
export function versNombre(v: number | bigint | Reel | Caractere): number {
  if (typeof v === 'number') return v
  if (typeof v === 'bigint') return Number(v)
  if (v instanceof Reel) return v.v
  return v.c.charCodeAt(0)
}

/** Le nombre le plus court qui redonne le même float : 0.1, et pas 0.10000000149011612. */
function arrondiCourt(x: number): number {
  for (let chiffres = 1; chiffres < 9; chiffres++) {
    const essai = Number(x.toPrecision(chiffres))
    if (Math.fround(essai) === x) return essai
  }
  return Number(x.toPrecision(9))
}

function reelEnTexte(x: number): string {
  if (Number.isNaN(x)) return 'NaN'
  if (!Number.isFinite(x)) return x > 0 ? 'Infinity' : '-Infinity'
  if (x === 0) return Object.is(x, -0) ? '-0.0' : '0.0'
  const taille = Math.abs(x)
  if (taille >= 1e-3 && taille < 1e7) {
    const texte = String(x)
    return texte.includes('.') ? texte : texte + '.0'
  }
  const [mantisse, exposant] = x.toExponential().split('e') as [string, string]
  return `${mantisse.includes('.') ? mantisse : mantisse + '.0'}E${Number(exposant)}`
}

export function enTexte(v: Valeur | undefined): string {
  if (v === undefined) return ''
  if (v === null) return 'null'
  if (typeof v === 'object') {
    if (v instanceof Reel) return reelEnTexte(v.court && Number.isFinite(v.v) ? arrondiCourt(v.v) : v.v)
    if (v instanceof Caractere) return v.c
    if (v instanceof Tableau) return tableauEnTexte(v, 0, { cases: 1000, lettres: 10_000 })
    return v.classe.nom
  }
  return String(v)
}

/** `reste` est commun à tous les niveaux : un tableau peut contenir cent fois un autre tableau, ou se contenir lui-même. */
function tableauEnTexte(t: Tableau, niveau: number, reste: { cases: number; lettres: number }): string {
  if (niveau > 3) return '{...}'
  const morceaux: string[] = []
  for (const e of t.elements) {
    if (morceaux.length >= 100 || reste.cases <= 0 || reste.lettres <= 0) {
      morceaux.push('...')
      break
    }
    reste.cases--
    const texte = e instanceof Tableau ? tableauEnTexte(e, niveau + 1, reste) : enTexte(e)
    morceaux.push(texte)
    if (!(e instanceof Tableau)) reste.lettres -= texte.length
  }
  return `{${morceaux.join(', ')}}`
}

/** Nom du genre de valeur, dans les mots de l'élève. */
export function nomDuGenre(v: Valeur | undefined): string {
  if (v === undefined) return 'aucune valeur'
  if (v === null) return 'null (rien)'
  if (typeof v === 'number' || typeof v === 'bigint') return 'un nombre entier'
  if (typeof v === 'string') return 'un texte'
  if (typeof v === 'boolean') return 'vrai ou faux'
  if (v instanceof Reel) return 'un nombre à virgule'
  if (v instanceof Caractere) return 'un caractère'
  if (v instanceof Tableau) return 'un tableau'
  return `un objet ${v.classe.nom}`
}

export function typeEnTexte(type: TypeEcrit): string {
  return type.nom + '[]'.repeat(type.dimensions)
}

export function valeurParDefaut(type: TypeEcrit): Valeur {
  if (type.dimensions > 0 || !type.simple) return null
  if (type.nom === 'boolean') return false
  if (type.nom === 'char') return new Caractere('\0')
  if (type.nom === 'long') return 0n
  if (type.nom === 'double' || type.nom === 'float') return new Reel(0, type.nom === 'float')
  return 0
}

const BORNES: Record<string, [number, number]> = { short: [-32768, 32767], byte: [-128, 127] }

function refus(type: TypeEcrit, v: Valeur | undefined): ErreurTangara {
  if (v instanceof Reel && ['int', 'long', 'short', 'byte'].includes(type.nom)) {
    return new ErreurTangara(`${type.nom} garde seulement des nombres entiers`, `${enTexte(v)} a une virgule. Utilise double, ou écris (int) devant la valeur pour couper les décimales.`)
  }
  return new ErreurTangara(`cette valeur ne va pas dans ${typeEnTexte(type)}`, `Tu donnes ${nomDuGenre(v)}. Change la valeur ou le type.`)
}

/** Range une valeur dans une variable typée, avec les conversions que Java fait tout seul. */
export function ranger(v: Valeur | undefined, type: TypeEcrit | null): Valeur {
  if (v === undefined) throw new ErreurTangara('cette commande ne donne pas de valeur', 'On ne peut pas la ranger dans une variable.')
  if (type === null) return v
  if (type.dimensions > 0) {
    if (v === null) return v
    if (v instanceof Tableau && (type.nom === 'Object' || (v.type.nom === type.nom && v.type.dimensions === type.dimensions - 1))) return v
    throw refus(type, v)
  }
  if (!type.simple) {
    if (v === null || type.nom === 'Object') return v
    if (type.nom === 'String' && typeof v === 'string') return v
    if (type.nom === 'Integer' && typeof v === 'number') return v
    if (type.nom === 'Double' && v instanceof Reel) return v
    if (type.nom === 'Boolean' && typeof v === 'boolean') return v
    if (estObjet(v) && nomSimple(v.classe.nom) === type.nom) return v
    throw refus(type, v)
  }
  switch (type.nom) {
    case 'boolean':
      if (typeof v === 'boolean') return v
      break
    case 'char':
      if (v instanceof Caractere) return v
      if (typeof v === 'number' && v >= 0 && v <= 65535) return new Caractere(String.fromCharCode(v))
      break
    case 'double':
      if (estNombre(v)) return v instanceof Reel && !v.court ? v : new Reel(versNombre(v))
      break
    case 'float':
      if (estNombre(v)) return new Reel(versNombre(v), true)
      break
    case 'long':
      if (typeof v === 'bigint') return v
      if (typeof v === 'number') return BigInt(v)
      if (v instanceof Caractere) return BigInt(versNombre(v))
      break
    default: {
      const n = v instanceof Caractere ? versNombre(v) : v
      if (typeof n !== 'number') break
      const bornes = BORNES[type.nom]
      if (!bornes || (n >= bornes[0] && n <= bornes[1])) return n
    }
  }
  throw refus(type, v)
}

/** Conversion demandée par l'élève : (int) 3.7 */
export function convertir(v: Valeur | undefined, type: TypeEcrit): Valeur {
  if (v !== undefined && estNombre(v) && type.simple && type.dimensions === 0 && type.nom !== 'boolean') {
    if (type.nom === 'double' || type.nom === 'float') return ranger(v, type)
    if (type.nom === 'long') return typeof v === 'bigint' ? v : BigInt(borner(versNombre(v), -(2 ** 63), 2 ** 63 - 1024))
    const entier = typeof v === 'bigint' ? Number(BigInt.asIntN(32, v)) : borner(versNombre(v), -2147483648, 2147483647)
    if (type.nom === 'char') return new Caractere(String.fromCharCode(entier & 0xffff))
    if (type.nom === 'short') return (entier << 16) >> 16
    if (type.nom === 'byte') return (entier << 24) >> 24
    return entier
  }
  return ranger(v, type)
}

function borner(x: number, min: number, max: number): number {
  if (Number.isNaN(x)) return 0
  return Math.max(min, Math.min(max, Math.trunc(x)))
}

function nomSimple(nom: string): string {
  return nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}
