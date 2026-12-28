import { sansAccents, type Classe, type Commande } from '../langage'
import { analyserJetons, type Jeton } from '../langage/lexeur'
import { classeParNom, FOURNIS, OBJETS } from '../objets'

export interface Suggestion {
  nom: string
  genre: 'commande' | 'objet' | 'variable' | 'fonction' | 'motcle' | 'modele'
  /** Texte à insérer. ${1:...} marque l'endroit à modifier (syntaxe des modèles de VS Code). */
  insertion: string
  detail: string
  description: string
}

const TYPES_SIMPLES = new Set(['int', 'double', 'boolean', 'char', 'long', 'float', 'void'])
const MOTS_CLES = ['if', 'else', 'while', 'for', 'int', 'double', 'boolean', 'String', 'true', 'false', 'new', 'return', 'void', 'break']
const MODELES: Suggestion[] = [
  { nom: 'for', genre: 'modele', insertion: 'for (int ${1:i} = 0; ${1:i} < ${2:10}; ${1:i}++) {\n\t$0\n}', detail: 'répéter', description: 'Répète des commandes un certain nombre de fois.' },
  { nom: 'while', genre: 'modele', insertion: 'while (${1:condition}) {\n\t$0\n}', detail: 'tant que', description: 'Répète des commandes tant que la condition est vraie.' },
  { nom: 'if', genre: 'modele', insertion: 'if (${1:condition}) {\n\t$0\n}', detail: 'si', description: 'Lance des commandes seulement si la condition est vraie.' },
]

/** Les noms du programme qu'on peut deviner sans l'exécuter. Ne lève jamais d'erreur : l'élève est en train d'écrire. */
export function nomsDuProgramme(source: string): { variables: Map<string, { ecrit: string; classe: string | null }>; fonctions: Map<string, string> } {
  const variables = new Map<string, { ecrit: string; classe: string | null }>()
  const fonctions = new Map<string, string>()
  for (const ligne of parcourir(source).code.split('\n')) {
    let jetons: Jeton[]
    try {
      jetons = analyserJetons(ligne)
    } catch {
      continue
    }
    const ecrit = (j: Jeton) => ligne.slice(j.debut, j.fin)
    jetons.forEach((jeton, n) => {
      const avant = jetons[n - 1]
      const suivant = jetons[n + 1]
      if (jeton.genre !== 'nom' || avant?.valeur === '.' || avant?.valeur === 'new' || !suivant) return
      const type = avant && (avant.genre === 'nom' || TYPES_SIMPLES.has(avant.valeur)) ? avant : null
      if (type && suivant.valeur === '(') fonctions.set(jeton.valeur, ecrit(jeton))
      else if (suivant.valeur === '=' || type) {
        const classe = suivant.valeur === '=' && jetons[n + 2]?.valeur === 'new' ? jetons[n + 3]?.valeur : type?.valeur
        const connue = classe !== undefined && classeParNom(classe) ? classe : null
        if (connue || !variables.has(jeton.valeur)) variables.set(jeton.valeur, { ecrit: ecrit(jeton), classe: connue })
      }
    })
  }
  return { variables, fonctions }
}

/** Classe de l'objet appelé `nom` à cet endroit du programme, si on la connaît. */
export function classeDe(nom: string, source: string): Classe | undefined {
  const cle = sansAccents(nom)
  const fourni = FOURNIS.find((f) => sansAccents(f.nom) === cle)
  if (fourni) return fourni.classe
  const classe = nomsDuProgramme(source).variables.get(cle)?.classe
  return classe ? classeParNom(classe) : undefined
}

export function signature(commande: Commande): string {
  return `${commande.nom}(${commande.parametres.map((p) => p.nom).join(', ')})`
}

function insertionCommande(commande: Commande): string {
  const valeurs = commande.exemple.slice(commande.exemple.indexOf('(') + 1, commande.exemple.lastIndexOf(')'))
  if (commande.parametres.length === 0) return `${commande.nom}()`
  const morceaux = commande.parametres.length === 1 ? [valeurs] : valeurs.split(', ')
  return `${commande.nom}(${morceaux.map((v, n) => `\${${n + 1}:${v.replace(/[$}\\]/g, '\\$&')}}`).join(', ')})`
}

/** Tout ce qu'on peut écrire à cet endroit. `position` compte les caractères depuis le début du programme. */
export function suggerer(source: string, position: number): Suggestion[] {
  const debutLigne = source.lastIndexOf('\n', position - 1) + 1
  const avant = source.slice(debutLigne, position)
  if (parcourir(source.slice(0, position)).dedans) return []
  const finLigne = source.indexOf('\n', position)
  const suite = source.slice(position, finLigne < 0 ? undefined : finLigne)
  // Rien à ajouter si l'élève corrige un nom déjà suivi de ses parenthèses.
  const fin = (texte: string, nom: string) => (/^[\p{L}\d_]*\s*\(/u.test(suite) ? nom : texte)

  const acces = avant.match(/([\p{L}_][\p{L}\d_]*)\s*\.\s*[\p{L}\d_]*$/u)
  if (acces) {
    const seul = /^\s*$/.test(avant.slice(0, acces.index)) && !/^[\p{L}\d_]*\s*[;(]/u.test(suite)
    return (classeDe(acces[1]!, source)?.commandes ?? []).map((c) => ({
      nom: c.nom, genre: 'commande', insertion: fin(insertionCommande(c) + (seul ? ';' : ''), c.nom), detail: signature(c).slice(c.nom.length), description: c.description,
    }))
  }
  if (/\.\s*[\p{L}\d_]*$/u.test(avant)) return []

  if (/\bnew\s+[\p{L}\d_]*$/u.test(avant)) {
    const fermer = /^\s*;/.test(suite) || /[(,]\s*new\s+[\p{L}\d_]*$/u.test(avant) ? '' : ';'
    return OBJETS.map(({ classe }) => {
      const valeur = classe.constructeurs[0]?.exemple.match(/\((.*)\)$/)?.[1] ?? ''
      return { nom: classe.nom, genre: 'objet', insertion: fin(`${classe.nom}(${valeur ? `\${1:${valeur}}` : ''})${fermer}`, classe.nom), detail: `(${valeur})`, description: classe.description }
    })
  }

  const { variables, fonctions } = nomsDuProgramme(source)
  const enCours = sansAccents(avant.match(/[\p{L}_][\p{L}\d_]*$/u)?.[0] ?? '')
  return [
    ...[...variables].filter(([cle, v]) => cle !== enCours || v.classe).map(([, v]): Suggestion => ({ nom: v.ecrit, genre: 'variable', insertion: v.ecrit, detail: v.classe ?? '', description: 'Un nom de ton programme.' })),
    ...[...fonctions.values()].map((f): Suggestion => ({ nom: f, genre: 'fonction', insertion: fin(`${f}($0)`, f), detail: '()', description: 'Une fonction de ton programme.' })),
    ...FOURNIS.map((f): Suggestion => ({ nom: f.nom, genre: 'objet', insertion: f.nom, detail: '', description: f.classe.description })),
    ...OBJETS.map(({ classe }): Suggestion => ({ nom: classe.nom, genre: 'objet', insertion: classe.nom, detail: '', description: classe.description })),
    ...(/^\s*[\p{L}]*$/u.test(avant) ? MODELES : []),
    ...MOTS_CLES.map((m): Suggestion => ({ nom: m, genre: 'motcle', insertion: m, detail: '', description: '' })),
  ]
}

/** Remplace les commentaires par des espaces, et dit si la fin du programme est dans un texte ou un commentaire. */
function parcourir(source: string): { code: string; dedans: boolean } {
  let code = ''
  let etat: '' | 'texte' | 'ligne' | 'bloc' = ''
  for (let i = 0; i < source.length; i++) {
    const c = source[i]!
    if (c === '\n') {
      if (etat !== 'bloc') etat = ''
      code += c
    } else if (etat === 'bloc') {
      const fin = source.startsWith('*/', i)
      if (fin) etat = ''
      code += fin ? '  ' : ' '
      if (fin) i++
    } else if (etat === 'ligne') code += ' '
    else if (etat === '' && c === '/' && (source[i + 1] === '/' || source[i + 1] === '*')) {
      etat = source[i + 1] === '/' ? 'ligne' : 'bloc'
      code += '  '
      i++
    } else {
      if (c === '"') etat = etat === '' ? 'texte' : ''
      code += c
    }
  }
  return { code, dedans: etat !== '' }
}

/** Aide à montrer quand la souris passe sur un mot. */
export function expliquer(source: string, debut: number, fin: number): { titre: string; description: string; exemple: string } | null {
  const mot = source.slice(debut, fin)
  const avant = source.slice(0, debut).match(/([\p{L}_][\p{L}\d_]*)\s*\.\s*$/u)
  if (avant) {
    const commande = classeDe(avant[1]!, source)?.commandes.find((c) => sansAccents(c.nom) === sansAccents(mot))
    return commande ? { titre: signature(commande), description: commande.description, exemple: `${avant[1]}.${commande.exemple};` } : null
  }
  const fourni = FOURNIS.find((f) => sansAccents(f.nom) === sansAccents(mot))
  if (fourni) return { titre: fourni.nom, description: fourni.classe.description, exemple: `${fourni.nom}.${fourni.classe.commandes[0]!.exemple};` }
  const classe = classeParNom(mot)
  if (classe) return { titre: classe.nom, description: classe.description, exemple: `${classe.constructeurs[0]!.exemple};` }
  return null
}
