import type { Zone } from './erreurs'

export type TypeSimple = 'int' | 'long' | 'short' | 'byte' | 'float' | 'double' | 'boolean' | 'char' | 'void'

/** Type écrit par l'élève : `int`, `String`, `Personnage`, avec le nombre de crochets. */
export interface TypeEcrit extends Zone {
  nom: string
  simple: boolean
  dimensions: number
}

export type Expression = Zone &
  (
    | { genre: 'entier'; valeur: number }
    | { genre: 'long'; valeur: bigint }
    | { genre: 'reel'; valeur: number; court: boolean }
    | { genre: 'texte'; valeur: string }
    | { genre: 'caractere'; valeur: string }
    | { genre: 'booleen'; valeur: boolean }
    | { genre: 'null' }
    | { genre: 'nom'; nom: string }
    | { genre: 'champ'; cible: Expression; nom: string; zoneNom: Zone }
    | { genre: 'case'; cible: Expression; indice: Expression }
    | { genre: 'appel'; cible: Expression | null; nom: string; zoneNom: Zone; arguments: Expression[] }
    | { genre: 'nouveau'; classe: string; zoneNom: Zone; arguments: Expression[] }
    | { genre: 'nouveauTableau'; type: TypeEcrit; tailles: Expression[]; valeurs: Expression | null }
    | { genre: 'listeValeurs'; elements: Expression[] }
    | { genre: 'unaire'; operateur: '+' | '-' | '!' | '~'; operande: Expression }
    | { genre: 'increment'; cible: Expression; pas: 1 | -1; avant: boolean }
    | { genre: 'binaire'; operateur: string; gauche: Expression; droite: Expression }
    | { genre: 'logique'; operateur: '&&' | '||'; gauche: Expression; droite: Expression }
    | { genre: 'choix'; condition: Expression; alors: Expression; sinon: Expression }
    | { genre: 'affectation'; operateur: string | null; cible: Expression; valeur: Expression }
    | { genre: 'conversion'; type: TypeEcrit; valeur: Expression }
    | { genre: 'estUn'; valeur: Expression; type: TypeEcrit }
  )

export type ExpressionDe<G extends Expression['genre']> = Extract<Expression, { genre: G }>

export interface Parametre extends Zone {
  nom: string
  type: TypeEcrit | null
}

export type Instruction = Zone &
  (
    | { genre: 'expression'; expression: Expression }
    | { genre: 'declaration'; type: TypeEcrit; variables: { nom: string; zoneNom: Zone; dimensions: number; valeur: Expression | null }[] }
    | { genre: 'fonction'; nom: string; type: TypeEcrit | null; parametres: Parametre[]; corps: Instruction[] }
    | { genre: 'bloc'; instructions: Instruction[] }
    | { genre: 'si'; condition: Expression; alors: Instruction; sinon: Instruction | null }
    | { genre: 'tantque'; condition: Expression; corps: Instruction }
    | { genre: 'faire'; condition: Expression; corps: Instruction }
    | { genre: 'pour'; depart: Instruction[]; condition: Expression | null; suite: Expression[]; corps: Instruction }
    | { genre: 'pourChaque'; nom: string; type: TypeEcrit | null; valeurs: Expression; corps: Instruction }
    | { genre: 'selon'; valeur: Expression; cas: { valeur: Expression | null; instructions: Instruction[] }[] }
    | { genre: 'sortir' }
    | { genre: 'continuer' }
    | { genre: 'retour'; valeur: Expression | null }
    | { genre: 'vide' }
  )

export type InstructionDe<G extends Instruction['genre']> = Extract<Instruction, { genre: G }>

export interface Programme {
  source: string
  instructions: Instruction[]
  /** Pour chaque nom sans accents, la façon dont l'élève l'a écrit. */
  ecritures: Map<string, string>
}
