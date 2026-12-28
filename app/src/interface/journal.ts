import type { ErreurAffichee, MessageConsole } from '../moteur/protocole'

/** Une ligne de la console, ou de l'onglet Commandes. */
export interface Entree extends Omit<MessageConsole, 'aide' | 'ligne' | 'erreur' | 'dans' | 'essai'> {
  id: number
  heure: string
  aide: string | null
  /** Le fichier et la ligne à montrer, s'ils sont connus. */
  chemin: string | null
  ligne: number | null
  erreur: ErreurAffichee | null
  dans: 'programme' | 'commande' | null
  /** Numéro de la commande essayée qui l'a écrite, ou null pour le programme. */
  essai: number | null
  /** Vrai pour une commande essayée qui a réussi. */
  reussie: boolean
  /** Vrai pour une erreur dont le fichier a changé depuis. */
  passee: boolean
  /** Le programme où sa ligne et sa correction sont justes, ou null si on ne le connaît pas. */
  base: string | null
  /** Combien de fois de suite cette ligne est arrivée. */
  fois: number
}

/** La console garde plus de lignes qu'elle n'en montre : un filtre peut retrouver les anciennes. */
const ENTREES_MAX = 300
export const ENTREES_MONTREES = 150
const LETTRES_MAX = 200_000

export function creerEntree(id: number, message: MessageConsole, reste: Partial<Entree> = {}): Entree {
  return {
    id, heure: new Date().toTimeString().slice(0, 8), genre: message.genre, texte: message.erreur?.titre ?? message.texte, aide: message.aide ?? null, chemin: null, ligne: message.ligne ?? null,
    erreur: message.erreur ?? null, dans: message.dans ?? null, essai: message.essai ?? null, reussie: false, passee: false, base: null, fois: 1, ...reste,
  }
}

const pareilles = (a: Entree, b: Entree) =>
  a.genre === b.genre && a.texte === b.texte && a.aide === b.aide && a.ligne === b.ligne && a.chemin === b.chemin && a.passee === b.passee && !(a.genre === 'commande' && a.essai !== null)

/** Des lignes identiques qui se suivent n'en font qu'une. Les plus anciennes sont oubliées : l'interface doit rester rapide. */
export function ajouter(journal: Entree[], nouvelles: Entree[]): Entree[] {
  const suite = [...journal]
  for (const entree of nouvelles) {
    const derniere = suite.at(-1)
    if (derniere && pareilles(derniere, entree)) suite[suite.length - 1] = { ...entree, id: derniere.id, fois: derniere.fois + 1 }
    else suite.push(entree)
  }
  let lettres = 0
  const debut = suite.findLastIndex((e) => (lettres += e.texte.length) > LETTRES_MAX)
  return suite.slice(Math.max(debut + 1, suite.length - ENTREES_MAX))
}

/** Le fichier a changé : ses erreurs ne sont peut-être plus vraies. */
export function vieillir(journal: Entree[], chemin: string): Entree[] {
  const concernee = (e: Entree) => e.genre === 'erreur' && !e.passee && e.chemin === chemin
  return journal.some(concernee) ? journal.map((e) => (concernee(e) ? { ...e, passee: true } : e)) : journal
}

/** Le fichier est redevenu celui qui a été exécuté, par exemple avec « Annuler » : ses erreurs sont de nouveau vraies. */
export function rajeunir(journal: Entree[], chemin: string): Entree[] {
  const concernee = (e: Entree) => e.genre === 'erreur' && e.passee && e.chemin === chemin
  return journal.some(concernee) ? journal.map((e) => (concernee(e) ? { ...e, passee: false } : e)) : journal
}

/** Où est maintenant cette ligne, si l'élève a changé autre chose. Null si elle a changé, ou si on ne peut pas savoir. */
export function suivreLigne(avant: string, apres: string, ligne: number): number | null {
  const [a, b] = [avant.split('\n'), apres.split('\n')]
  const texte = a[ligne - 1]
  if (texte === undefined) return null
  let debut = 0
  while (debut < a.length && debut < b.length && a[debut] === b[debut]) debut++
  if (ligne <= debut) return ligne
  let fin = 0
  while (fin < a.length - debut && fin < b.length - debut && a[a.length - 1 - fin] === b[b.length - 1 - fin]) fin++
  if (ligne > a.length - fin) return ligne + b.length - a.length
  // Des changements avant et après elle : on la reconnaît si elle est la seule à être écrite ainsi.
  const place = b.indexOf(texte)
  return texte.trim() && place >= 0 && place === b.lastIndexOf(texte) && a.indexOf(texte) === a.lastIndexOf(texte) ? place + 1 : null
}

/** Position du premier caractère de cette ligne. */
export function debutDeLigne(texte: string, ligne: number): number {
  let debut = 0
  for (let n = 1; n < ligne; n++) debut = texte.indexOf('\n', debut) + 1
  return debut
}

export const compter = (journal: Entree[], genre: Entree['genre']) => journal.reduce((n, e) => (e.genre === genre && !e.passee ? n + e.fois : n), 0)
