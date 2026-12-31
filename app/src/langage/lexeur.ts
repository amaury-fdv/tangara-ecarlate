import { ErreurTangara, sansAccents, type Zone } from './erreurs'

export type GenreJeton = 'nom' | 'motcle' | 'entier' | 'long' | 'reel' | 'texte' | 'caractere' | 'signe' | 'fin'

export interface Jeton extends Zone {
  genre: GenreJeton
  /** Nom sans accents, signe, ou contenu du texte entre guillemets. */
  valeur: string
}

export const MOTS_CLES = new Set([
  'if', 'else', 'while', 'do', 'for', 'switch', 'case', 'default', 'break', 'continue', 'return',
  'new', 'null', 'true', 'false', 'instanceof', 'final',
  'int', 'long', 'short', 'byte', 'float', 'double', 'boolean', 'char', 'void',
  'class', 'interface', 'enum', 'import', 'package', 'try', 'catch', 'finally', 'throw', 'throws',
  'this', 'super', 'static', 'public', 'private', 'protected', 'abstract',
])

const SIGNES = [
  '>>>=', '<<=', '>>=', '>>>',
  '==', '!=', '<=', '>=', '&&', '||', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<', '>>',
  '+', '-', '*', '/', '%', '=', '<', '>', '!', '&', '|', '^', '~', '?', ':', ';', ',', '.', '(', ')', '[', ']', '{', '}',
]

const DEBUT_NOM = /[\p{L}_$]/u
const SUITE_NOM = /[\p{L}\p{M}\p{N}_$]/u
const ECHAPPEMENTS: Record<string, string> = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', '0': '\0', '\\': '\\', '"': '"', "'": "'" }

/** Java permet d'écrire 1_000_000. */
const sansTirets = (nombre: string) => nombre.replaceAll('_', '')

export function analyserJetons(source: string): Jeton[] {
  const jetons: Jeton[] = []
  let i = 0
  const ajouter = (genre: GenreJeton, valeur: string, debut: number, fin: number) => {
    jetons.push({ genre, valeur, debut, fin })
    i = fin
  }

  while (i < source.length) {
    const c = source[i]!
    if (/\s/.test(c) || c === '\u200b' || c === '\ufeff') {
      i++
    } else if (source.startsWith('//', i)) {
      const finLigne = source.indexOf('\n', i)
      i = finLigne === -1 ? source.length : finLigne
    } else if (source.startsWith('/*', i)) {
      const fin = source.indexOf('*/', i + 2)
      if (fin === -1) {
        throw new ErreurTangara('ce commentaire n\'est pas fermé', 'Un commentaire qui commence par /* doit se terminer par */.', { debut: i, fin: i + 2 })
      }
      i = fin + 2
    } else if (DEBUT_NOM.test(c)) {
      let fin = i + 1
      while (fin < source.length && SUITE_NOM.test(source[fin]!)) fin++
      const nom = sansAccents(source.slice(i, fin))
      ajouter(MOTS_CLES.has(nom) ? 'motcle' : 'nom', nom, i, fin)
    } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(source[i + 1] ?? ''))) {
      lireNombre()
    } else if (c === '"' || c === '“' || c === '”' || c === '«' || c === '»') {
      if (c !== '"') {
        throw new ErreurTangara(`le signe ${c} n'est pas un guillemet de programme`, 'Utilise les guillemets droits " autour des textes.', { debut: i, fin: i + 1 }, { debut: i, fin: i + 1, texte: '"' })
      }
      const { contenu, fin } = lireTexte(source, i)
      ajouter('texte', contenu, i, fin)
    } else if (c === "'") {
      lireCaractere()
    } else {
      const signe = SIGNES.find((s) => source.startsWith(s, i))
      if (!signe) {
        throw new ErreurTangara(`le signe ${c} n'a rien à faire ici`, 'Efface ce signe, ou mets-le dans un texte entre guillemets.', { debut: i, fin: i + 1 }, { debut: i, fin: i + 1, texte: '' })
      }
      ajouter('signe', signe, i, i + signe.length)
    }
  }
  jetons.push({ genre: 'fin', valeur: '', debut: source.length, fin: source.length })
  return jetons

  function lireNombre() {
    const reste = source.slice(i)
    const hexa = /^0[xX]([0-9a-fA-F]+(?:_+[0-9a-fA-F]+)*)([lL]?)/.exec(reste)
    if (hexa) {
      const valeur = BigInt('0x' + sansTirets(hexa[1]!))
      // En Java, 0xFFFFFFFF vaut -1 : les huit chiffres remplissent exactement un int.
      ajouter(hexa[2] ? 'long' : 'entier', String(!hexa[2] && valeur <= 0xffffffffn ? BigInt.asIntN(32, valeur) : valeur), i, i + hexa[0].length)
      return
    }
    const m = /^((?:\d+(?:_+\d+)*)?\.\d+(?:_+\d+)*|\d+(?:_+\d+)*\.(?![\p{L}])|\d+(?:_+\d+)*)([eE][+-]?\d+)?([lLfFdD]?)/u.exec(reste)!
    const nombre = sansTirets(m[1]!) + (m[2] ?? '')
    const suffixe = (m[3] ?? '').toLowerCase()
    const fin = i + m[0].length
    const suivant = source[fin] ?? ''
    if (SUITE_NOM.test(suivant)) {
      let finMot = fin
      while (finMot < source.length && SUITE_NOM.test(source[finMot]!)) finMot++
      throw new ErreurTangara(`${source.slice(i, finMot)} n'est ni un nombre ni un nom`, 'Un nom ne peut pas commencer par un chiffre.', { debut: i, fin: finMot })
    }
    const estReel = /[.eE]/.test(nombre) || suffixe === 'f' || suffixe === 'd'
    if (estReel) ajouter('reel', nombre + (suffixe === 'f' ? 'f' : ''), i, fin)
    else ajouter(suffixe === 'l' ? 'long' : 'entier', nombre, i, fin)
  }

  function lireCaractere() {
    let valeur = source[i + 1] ?? ''
    let fin = i + 2
    if (valeur === '\\') {
      valeur = ECHAPPEMENTS[source[i + 2] ?? ''] ?? ''
      fin = i + 3
    }
    if (valeur === '' || valeur === '\n' || source[fin] !== "'") {
      const finLigne = source.indexOf('\n', i)
      const borne = finLigne === -1 ? source.length : finLigne
      const autre = source.indexOf("'", i + 1)
      if (autre !== -1 && autre < borne) {
        throw new ErreurTangara('un texte s\'écrit entre guillemets doubles', 'Remplace les apostrophes \' par des guillemets ".', { debut: i, fin: autre + 1 }, { debut: i, fin: autre + 1, texte: '"' + source.slice(i + 1, autre) + '"' })
      }
      throw new ErreurTangara('cette apostrophe est seule', 'Un texte s\'écrit entre guillemets doubles, comme "bonjour".', { debut: i, fin: i + 1 })
    }
    ajouter('caractere', valeur, i, fin + 1)
  }
}

/**
 * Lit un texte entre guillemets.
 *
 * Tangara accepte des guillemets à l'intérieur des guillemets, sans signe spécial, pour écrire
 * une commande dans un texte :  bouton.ajouterCommande("tangara.écrire("bonjour")")
 * On cherche donc, pour chaque guillemet de la ligne, s'il ouvre un nouveau niveau ou s'il en ferme un
 * (choisirGuillemets). Si la ligne est fausse, on se contente de ce qui entoure chaque guillemet (ouvre).
 * Si la devinette ne se referme pas avant la fin de la ligne, on applique la règle ordinaire :
 * le premier guillemet rencontré ferme le texte.
 */
export function lireTexte(source: string, debut: number): { contenu: string; fin: number } {
  const ancien = lireTexteAncien(source, debut)
  if (ancien) return ancien
  const imbrique = lireTexteImbrique(source, debut, choisirGuillemets(source, debut))
  if (imbrique) return imbrique
  let contenu = ''
  let i = debut + 1
  while (i < source.length && source[i] !== '\n') {
    const c = source[i]!
    if (c === '"') return { contenu, fin: i + 1 }
    if (c === '\\') {
      const e = lireEchappement(source, i)
      contenu += e.valeur
      i = e.fin
    } else {
      contenu += c
      i++
    }
  }
  const finLigne = i > debut + 1 && source[i - 1] === '\r' ? i - 1 : i
  const place = placeGuillemetFermant(source, debut + 1, finLigne)
  throw new ErreurTangara('il manque un guillemet fermant', 'Un texte commence et se termine par un guillemet ".', { debut, fin: finLigne }, { debut: place, fin: place, texte: '"' })
}

/**
 * L'ancienne écriture suivie à la lettre : un guillemet sans # commence ou finit toujours un texte.
 *   b.ajouterCommande("jouer(#"" + nom + "#")")
 * Null si elle ne donne pas une ligne correcte jusqu'au bout : le # de "numéro #" + n est une lettre comme une autre.
 */
function lireTexteAncien(source: string, debut: number): { contenu: string; fin: number } | null {
  const finLigne = source.indexOf('\n', debut)
  const fin = finLigne === -1 ? source.length : finLigne
  if (!source.slice(debut, fin).includes('#"')) return null
  let premier: { contenu: string; fin: number } | null = null
  let contenu: string | null = ''
  let i = debut + 1
  while (i < fin) {
    const c = source[i]!
    if (contenu === null) {
      if (c === '#') return null
      if (source.startsWith('//', i)) break
      if (c === '"') contenu = ''
      i += source.startsWith("'\"'", i) ? 3 : 1
      continue
    }
    const dieses = c === '#' && /^(#+)"/.exec(source.slice(i, i + 12))
    if (dieses) {
      contenu += '\\'.repeat(2 ** (dieses[1]!.length - 1) - 1) + '"'
      i += dieses[0].length
    } else if (c === '"') {
      i++
      if (!APRES_TEXTE.test(source.slice(i, fin))) return null
      premier ??= { contenu, fin: i }
      contenu = null
    } else {
      const e: { valeur: string; fin: number } = c === '\\' ? lireEchappement(source, i) : { valeur: c, fin: i + 1 }
      contenu += e.valeur
      i = e.fin
    }
  }
  return contenu === null ? premier : null
}

function placeGuillemetFermant(source: string, debut: number, finLigne: number): number {
  const reste = source.slice(debut, finLigne)
  const fermeture = /[)\s;]*$/.exec(reste)!
  return debut + fermeture.index
}

function lireEchappement(source: string, i: number): { valeur: string; fin: number } {
  const suivant = source[i + 1] ?? ''
  if (suivant === 'u') {
    const code = /^[0-9a-fA-F]{4}/.exec(source.slice(i + 2))
    if (code) return { valeur: String.fromCharCode(parseInt(code[0], 16)), fin: i + 6 }
  }
  const valeur = ECHAPPEMENTS[suivant]
  if (valeur === undefined) return { valeur: '\\', fin: i + 1 }
  return { valeur, fin: i + 2 }
}

// Ce qui précède un texte quand on le donne à une commande : objet.commande(  new Objet(  commande(
const APPEL_AVANT = /[\p{L}\p{N}_]\s*\(\s*$/u
const OPERATEUR_AVANT = /(=|\+|,)\s*$/

// Après un de ces signes, un programme attend une valeur : un guillemet y ouvre donc un texte.
const ATTEND_VALEUR = /(?:[(,=+\-*/%<>&|!?:[{]|(?:^|[^\p{L}\p{N}_])(?:return|case))\s*$/u
/** Ce qui peut suivre un texte dans un programme : pas une lettre, ni une parenthèse ouvrante. */
const APRES_TEXTE = /^[ \t]*(?:[+),;.\]}:?=!<>&|"\r\n]|\/[/*]|$)/
// " + x + " est presque toujours du programme pris pour un texte : le guillemet d'avant a été mal lu.
const PROGRAMME_AVANT = /^\s*\+\s*[\p{L}\p{N}(]/u
const PROGRAMME_APRES = /[\p{L}\p{N})]\s*\+\s*$/u
const MAX_ESSAIS = 500

/** Les guillemets ouvrants d'une lecture, du dernier au premier. */
type Ouvrants = { place: number; avant: Ouvrants } | null

interface Niveau {
  /** Début du morceau en cours : depuis le guillemet précédent de ce niveau. */
  depuis: number
  /** Vrai quand ce niveau est du programme : le programme lui-même, ou un texte qui contient déjà un autre texte. */
  programme: boolean
  /** Parenthèses ouvertes et pas encore fermées, hors des textes. */
  ouvertes: number
}

const parentheses = (morceau: string) => morceau.split('(').length - morceau.split(')').length

/**
 * Essaie toutes les façons de lire les guillemets jusqu'au bout de la ligne, et garde la plus vraisemblable.
 * Rend les guillemets qui ouvrent un texte, ou null si aucune lecture ne donne une ligne correcte.
 */
function choisirGuillemets(source: string, debut: number): Set<number> | null {
  const finLigne = source.indexOf('\n', debut)
  const fin = finLigne === -1 ? source.length : finLigne
  // L'ancienne écriture dit elle-même où sont les guillemets intérieurs.
  if (source.slice(debut, fin).includes('#"')) return null
  // Chaque guillemet demande au moins un essai : une ligne qui en a trop serait abandonnée de toute façon.
  let nombre = 0
  for (let i = source.indexOf('"', debut); i >= 0 && i < fin; i = source.indexOf('"', i + 1)) if (++nombre > MAX_ESSAIS * 2) return null
  let essais = 0
  let meilleur: { defauts: number; ouvrants: Ouvrants } | null = null

  const chercher = (depart: number, pile: Niveau[], ouvrants: Ouvrants, defauts: number): void => {
    if (++essais > MAX_ESSAIS || (meilleur && defauts >= meilleur.defauts)) return
    const niveau = pile.at(-1)!
    let i = depart
    while (i < fin && source[i] !== '"') {
      if (pile.length === 1 && source.startsWith('//', i)) i = fin
      else if (niveau.programme && source.startsWith("'\"'", i)) i += 3
      else i += source[i] === '\\' ? 2 : 1
    }
    if (i >= fin) {
      if (pile.length === 1) meilleur = { defauts, ouvrants }
      return
    }
    const morceau = source.slice(niveau.depuis, i)
    const ouvertes = niveau.ouvertes + parentheses(morceau)
    const ouvrir = () => chercher(i + 1, [...pile.slice(0, -1), { ...niveau, ouvertes }, { depuis: i + 1, programme: false, ouvertes: 0 }], { place: i, avant: ouvrants }, defauts)
    const fermer = () => {
      if (pile.length === 1 || !APRES_TEXTE.test(source.slice(i + 1, fin))) return
      const douteux = niveau.programme ? Number(ouvertes !== 0) : Number(PROGRAMME_AVANT.test(morceau)) + Number(PROGRAMME_APRES.test(morceau))
      chercher(i + 1, [...pile.slice(0, -2), { ...pile.at(-2)!, depuis: i + 1, programme: true }], ouvrants, defauts + douteux)
    }
    if (niveau.programme) return ATTEND_VALEUR.test(morceau) ? ouvrir() : fermer()
    if (!APPEL_AVANT.test(morceau) && !OPERATEUR_AVANT.test(morceau)) return fermer()
    // À vraisemblance égale, la première lecture essayée est gardée.
    if (ouvre(morceau, source, i)) {
      ouvrir()
      fermer()
    } else {
      fermer()
      ouvrir()
    }
  }
  chercher(debut + 1, [{ depuis: debut, programme: true, ouvertes: 0 }, { depuis: debut + 1, programme: false, ouvertes: 0 }], null, 0)
  const trouve = meilleur as { ouvrants: Ouvrants } | null
  if (essais > MAX_ESSAIS || !trouve) return null
  const places = new Set<number>()
  for (let o = trouve.ouvrants; o; o = o.avant) places.add(o.place)
  return places
}

function lireTexteImbrique(source: string, debut: number, ouvrants: Set<number> | null): { contenu: string; fin: number } | null {
  let contenu = ''
  let niveau = 1
  let depuisGuillemet = ''
  let anciens = 0
  let i = debut + 1
  while (i < source.length && source[i] !== '\n') {
    const c = source[i]!
    // Ancienne écriture : un ou plusieurs # devant un guillemet intérieur.
    const dieses = /^(#+)"/.exec(source.slice(i, i + 12))
    if (dieses && !diesesOrdinaires(source.slice(i + dieses[0].length), depuisGuillemet, anciens)) {
      anciens++
      contenu += '\\'.repeat(2 ** (dieses[1]!.length - 1) - 1) + '"'
      depuisGuillemet = ''
      i += dieses[0].length
      continue
    }
    if (c === '\\') {
      const e = lireEchappement(source, i)
      // Dans une commande imbriquée, l'échappement appartient au texte intérieur.
      contenu += niveau > 1 && e.valeur !== '"' ? source.slice(i, e.fin) : e.valeur
      depuisGuillemet += '_'
      i = e.fin
      continue
    }
    if (c === '"') {
      if (ouvrants ? ouvrants.has(i) : ouvre(depuisGuillemet, source, i)) {
        niveau++
        contenu += c
      } else {
        niveau--
        // Un guillemet à l'ancienne resté ouvert : ce # n'en était pas un.
        if (niveau === 0) return anciens % 2 === 0 ? { contenu, fin: i + 1 } : null
        contenu += c
      }
      depuisGuillemet = ''
      i++
      continue
    }
    contenu += c
    depuisGuillemet += c
    i++
  }
  return null
}

/** Dans "numéro #" + n, le # est une lettre comme une autre et le guillemet ferme le texte. */
function diesesOrdinaires(suite: string, avant: string, anciens: number): boolean {
  if (anciens % 2 === 1 || APPEL_AVANT.test(avant) || OPERATEUR_AVANT.test(avant)) return false
  return /^[ \t]*([+),;}\r\n]|$)/.test(suite)
}

function ouvre(avant: string, source: string, i: number): boolean {
  let j = i + 1
  while (source[j] === ' ' || source[j] === '\t') j++
  const suivant = source[j] ?? '\n'
  if (APPEL_AVANT.test(avant)) return !/[+),;\r\n]/.test(suivant)
  if (OPERATEUR_AVANT.test(avant)) return /[\p{L}\p{N}"]/u.test(suivant)
  return false
}
