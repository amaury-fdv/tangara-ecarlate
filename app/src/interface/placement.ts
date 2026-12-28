import { analyser, sansAccents } from '../langage'
import type { Expression, ExpressionDe, Instruction } from '../langage/arbre'
import { HAUTEUR_ECRAN, LARGEUR_ECRAN, type Dessin } from '../moteur/protocole'
import type { Modification } from './application'

/** Une commande qui donne à un objet sa place, ou sa taille pour un Cadre. */
export interface Placement {
  commande: string
  valeurs: number[]
}

export function placements(d: Dessin): Placement[] {
  const place = { commande: 'définirPosition', valeurs: [Math.round(d.x), Math.round(d.y)] }
  if (d.genre !== 'cadre') return [place]
  return [place, { commande: 'définirLargeur', valeurs: [Math.round(d.largeur)] }, { commande: 'définirHauteur', valeurs: [Math.round(d.hauteur)] }]
}

export const ecrirePlacement = (nom: string, p: Placement) => `${nom}.${p.commande}(${p.valeurs.join(', ')});`

export interface Plan {
  /** Dans l'ordre du programme, sans chevauchement. Vide si le programme dit déjà la même chose. */
  modifications: Modification[]
  note: string
}

/**
 * Où écrire la place d'un objet dans le programme : à la place de l'ancienne, sinon sous la ligne qui crée l'objet.
 * On ne regarde que les commandes écrites au même endroit que la création : celles d'une boucle font partie du jeu.
 */
export function planifier(source: string, d: Dessin): Plan {
  const { nom } = d
  if (!nom) return { modifications: [], note: 'Donne un nom à cet objet pour pouvoir écrire sa place dans le programme.' }
  let instructions: Instruction[]
  try {
    instructions = analyser(source).instructions
  } catch {
    return { modifications: [], note: 'Corrige d\'abord l\'erreur dans le programme.' }
  }
  const creation = chercherCreation(instructions, sansAccents(nom))
  if (!creation) {
    const fin = source.trimEnd().length
    const lignes = [`${nom} = ${creer(d)};`, ...placements(d).map((p) => ecrirePlacement(nom, p))]
    return decrire(source, [{ debut: fin, fin: source.length, texte: `${fin ? '\n' : ''}${lignes.join('\n')}\n` }])
  }

  const suite = creation.liste.slice(creation.rang + 1)
  const trouver = (commande: string) => suite.map((i) => appelDe(i, sansAccents(nom), sansAccents(commande))).find((a) => a !== null)
  const modifications: Modification[] = []
  const remplacer = (appel: ExpressionDe<'appel'>, p: Placement) => {
    const [premier, dernier] = [appel.arguments[0], appel.arguments.at(-1)]
    const zone = premier && dernier ? { debut: premier.debut, fin: dernier.fin } : { debut: appel.fin - 1, fin: appel.fin - 1 }
    const texte = p.valeurs.join(', ')
    if (source.slice(zone.debut, zone.fin).replace(/\s/g, '') !== texte.replace(/\s/g, '')) modifications.push({ ...zone, texte })
  }

  const enX = trouver('définirCoordonnéeX')
  const enY = trouver('définirCoordonnéeY')
  if (enX) remplacer(enX, { commande: '', valeurs: [Math.round(d.x)] })
  if (enY) remplacer(enY, { commande: '', valeurs: [Math.round(d.y)] })

  let apres: { debut: number; fin: number } = creation.liste[creation.rang]!
  const ajouts = new Map<number, string>()
  const retrait = /^[ \t]*/.exec(source.slice(source.lastIndexOf('\n', apres.debut - 1) + 1))![0]
  for (const p of placements(d)) {
    const appel = trouver(p.commande)
    if (appel) {
      remplacer(appel, p)
      if (appel.debut > apres.debut) apres = suite.find((i) => i.debut <= appel.debut && i.fin >= appel.fin)!
    } else if (p.commande !== 'définirPosition' || !enX || !enY) {
      const endroit = finDeLigne(source, apres.fin)
      ajouts.set(endroit, `${ajouts.get(endroit) ?? ''}\n${retrait}${ecrirePlacement(nom, p)}`)
    }
  }
  for (const [endroit, texte] of ajouts) modifications.push({ debut: endroit, fin: endroit, texte })
  return decrire(source, modifications.sort((a, b) => a.debut - b.debut))
}

/** Vrai si le programme crée un Cadre quelque part. Le programme doit être bien écrit. */
export function aUnCadre(source: string): boolean {
  const chercher = (morceau: unknown): boolean => {
    if (typeof morceau !== 'object' || morceau === null) return false
    if ('genre' in morceau && morceau.genre === 'nouveau' && 'classe' in morceau && morceau.classe === 'Cadre') return true
    return Object.values(morceau).some(chercher)
  }
  return chercher(analyser(source).instructions)
}

/** Un cadre de la taille de l'écran, avant la première commande. */
export function ajoutCadre(source: string, nom: string): Modification[] {
  const premiere = analyser(source).instructions[0]?.debut ?? source.length
  const debut = source.lastIndexOf('\n', premiere - 1) + 1
  const texte = `${nom} = new Cadre();\n${nom}.définirLargeur(${LARGEUR_ECRAN});\n${nom}.définirHauteur(${HAUTEUR_ECRAN});\n\n`
  return [{ debut, fin: debut, texte }]
}

/** Après la commande, ou après son commentaire s'il n'y a rien d'autre sur la ligne. */
function finDeLigne(source: string, fin: number): number {
  const reste = /^[ \t]*;?[ \t]*(\/\/[^\n]*)?(?=\n|$)/.exec(source.slice(fin))
  if (reste) return fin + reste[0].trimEnd().length
  return fin
}

function chercherCreation(liste: Instruction[], nom: string): { liste: Instruction[]; rang: number } | null {
  for (const [rang, i] of liste.entries()) {
    if (cree(i, nom)) return { liste, rang }
    for (const dedans of sousListes(i)) {
      const trouvee = chercherCreation(dedans, nom)
      if (trouvee) return trouvee
    }
  }
  return null
}

function cree(i: Instruction, nom: string): boolean {
  if (i.genre === 'declaration') return i.variables.some((v) => sansAccents(v.nom) === nom && v.valeur?.genre === 'nouveau')
  const e = i.genre === 'expression' ? i.expression : null
  return e?.genre === 'affectation' && e.operateur === null && e.valeur.genre === 'nouveau' && estNom(e.cible, nom)
}

const estNom = (e: Expression | null, nom: string) => e?.genre === 'nom' && sansAccents(e.nom) === nom

function appelDe(i: Instruction, nom: string, commande: string): ExpressionDe<'appel'> | null {
  if (i.genre !== 'expression' || i.expression.genre !== 'appel') return null
  return estNom(i.expression.cible, nom) && sansAccents(i.expression.nom) === commande ? i.expression : null
}

function sousListes(i: Instruction): Instruction[][] {
  switch (i.genre) {
    case 'bloc': return [i.instructions]
    case 'fonction': return [i.corps]
    case 'si': return [[i.alors], ...(i.sinon ? [[i.sinon]] : [])].flatMap((l) => l.flatMap(sousListes))
    case 'tantque': case 'faire': case 'pour': case 'pourChaque': return sousListes(i.corps)
    case 'selon': return i.cas.map((c) => c.instructions)
    default: return []
  }
}

function creer(d: Dessin): string {
  switch (d.genre) {
    case 'cadre': return 'new Cadre()'
    case 'tableau': return `new ${d.classe}(${d.colonnes.length}, ${d.lignes.length})`
    case 'personnage': return `new Personnage("${d.modele === 'garcon' ? 'garçon' : d.modele}")`
    case 'bouton': return `new Bouton(${JSON.stringify(d.texte)})`
    case 'texte': if (d.classe === 'Texte') return `new Texte(${JSON.stringify(d.texte)})`
    case 'image': if (d.genre === 'image' && d.fichier) return `new ${d.classe}(${JSON.stringify(d.fichier.nom)})`
    default: return `new ${d.classe}()`
  }
}

/** Dit à l'élève quelles lignes vont changer, avec leurs numéros une fois la modification faite. */
function decrire(source: string, modifications: Modification[]): Plan {
  if (modifications.length === 0) return { modifications, note: 'Déjà dans le programme.' }
  const remplacees = new Set<number>()
  const ajoutees = new Set<number>()
  let decalage = 0
  for (const m of modifications) {
    const ligne = source.slice(0, m.debut).split('\n').length + decalage
    const nouvelles = m.texte.trimEnd().split('\n').length - 1
    if (nouvelles === 0 && source.trim()) remplacees.add(ligne)
    else if (!source.trim()) for (let n = 0; n <= nouvelles; n++) ajoutees.add(n + 1)
    else for (let n = 1; n <= nouvelles; n++) ajoutees.add(ligne + n)
    decalage += nouvelles
  }
  const dire = (lignes: number[]) => (lignes.length > 1 ? `les lignes ${lignes.slice(0, -1).join(', ')} et ${lignes.at(-1)}` : `la ligne ${lignes[0]}`)
  const parties = [remplacees.size && `remplace ${dire([...remplacees])}`, ajoutees.size && `ajoute ${dire([...ajoutees])}`].filter(Boolean).join(' et ')
  return { modifications, note: `${parties[0]!.toUpperCase()}${parties.slice(1)} du programme.` }
}
