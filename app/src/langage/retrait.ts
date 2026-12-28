import { analyserJetons, type Jeton } from './lexeur'

/** Les espaces au début d'une ligne qui doivent changer. */
export interface Retrait {
  debut: number
  fin: number
  texte: string
}

/** Une boucle ou une condition qui attend la commande qu'elle répète ou qu'elle permet. */
interface Attente {
  mot: string
  retrait: number
  /** Vrai tant que sa parenthèse n'est pas refermée. */
  entete: boolean
}

/** Ce qui est ouvert : le programme, un bloc { }, ou une parenthèse, un crochet, une liste de valeurs. */
interface Niveau {
  bloc: boolean
  /** Retrait de la ligne qui l'a ouvert. Le programme lui-même est à -1. */
  retrait: number
  selon: boolean
  /** Dans un switch, après une première étiquette. */
  etiquete: boolean
  attentes: Attente[]
  /** Les attentes de la commande qui vient de finir : un else y retrouve son if. */
  finies: Attente[]
  /** Le retrait de la commande commencée, ou null entre deux commandes. */
  commande: number | null
}

const ouvrir = (bloc: boolean, retrait: number, selon = false): Niveau => ({ bloc, retrait, selon, etiquete: false, attentes: [], finies: [], commande: null })
const est = (j: Jeton | undefined, ...valeurs: string[]) => !!j && (j.genre === 'signe' || j.genre === 'motcle') && valeurs.includes(j.valeur)
const COMMENTAIRE = /\/\/.*|\/\*[\s\S]*?\*\//g

/**
 * Remet chaque ligne à sa place sans rien changer d'autre que les espaces du début.
 * Lance une ErreurTangara si un texte ou un commentaire n'est pas fermé. Une accolade oubliée ne gêne pas.
 */
export function remettreEnRetrait(source: string, largeur: number): Retrait[] {
  const debuts = [0, ...[...source.matchAll(/\n/g)].map((m) => m.index + 1)]
  const jetons = analyserJetons(source)
  const voulus: (number | null)[] = debuts.map(() => null)
  /** Une ligne au milieu d'un commentaire bouge comme la ligne où il commence. */
  const suivies = new Map<number, number>()
  const pile = [ouvrir(true, -1)]
  let ligne = -1
  let retraitLigne = 0

  const finir = (n: Niveau) => {
    n.finies = n.attentes
    n.attentes = []
    n.commande = null
  }
  const ligneDe = (position: number) => {
    let n = Math.max(ligne, 0)
    while (n + 1 < debuts.length && debuts[n + 1]! <= position) n++
    return n
  }
  /** Le retrait d'une ligne qui commence par ce jeton, ou par un commentaire placé juste avant. */
  const place = (rang: number, commentaire: boolean): number => {
    const j = jetons[rang]!
    if (!commentaire && est(j, '}', ')', ']') && pile.length > 1) {
      let fermes = 1
      while (est(jetons[rang + fermes], '}', ')', ']') && ligneDe(jetons[rang + fermes]!.debut) === ligne) fermes++
      return Math.max(0, pile[Math.max(1, pile.length - fermes)]!.retrait)
    }
    const n = pile.at(-1)!
    const base = n.retrait + 1
    if (!n.bloc) return base
    const attente = n.attentes.at(-1)
    if (attente || n.commande !== null) {
      const debut = n.commande ?? attente!.retrait
      return est(j, '{') ? debut : debut + 1
    }
    const si = est(j, 'else') && n.finies.findLast((a) => a.mot === 'if')
    if (si) return si.retrait
    return base + (n.etiquete && !est(j, 'case', 'default') ? 1 : 0)
  }
  const arriver = (position: number, rang: number, commentaire = false) => {
    const n = ligneDe(position)
    if (n === ligne) return
    ligne = n
    // Du code après la fin d'un commentaire reste sur la ligne de ce commentaire.
    if (source.slice(debuts[n]!, position).trim() !== '') return
    retraitLigne = place(rang, commentaire)
    voulus[n] = retraitLigne
  }

  const avancer = (rang: number) => {
    const j = jetons[rang]!
    const avant = jetons[rang - 1]
    const n = pile.at(-1)!
    const attente = n.attentes.at(-1)
    if (est(j, '(', '[') || (est(j, '{') && (!n.bloc || est(avant, '=', ']', ',')))) {
      if (n.bloc && n.commande === null && !attente?.entete) n.commande = retraitLigne
      pile.push(ouvrir(false, retraitLigne))
    } else if (est(j, '{')) {
      // Une condition écrite sur plusieurs lignes : le bloc se range sous son début.
      pile.push(ouvrir(true, n.commande ?? attente?.retrait ?? retraitLigne, attente?.mot === 'switch'))
    } else if (est(j, '}', ')', ']')) {
      if (pile.length === 1) return
      const ferme = pile.pop()!
      const dessus = pile.at(-1)!
      if (ferme.bloc) finir(dessus)
      else if (dessus.bloc && dessus.commande === null && dessus.attentes.at(-1)?.entete) dessus.attentes.at(-1)!.entete = false
    } else if (!n.bloc) {
      return
    } else if (est(j, ';')) {
      finir(n)
    } else if (est(j, ':') && n.selon && n.commande === ETIQUETTE) {
      finir(n)
      n.etiquete = true
    } else if (n.commande === null && n.selon && est(j, 'case', 'default')) {
      n.commande = ETIQUETTE
    } else if (n.commande === null && est(j, 'if', 'for', 'while', 'switch')) {
      n.finies = []
      n.attentes.push({ mot: j.valeur, retrait: retraitLigne, entete: true })
    } else if (n.commande === null && est(j, 'else', 'do')) {
      const si = est(j, 'else') ? n.finies.findLastIndex((a) => a.mot === 'if') : 0
      n.attentes = [...(n.attentes.length ? n.attentes : n.finies.slice(0, Math.max(0, si))), { mot: j.valeur, retrait: retraitLigne, entete: false }]
      n.finies = []
    } else if (n.commande === null) {
      n.finies = []
      n.commande = retraitLigne
    }
  }

  /** Un point-virgule oublié ne décale pas la ligne suivante : après une valeur, un mot commence une autre commande. */
  const oubli = (rang: number): boolean => {
    const [avant, j, n] = [jetons[rang - 1], jetons[rang]!, pile.at(-1)!]
    if (!avant || !n.bloc || n.commande === null || n.commande === ETIQUETTE) return false
    const valeur = ['nom', 'entier', 'long', 'reel', 'texte', 'caractere'].includes(avant.genre) || est(avant, ')', ']')
    return valeur && (j.genre === 'nom' || (j.genre === 'motcle' && j.valeur !== 'instanceof')) && source.slice(avant.fin, j.debut).includes('\n')
  }

  let fin = 0
  for (const [rang, jeton] of jetons.entries()) {
    for (const c of source.slice(fin, jeton.debut).matchAll(COMMENTAIRE)) {
      const debut = fin + c.index
      arriver(debut, rang, true)
      const premiere = ligneDe(debut)
      for (let l = premiere + 1; l < debuts.length && debuts[l]! < debut + c[0].length; l++) suivies.set(l, premiere)
      ligne = ligneDe(debut + c[0].length - 1)
    }
    if (jeton.genre === 'fin') break
    if (oubli(rang)) finir(pile.at(-1)!)
    arriver(jeton.debut, rang)
    avancer(rang)
    fin = jeton.fin
  }

  const colonnes = (n: number) => [.../^[^\S\n]*/.exec(source.slice(debuts[n]!))![0]].reduce((total, c) => total + (c === '\t' ? largeur - (total % largeur) : 1), 0)
  return debuts.flatMap((debut, n) => {
    const ecrit = /^[^\S\n]*/.exec(source.slice(debut))![0]
    const suivie = suivies.get(n)
    if (/^\r?(\n|$)/.test(source.slice(debut + ecrit.length))) return []
    let voulu = voulus[n] === null || voulus[n] === undefined ? null : voulus[n] * largeur
    if (suivie !== undefined && voulus[suivie] !== null) {
      const debutCommentaire = voulus[suivie]! * largeur
      // Les étoiles d'un commentaire se rangent les unes sous les autres.
      voulu = source[debut + ecrit.length] === '*' ? debutCommentaire + 1 : Math.max(0, colonnes(n) + debutCommentaire - colonnes(suivie))
    }
    if (voulu === null) return []
    const texte = ' '.repeat(voulu)
    return texte === ecrit ? [] : [{ debut, fin: debut + ecrit.length, texte }]
  })
}

/** Entre case et ses deux-points, ce n'est pas encore une commande. */
const ETIQUETTE = -2
