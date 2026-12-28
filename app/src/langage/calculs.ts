import { ErreurTangara } from './erreurs'
import { Caractere, enTexte, estNombre, LONGUEUR_TEXTE_MAX, nomDuGenre, Reel, versNombre, type Valeur } from './valeurs'

const VERBES: Record<string, string> = {
  '+': 'additionner', '-': 'soustraire', '*': 'multiplier', '/': 'diviser', '%': 'calculer le reste de',
  '<': 'comparer', '>': 'comparer', '<=': 'comparer', '>=': 'comparer',
}

/** Calcule `a operateur b` avec les règles de Java : 5 / 2 donne 2, et 5 / 2.0 donne 2.5. */
export function calculer(operateur: string, a: Valeur | undefined, b: Valeur | undefined): Valeur {
  if (a === undefined || b === undefined) {
    throw new ErreurTangara('cette commande ne donne pas de valeur', 'On ne peut pas l\'utiliser dans un calcul.')
  }
  if (typeof a === 'number' && typeof b === 'number') return calculerEntiers(operateur, a, b)
  if (operateur === '==') return egaux(a, b)
  if (operateur === '!=') return !egaux(a, b)
  if (operateur === '+' && (typeof a === 'string' || typeof b === 'string')) {
    const resultat = enTexte(a) + enTexte(b)
    if (resultat.length > LONGUEUR_TEXTE_MAX) throw new ErreurTangara('ce texte devient beaucoup trop long', 'Vérifie que ta boucle s\'arrête bien.')
    return resultat
  }
  if (typeof a === 'boolean' && typeof b === 'boolean' && ['&', '|', '^'].includes(operateur)) {
    return operateur === '&' ? a && b : operateur === '|' ? a || b : a !== b
  }
  if (estNombre(a) && estNombre(b)) {
    if (a instanceof Reel || b instanceof Reel) return calculerReels(operateur, versNombre(a), versNombre(b), !estDouble(a) && !estDouble(b))
    if (typeof a === 'bigint' || typeof b === 'bigint') return calculerLongs(operateur, versLong(a), versLong(b))
    return calculerEntiers(operateur, versNombre(a), versNombre(b))
  }
  const coupable = estNombre(a) ? b : a
  const aide = typeof coupable === 'string'
    ? 'Un texte entre guillemets n\'est pas un nombre. Seul + accepte les textes, pour les coller.'
    : `Cette opération a besoin de deux nombres, pas de ${nomDuGenre(coupable)}.`
  throw new ErreurTangara(`impossible de ${VERBES[operateur] ?? 'calculer'} ces deux valeurs`, aide)
}

export function egaux(a: Valeur, b: Valeur): boolean {
  if (a === b) return true
  if (a === null || b === null) return false
  // Un long a plus de chiffres qu'un nombre ordinaire : entre entiers, on compare sans arrondir.
  if (estNombre(a) && estNombre(b)) return a instanceof Reel || b instanceof Reel ? versNombre(a) === versNombre(b) : versLong(a) === versLong(b)
  return false
}

const estDouble = (v: Valeur) => v instanceof Reel && !v.court

function versLong(v: number | bigint | Reel | Caractere): bigint {
  return typeof v === 'bigint' ? v : BigInt(versNombre(v))
}

function divisionParZero(): ErreurTangara {
  return new ErreurTangara('on ne peut pas diviser par zéro', 'Vérifie la valeur qui se trouve après le signe / ou %.')
}

function calculerEntiers(operateur: string, a: number, b: number): Valeur {
  switch (operateur) {
    case '+': return (a + b) | 0
    case '-': return (a - b) | 0
    case '*': return Math.imul(a, b)
    case '/':
      if (b === 0) throw divisionParZero()
      return (a / b) | 0
    case '%':
      if (b === 0) throw divisionParZero()
      return (a % b) | 0
    case '<': return a < b
    case '>': return a > b
    case '<=': return a <= b
    case '>=': return a >= b
    case '==': return a === b
    case '!=': return a !== b
    case '&': return a & b
    case '|': return a | b
    case '^': return a ^ b
    case '<<': return a << b
    case '>>': return a >> b
    case '>>>': return (a >>> b) | 0
  }
  throw new Error(`opérateur inconnu : ${operateur}`)
}

function calculerReels(operateur: string, a: number, b: number, court: boolean): Valeur {
  switch (operateur) {
    case '+': return new Reel(a + b, court)
    case '-': return new Reel(a - b, court)
    case '*': return new Reel(a * b, court)
    case '/': return new Reel(a / b, court)
    case '%': return new Reel(a % b, court)
    case '<': return a < b
    case '>': return a > b
    case '<=': return a <= b
    case '>=': return a >= b
  }
  throw new ErreurTangara(`${operateur} ne marche qu'avec des nombres entiers`, 'Enlève les nombres à virgule de ce calcul.')
}

function calculerLongs(operateur: string, a: bigint, b: bigint): Valeur {
  const long = (v: bigint) => BigInt.asIntN(64, v)
  switch (operateur) {
    case '+': return long(a + b)
    case '-': return long(a - b)
    case '*': return long(a * b)
    case '/':
      if (b === 0n) throw divisionParZero()
      return long(a / b)
    case '%':
      if (b === 0n) throw divisionParZero()
      return a % b
    case '<': return a < b
    case '>': return a > b
    case '<=': return a <= b
    case '>=': return a >= b
    case '&': return long(a & b)
    case '|': return long(a | b)
    case '^': return long(a ^ b)
    case '<<': return long(a << (b & 63n))
    case '>>': return long(a >> (b & 63n))
    case '>>>': return long(BigInt.asUintN(64, a) >> (b & 63n))
  }
  throw new Error(`opérateur inconnu : ${operateur}`)
}

export function calculerUnaire(operateur: '+' | '-' | '!' | '~', v: Valeur | undefined): Valeur {
  if (operateur === '!') {
    if (typeof v === 'boolean') return !v
    throw new ErreurTangara('! s\'utilise devant une condition', `Ici il y a ${nomDuGenre(v)}.`)
  }
  if (v === undefined || !estNombre(v)) throw new ErreurTangara(`${operateur} s'utilise devant un nombre`, `Ici il y a ${nomDuGenre(v)}.`)
  if (operateur === '+') return v instanceof Caractere ? versNombre(v) : v
  if (operateur === '-') {
    if (v instanceof Reel) return new Reel(-v.v, v.court)
    if (typeof v === 'bigint') return BigInt.asIntN(64, -v)
    return -versNombre(v) | 0
  }
  if (typeof v === 'bigint') return ~v
  if (v instanceof Reel) throw new ErreurTangara('~ ne marche qu\'avec des nombres entiers', 'Enlève la virgule de ce nombre.')
  return ~versNombre(v)
}
