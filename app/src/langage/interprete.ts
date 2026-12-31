import type { Expression, ExpressionDe, Instruction, InstructionDe, Parametre, Programme, TypeEcrit } from './arbre'
import { analyser } from './analyseur'
import { appelerOutilJava, appelerSurTexte, OUTILS_JAVA } from './bibliotheque'
import { calculer, calculerUnaire, egaux } from './calculs'
import { ErreurTangara, nomProche, sansAccents, type Zone } from './erreurs'
import { peser, poidsTableau, poidsTexte, VALEURS_MAX } from './memoire'
import {
  Attente, Caractere, convertir, enTexte, estNombre, estObjet, Lancement, nomDuGenre, ranger, Reel, Tableau, TAILLE_TABLEAU_MAX, valeurParDefaut, versNombre,
  type Classe, type Commande, type Objet, type ParametreNatif, type Valeur,
} from './valeurs'

interface Variable {
  valeur: Valeur
  type: TypeEcrit | null
  /** tangara, écran et outils ne peuvent pas être remplacés. */
  protegee?: boolean
  /** L'expression « new … » qui a créé l'objet, s'il vient d'être créé. */
  creation?: Expression
}

interface FonctionEleve {
  nom: string
  type: TypeEcrit | null
  parametres: Parametre[]
  corps: Instruction[]
  /** Le texte où l'élève l'a écrite. */
  source: string
}

/** Où vivent les variables : un bloc regarde dans son parent, une fonction regarde dans les variables du programme. */
class Portee {
  readonly variables = new Map<string, Variable>()
  readonly parent: Portee | null
  /** Vrai pour le programme et pour chaque fonction : c'est là que va une variable créée sans type. */
  readonly principale: boolean
  /** Pour une fonction, les variables de celui qui l'a appelée : elles existent encore. */
  readonly appelant: Portee | null

  constructor(parent: Portee | null, principale: boolean, appelant: Portee | null = null) {
    this.appelant = appelant
    this.parent = parent
    this.principale = principale
  }

  chercher(nom: string): Variable | undefined {
    for (let portee: Portee | null = this; portee; portee = portee.parent) {
      const variable = portee.variables.get(nom)
      if (variable) return variable
    }
    return undefined
  }

  /** Toutes les valeurs que le programme garde à cet endroit. */
  *valeurs(): Generator<Valeur> {
    const reste: (Portee | null)[] = [this]
    const vues = new Set<Portee>()
    for (let portee = reste.pop(); portee !== undefined; portee = reste.pop()) {
      if (!portee || vues.has(portee)) continue
      vues.add(portee)
      for (const { valeur } of portee.variables.values()) yield valeur
      reste.push(portee.parent, portee.appelant)
    }
  }

  noms(): string[] {
    return [...this.variables.keys(), ...(this.parent?.noms() ?? [])]
  }
}

type Fin = undefined | 'sortir' | 'continuer' | { retour: Valeur | undefined }

/**
 * Le programme avance par petits pas. Il rend la main de temps en temps (`undefined`)
 * ou pour patienter (`Attente`) : c'est ce qui permet de l'arrêter à tout moment.
 */
export type Execution<T = void> = Generator<Attente | undefined, T, void>

export interface OptionsInterprete {
  classes: Map<string, { classe: Classe; creer: (valeurs: any[], signature: number, ancien?: Valeur) => Objet }>
  objets: Record<string, Objet>
  /** Appelée pour System.out.println. */
  ecrire: (texte: string) => void
  /** Appelée quand un nouvel objet prend le nom d'un autre. */
  remplacer?: (nom: string, ancien: Objet) => void
  /** Vrai quand le programme a assez travaillé et doit rendre la main. */
  doitCeder: () => boolean
}

const PAS_ENTRE_DEUX_CONTROLES = 256
const APPELS_IMBRIQUES_MAX = 400
const PROGRAMMES_IMBRIQUES_MAX = 50
/** Compter ce que le programme garde prend du temps : on ne le fait qu'après avoir créé tout cela. */
const CREEES_ENTRE_DEUX_PESEES = 1_000_000
const TYPES_JAVA = new Set(['String', 'Object', 'Integer', 'Double', 'Boolean'])

export class Interprete {
  /** Début de la dernière instruction commencée, dans `sourceCourante`. */
  positionCourante = 0
  sourceCourante = ''
  /** Valeur de la dernière instruction qui en donne une : la console la montre. */
  derniereValeur: Valeur | undefined
  private readonly ecritures = new Map<string, string>()
  private globale = new Portee(null, true)
  private fonctions = new Map<string, FonctionEleve[]>()
  private pas = 0
  private appelsImbriques = 0
  private programmesImbriques = 0
  /** Change à chaque fois que tout est oublié. */
  private oublis = 0
  private creees = 0
  /** Ce que contient la variable qui va recevoir le nouvel objet. */
  private ancien: Valeur | undefined
  private readonly options: OptionsInterprete

  constructor(options: OptionsInterprete) {
    this.options = options
    this.vider()
  }

  /** Oublie toutes les variables et les fonctions de l'élève. */
  vider() {
    this.oublier(null)
    this.appelsImbriques = this.programmesImbriques = this.creees = 0
  }

  /**
   * Comme `vider`, pendant qu'un programme s'exécute : celui-ci continue avec des variables neuves.
   * `garder` : le texte dont les fonctions restent. Il peut les écrire plus bas, ou être dans l'une d'elles.
   */
  oublier(garder: string | null) {
    this.oublis++
    this.globale.variables.clear()
    for (const [nom, memes] of [...this.fonctions]) {
      const gardees = memes.filter((f) => f.source === garder)
      if (gardees.length) this.fonctions.set(nom, gardees)
      else this.fonctions.delete(nom)
    }
    for (const [nom, objet] of Object.entries(this.options.objets)) {
      this.globale.variables.set(nom, { valeur: objet, type: null, protegee: true })
    }
  }

  variable(nom: string): Valeur | undefined {
    return this.globale.variables.get(sansAccents(nom))?.valeur
  }

  /** Les noms sont comparés sans accents, mais montrés à l'élève comme il les a écrits. */
  private joli(nom: string): string {
    return this.ecritures.get(nom) ?? this.options.objets[nom]?.classe.nom ?? nom
  }

  /** Nom donné par l'élève à un objet, s'il en a un. */
  nomDe(objet: Objet): string | null {
    for (const [nom, variable] of this.globale.variables) if (variable.valeur === objet) return this.joli(nom)
    return null
  }

  *executer(programme: Programme): Execution {
    for (const [nom, ecrit] of programme.ecritures) this.ecritures.set(nom, ecrit)
    this.sourceCourante = programme.source
    this.declarerFonctions(programme.instructions)
    let { oublis } = this
    for (const [n, instruction] of programme.instructions.entries()) {
      const fin = yield* this.instruction(instruction, this.globale)
      if (oublis !== this.oublis) {
        // tangara.initialiser() a tout oublié, même les fonctions que ce programme écrit plus bas.
        this.declarerFonctions(programme.instructions.slice(n + 1))
        oublis = this.oublis
      }
      if (fin === 'sortir' || fin === 'continuer') {
        throw new ErreurTangara(`${fin === 'sortir' ? 'break' : 'continue'} s'utilise seulement dans une boucle`, 'Place cette commande dans un for ou un while.', instruction)
      }
      if (fin) return
    }
  }

  /** Exécute un autre programme à la place de la commande qui le demande. Ses variables et ses fonctions restent ensuite. */
  private *inclure({ source, echouer }: Lancement, e: Expression): Execution {
    if (this.programmesImbriques >= PROGRAMMES_IMBRIQUES_MAX) {
      throw new ErreurTangara('ces programmes se lancent l\'un l\'autre sans s\'arrêter', 'Un programme qui se lance lui-même recommence sans fin. Lance-le plutôt avec un bouton.', e)
    }
    const [avant, position] = [this.sourceCourante, this.positionCourante]
    this.programmesImbriques++
    try {
      yield* this.executer(analyser(source))
    } catch (erreur) {
      echouer(erreur, this.sourceCourante === source ? this.positionCourante : 0)
    } finally {
      this.programmesImbriques--
      this.sourceCourante = avant
      this.positionCourante = position
    }
  }

  // ----- Instructions -----

  private declarerFonctions(instructions: Instruction[]) {
    for (const instruction of instructions) {
      if (instruction.genre !== 'fonction') continue
      const memes = (this.fonctions.get(instruction.nom) ?? []).filter((f) => f.parametres.length !== instruction.parametres.length)
      memes.push({ ...instruction, source: this.sourceCourante })
      this.fonctions.set(instruction.nom, memes)
    }
  }

  private *instruction(i: Instruction, portee: Portee): Execution<Fin> {
    this.positionCourante = i.debut
    if (++this.pas >= PAS_ENTRE_DEUX_CONTROLES) {
      this.pas = 0
      if (this.options.doitCeder()) yield undefined
    }
    switch (i.genre) {
      case 'expression':
        this.derniereValeur = yield* this.evaluer(i.expression, portee)
        return
      case 'declaration':
        yield* this.declarer(i, portee)
        return
      case 'bloc':
        return yield* this.bloc(i.instructions, new Portee(portee, false))
      case 'si':
        if (yield* this.condition(i.condition, portee, 'if')) return yield* this.instruction(i.alors, portee)
        if (i.sinon) return yield* this.instruction(i.sinon, portee)
        return
      case 'tantque':
        while (yield* this.condition(i.condition, portee, 'while')) {
          const fin = yield* this.instruction(i.corps, portee)
          if (fin === 'sortir') break
          if (typeof fin === 'object') return fin
        }
        return
      case 'faire':
        do {
          const fin = yield* this.instruction(i.corps, portee)
          if (fin === 'sortir') break
          if (typeof fin === 'object') return fin
        } while (yield* this.condition(i.condition, portee, 'while'))
        return
      case 'pour':
        return yield* this.pour(i, portee)
      case 'pourChaque':
        return yield* this.pourChaque(i, portee)
      case 'selon':
        return yield* this.selon(i, portee)
      case 'sortir':
        return 'sortir'
      case 'continuer':
        return 'continuer'
      case 'retour':
        return { retour: i.valeur ? yield* this.evaluer(i.valeur, portee) : undefined }
      case 'fonction':
        this.declarerFonctions([i])
        return
      case 'vide':
        return
    }
  }

  private *bloc(instructions: Instruction[], portee: Portee): Execution<Fin> {
    for (const instruction of instructions) {
      const fin = yield* this.instruction(instruction, portee)
      if (fin) return fin
    }
    return
  }

  private *condition(e: Expression, portee: Portee, motCle: string): Execution<boolean> {
    const valeur = yield* this.evaluer(e, portee)
    if (typeof valeur === 'boolean') return valeur
    throw new ErreurTangara(`${motCle} attend une condition`, `Une condition est vraie ou fausse, comme score > 10. Ici il y a ${nomDuGenre(valeur)}.`, e)
  }

  private *pour(i: InstructionDe<'pour'>, exterieure: Portee): Execution<Fin> {
    const portee = new Portee(exterieure, false)
    for (const depart of i.depart) yield* this.instruction(depart, portee)
    while (i.condition ? yield* this.condition(i.condition, portee, 'for') : true) {
      const fin = yield* this.instruction(i.corps, portee)
      if (fin === 'sortir') break
      if (typeof fin === 'object') return fin
      for (const suite of i.suite) yield* this.evaluer(suite, portee)
    }
    return
  }

  private *pourChaque(i: InstructionDe<'pourChaque'>, exterieure: Portee): Execution<Fin> {
    const valeurs = yield* this.evaluer(i.valeurs, exterieure)
    if (!(valeurs instanceof Tableau)) throw new ErreurTangara('ce for a besoin d\'un tableau', `Ici il y a ${nomDuGenre(valeurs)}.`, i.valeurs)
    if (i.type) this.verifierType(i.type)
    for (const element of valeurs.elements) {
      const portee = new Portee(exterieure, false)
      portee.variables.set(i.nom, { valeur: this.a(i.valeurs, () => ranger(element, i.type)), type: i.type })
      const fin = yield* this.instruction(i.corps, portee)
      if (fin === 'sortir') break
      if (typeof fin === 'object') return fin
    }
    return
  }

  private *selon(i: InstructionDe<'selon'>, portee: Portee): Execution<Fin> {
    const valeur = yield* this.valeur(i.valeur, portee)
    let depart = -1
    for (let n = 0; n < i.cas.length && depart === -1; n++) {
      const cas = i.cas[n]!.valeur
      if (cas && egaux(valeur, yield* this.valeur(cas, portee))) depart = n
    }
    if (depart === -1) depart = i.cas.findIndex((cas) => cas.valeur === null)
    if (depart === -1) return
    const interieure = new Portee(portee, false)
    for (const cas of i.cas.slice(depart)) {
      const fin = yield* this.bloc(cas.instructions, interieure)
      if (fin === 'sortir') return
      if (fin) return fin
    }
    return
  }

  private *declarer(i: InstructionDe<'declaration'>, portee: Portee): Execution {
    this.verifierType(i.type)
    for (const v of i.variables) {
      this.verifierNomLibre(v.nom, v.zoneNom)
      const type: TypeEcrit = { ...i.type, dimensions: v.dimensions }
      let valeur: Valeur
      if (!v.valeur) valeur = valeurParDefaut(type)
      else if (v.valeur.genre === 'listeValeurs') valeur = yield* this.tableauDepuisListe(v.valeur, type, portee)
      else {
        this.ancien = portee.variables.get(v.nom)?.valeur
        const calculee = yield* this.evaluer(v.valeur, portee)
        valeur = this.a(v.valeur, () => ranger(calculee, type))
      }
      if (v.valeur) this.verifierRemplacement(v.nom, portee.variables.get(v.nom), v.valeur, valeur)
      portee.variables.set(v.nom, { valeur, type, creation: v.valeur?.genre === 'nouveau' ? v.valeur : undefined })
    }
  }

  /** L'élève donne à un nouvel objet le nom d'un autre. Dans une boucle, c'est voulu : la même ligne crée tous les objets. */
  private verifierRemplacement(nom: string, variable: Variable | undefined, creation: Expression, nouvelle: Valeur | undefined) {
    if (creation.genre === 'nouveau' && variable?.valeur !== nouvelle && variable?.creation && variable.creation !== creation && estObjet(variable.valeur)) this.options.remplacer?.(this.joli(nom), variable.valeur)
  }

  private verifierNomLibre(nom: string, zone: Zone) {
    if (this.globale.variables.get(nom)?.protegee) {
      throw new ErreurTangara(`${this.joli(nom)} est déjà un objet de Tangara`, 'Choisis un autre nom pour ta variable.', zone)
    }
  }

  private verifierType(type: TypeEcrit) {
    if (type.simple || TYPES_JAVA.has(type.nom) || this.options.classes.has(type.nom)) return
    throw this.nomInconnu(type.nom, type, `l'objet ${this.joli(type.nom)} n'existe pas`, [...TYPES_JAVA, ...this.nomsClasses()])
  }

  private nomsClasses(): string[] {
    return [...this.options.classes.values()].map((c) => c.classe.nom)
  }

  private nomInconnu(ecrit: string, zone: Zone, titre: string, connus: string[]): ErreurTangara {
    const trouve = nomProche(ecrit, connus)
    const proche = trouve && this.joli(trouve)
    const correctif = proche ? { debut: zone.debut, fin: zone.fin, texte: proche } : null
    return new ErreurTangara(titre, proche ? `Tu voulais peut-être écrire ${proche}.` : 'Vérifie que ce nom est bien écrit et qu\'il a été créé plus haut.', { debut: zone.debut, fin: zone.fin }, correctif)
  }

  // ----- Expressions -----

  /** Évalue une expression qui doit donner une valeur. */
  private *valeur(e: Expression, portee: Portee): Execution<Valeur> {
    const v = yield* this.evaluer(e, portee)
    if (v === undefined) throw new ErreurTangara('cette commande ne donne pas de valeur', 'On ne peut pas l\'utiliser à cet endroit.', e)
    return v
  }

  private *evaluer(e: Expression, portee: Portee): Execution<Valeur | undefined> {
    switch (e.genre) {
      case 'entier':
      case 'long':
      case 'texte':
      case 'booleen':
        return e.valeur
      case 'reel':
        return new Reel(e.valeur, e.court)
      case 'caractere':
        return new Caractere(e.valeur)
      case 'null':
        return null
      case 'nom':
        return this.lire(e, portee)
      case 'binaire': {
        const gauche = yield* this.evaluer(e.gauche, portee)
        const droite = yield* this.evaluer(e.droite, portee)
        return this.garder(this.a(e, () => calculer(e.operateur, gauche, droite)), e, portee)
      }
      case 'logique': {
        const gauche = yield* this.condition(e.gauche, portee, e.operateur)
        if (e.operateur === '&&' ? !gauche : gauche) return gauche
        return yield* this.condition(e.droite, portee, e.operateur)
      }
      case 'unaire': {
        const v = yield* this.evaluer(e.operande, portee)
        return this.a(e, () => calculerUnaire(e.operateur, v))
      }
      case 'choix':
        return this.accorder(yield* this.evaluer((yield* this.condition(e.condition, portee, '?')) ? e.alors : e.sinon, portee), e, portee)
      case 'conversion': {
        this.verifierType(e.type)
        const v = yield* this.evaluer(e.valeur, portee)
        return this.a(e, () => convertir(v, e.type))
      }
      case 'estUn': {
        this.verifierType(e.type)
        const v = yield* this.valeur(e.valeur, portee)
        if (v === null) return false
        try {
          ranger(v, e.type)
          return true
        } catch {
          return false
        }
      }
      case 'affectation':
        return yield* this.affecter(e, portee)
      case 'increment': {
        const lieu = yield* this.lieu(e.cible, portee)
        const avant = lieu.lire()
        if (avant === undefined || !estNombre(avant)) throw new ErreurTangara('++ et -- s\'utilisent sur un nombre', `Ici il y a ${nomDuGenre(avant)}.`, e)
        const apres = this.a(e, () => calculer('+', avant instanceof Caractere ? versNombre(avant) : avant, e.pas))
        const rangee = this.a(e, () => lieu.ecrire(avant instanceof Caractere ? new Caractere(String.fromCharCode(versNombre(avant) + e.pas)) : apres))
        return e.avant ? rangee : avant
      }
      case 'champ':
        return yield* this.champ(e, portee)
      case 'case':
        return (yield* this.lieu(e, portee)).lire()
      case 'nouveauTableau':
        return yield* this.nouveauTableau(e, portee)
      case 'listeValeurs':
        throw new ErreurTangara('ces accolades sont mal placées ici', 'Écris par exemple int[] notes = {12, 15, 9};', e)
      case 'nouveau':
        return yield* this.nouveau(e, portee)
      case 'appel':
        return yield* this.appel(e, portee)
    }
  }

  /** En Java, si une des deux valeurs de ? : est à virgule, l'autre le devient : true ? 1 : 2.0 donne 1.0. */
  private accorder(v: Valeur | undefined, e: ExpressionDe<'choix'>, portee: Portee): Valeur | undefined {
    if (v === undefined || !estNombre(v) || (v instanceof Reel && !v.court)) return v
    const genres = [this.genreReel(e.alors, portee), this.genreReel(e.sinon, portee)]
    if (genres.includes('double')) return new Reel(versNombre(v))
    return genres.includes('float') ? new Reel(versNombre(v), true) : v
  }

  /** Dit si une expression est à virgule, sans l'exécuter, quand son écriture suffit pour le savoir. */
  private genreReel(e: Expression, portee: Portee): 'double' | 'float' | null {
    switch (e.genre) {
      case 'reel':
        return e.court ? 'float' : 'double'
      case 'nom': {
        const type = portee.chercher(e.nom)?.type
        return type?.dimensions === 0 && (type.nom === 'double' || type.nom === 'float') ? type.nom : null
      }
      case 'conversion':
        return e.type.dimensions === 0 && (e.type.nom === 'double' || e.type.nom === 'float') ? e.type.nom : null
      case 'unaire':
        return this.genreReel(e.operande, portee)
      case 'binaire': {
        if (!['+', '-', '*', '/', '%'].includes(e.operateur)) return null
        const genres = [this.genreReel(e.gauche, portee), this.genreReel(e.droite, portee)]
        return genres.includes('double') ? 'double' : genres.includes('float') ? 'float' : null
      }
      default:
        return null
    }
  }

  private lire(e: ExpressionDe<'nom'>, portee: Portee): Valeur {
    const variable = portee.chercher(e.nom)
    if (variable) return variable.valeur
    if (this.options.classes.has(e.nom)) {
      throw new ErreurTangara(`${this.joli(e.nom)} est un modèle d'objet, pas un objet`, `Crée d'abord un objet : p = new ${this.joli(e.nom)}();`, e)
    }
    if (this.fonctions.has(e.nom)) {
      throw new ErreurTangara(`il manque les parenthèses après ${this.joli(e.nom)}`, 'Pour lancer une fonction, ajoute des parenthèses.', e, { debut: e.fin, fin: e.fin, texte: '()' })
    }
    throw this.nomInconnu(e.nom, e, `${this.joli(e.nom)} n'existe pas`, [...portee.noms(), ...Object.keys(OUTILS_JAVA)])
  }

  private *affecter(e: ExpressionDe<'affectation'>, portee: Portee): Execution<Valeur> {
    const lieu = yield* this.lieu(e.cible, portee)
    let valeur: Valeur | undefined
    if (e.operateur === null) {
      this.ancien = e.cible.genre === 'nom' ? portee.chercher(e.cible.nom)?.valeur : undefined
      valeur = yield* this.evaluer(e.valeur, portee)
    } else {
      const avant = lieu.lire()
      const ajout = yield* this.evaluer(e.valeur, portee)
      const resultat = this.garder(this.a(e, () => calculer(e.operateur!, avant, ajout)), e, portee)
      // En Java, x += 1.5 garde le type de x.
      valeur = lieu.type?.simple && lieu.type.dimensions === 0 ? this.a(e, () => convertir(resultat, lieu.type!)) : resultat
    }
    if (e.operateur !== null || e.cible.genre !== 'nom') return this.a(e.valeur, () => lieu.ecrire(valeur))
    const { nom } = e.cible
    this.verifierRemplacement(nom, portee.chercher(nom), e.valeur, valeur)
    const rangee = this.a(e.valeur, () => lieu.ecrire(valeur))
    const variable = portee.chercher(nom)
    if (variable) variable.creation = e.valeur.genre === 'nouveau' ? e.valeur : undefined
    return rangee
  }

  /** Un endroit où l'on peut lire et ranger une valeur : une variable ou une case de tableau. */
  private *lieu(e: Expression, portee: Portee): Execution<{ type: TypeEcrit | null; lire: () => Valeur; ecrire: (v: Valeur | undefined) => Valeur }> {
    if (e.genre === 'nom') {
      this.verifierNomLibre(e.nom, e)
      return {
        type: portee.chercher(e.nom)?.type ?? null,
        lire: () => this.lire(e, portee),
        ecrire: (v) => {
          const variable = portee.chercher(e.nom)
          const rangee = ranger(v, variable?.type ?? null)
          if (variable) variable.valeur = rangee
          else {
            let principale = portee
            while (!principale.principale) principale = principale.parent!
            principale.variables.set(e.nom, { valeur: rangee, type: null })
          }
          return rangee
        },
      }
    }
    if (e.genre === 'case') {
      const tableau = yield* this.valeur(e.cible, portee)
      const indice = yield* this.valeur(e.indice, portee)
      if (!(tableau instanceof Tableau)) throw new ErreurTangara('les crochets s\'utilisent avec un tableau', `Ici il y a ${nomDuGenre(tableau)}.`, e.cible)
      const n = indice instanceof Caractere ? versNombre(indice) : indice
      if (typeof n !== 'number') throw new ErreurTangara('la position doit être un nombre entier', `Ici il y a ${nomDuGenre(indice)}.`, e.indice)
      const taille = tableau.elements.length
      if (n < 0 || n >= taille) {
        const aide = taille === 0 ? 'Ce tableau est vide.' : `Ce tableau a ${taille} case${taille > 1 ? 's' : ''} : les positions vont de 0 à ${taille - 1}.`
        throw new ErreurTangara(`la case ${n} n'existe pas`, aide, e.indice)
      }
      return {
        type: tableau.type,
        lire: () => tableau.elements[n]!,
        ecrire: (v) => (tableau.elements[n] = ranger(v, tableau.type)),
      }
    }
    throw new ErreurTangara('on ne peut rien ranger ici', 'Utilise une variable ou une case de tableau.', e)
  }

  private *champ(e: ExpressionDe<'champ'>, portee: Portee): Execution<Valeur> {
    if (e.cible.genre === 'nom' && !portee.chercher(e.cible.nom)) {
      const constantes = Object.hasOwn(OUTILS_JAVA, e.cible.nom) ? OUTILS_JAVA[e.cible.nom]!.constantes : undefined
      if (constantes) {
        if (Object.hasOwn(constantes, e.nom)) return constantes[e.nom]!
        throw this.nomInconnu(e.nom, e.zoneNom, `${this.joli(e.cible.nom)}.${this.joli(e.nom)} n'existe pas`, Object.keys(constantes))
      }
    }
    const cible = yield* this.valeur(e.cible, portee)
    if (cible instanceof Tableau && e.nom === 'length') return cible.elements.length
    if (cible === null) throw this.objetVide(e.cible)
    throw new ErreurTangara(`il manque les parenthèses après ${this.joli(e.nom)}`, 'Une commande se termine toujours par des parenthèses.', e, { debut: e.fin, fin: e.fin, texte: '()' })
  }

  private *nouveauTableau(e: ExpressionDe<'nouveauTableau'>, portee: Portee): Execution<Valeur> {
    this.verifierType(e.type)
    if (e.valeurs) return yield* this.tableauDepuisListe(e.valeurs as ExpressionDe<'listeValeurs'>, e.type, portee)
    const tailles: number[] = []
    let total = 1
    for (const expression of e.tailles) {
      const taille = yield* this.valeur(expression, portee)
      if (typeof taille !== 'number') throw new ErreurTangara('la taille d\'un tableau est un nombre entier', `Ici il y a ${nomDuGenre(taille)}.`, expression)
      if (taille < 0) throw new ErreurTangara('un tableau ne peut pas avoir une taille négative', 'Donne 0 ou plus.', expression)
      total *= Math.max(1, taille)
      if (total > TAILLE_TABLEAU_MAX) throw new ErreurTangara('ce tableau est beaucoup trop grand', `La taille maximale est ${TAILLE_TABLEAU_MAX}.`, expression)
      tailles.push(taille)
    }
    // Un tableau de tableaux coûte aussi pour chacun de ses morceaux.
    let morceaux = 1
    let poids = 0
    for (const taille of tailles) {
      poids += morceaux * poidsTableau(taille)
      morceaux *= taille
    }
    this.compter(poids, e, portee)
    const creer = (niveau: number): Tableau => {
      const type: TypeEcrit = { ...e.type, dimensions: e.type.dimensions - niveau - 1 }
      const dernier = niveau === tailles.length - 1
      return new Tableau(type, Array.from({ length: tailles[niveau]! }, () => (dernier ? valeurParDefaut(type) : creer(niveau + 1))))
    }
    return creer(0)
  }

  private *tableauDepuisListe(liste: ExpressionDe<'listeValeurs'>, type: TypeEcrit, portee: Portee): Execution<Valeur> {
    if (type.dimensions === 0) {
      throw new ErreurTangara('ces accolades créent un tableau', `Ajoute des crochets après le type : ${this.joli(type.nom)}[].`, liste, null)
    }
    const typeElement: TypeEcrit = { ...type, dimensions: type.dimensions - 1 }
    const elements: Valeur[] = []
    for (const element of liste.elements) {
      if (element.genre === 'listeValeurs') elements.push(yield* this.tableauDepuisListe(element, typeElement, portee))
      else {
        const v = yield* this.evaluer(element, portee)
        elements.push(this.a(element, () => ranger(v, typeElement)))
      }
    }
    this.compter(poidsTableau(elements.length), liste, portee)
    return new Tableau(typeElement, elements)
  }

  private *listeArguments(expressions: Expression[], portee: Portee): Execution<Valeur[]> {
    const valeurs: Valeur[] = []
    for (const e of expressions) valeurs.push(yield* this.valeur(e, portee))
    return valeurs
  }

  private *nouveau(e: ExpressionDe<'nouveau'>, portee: Portee): Execution<Valeur> {
    // Lu tout de suite : un paramètre peut créer un autre objet.
    const { ancien } = this
    this.ancien = undefined
    const modele = this.options.classes.get(e.classe)
    if (!modele) throw this.nomInconnu(e.classe, e.zoneNom, `l'objet ${this.joli(e.classe)} n'existe pas`, this.nomsClasses())
    const valeurs = yield* this.listeArguments(e.arguments, portee)
    const signatures = modele.classe.constructeurs.map((c) => ({ nom: modele.classe.nom, ...c }))
    const { signature, valeurs: natives } = this.a(e, () => choisirSignature(signatures, valeurs))
    const objet = this.a(e, () => modele.creer(natives, signature, ancien))
    for (let attente: Attente | void | null = objet.pret; attente;) {
      const suite: Attente['suite'] = attente.suite
      yield attente
      const suivante = suite && this.a(e, suite)
      attente = suivante instanceof Attente ? suivante : null
    }
    // Un objet comme Tableau peut déjà contenir beaucoup de valeurs.
    this.compter(10 + (objet.objetsRanges?.().length ?? 0), e, portee)
    return objet
  }

  private *appel(e: ExpressionDe<'appel'>, portee: Portee): Execution<Valeur | undefined> {
    if (e.cible === null) return yield* this.appelFonction(e, portee)

    if (e.cible.genre === 'nom' && !portee.chercher(e.cible.nom) && Object.hasOwn(OUTILS_JAVA, e.cible.nom)) {
      const outil = e.cible.nom
      const valeurs = yield* this.listeArguments(e.arguments, portee)
      return this.garder(this.a(e, () => appelerOutilJava(outil, e.nom, valeurs)), e, portee)
    }
    if (e.cible.genre === 'champ' && e.cible.nom === 'out' && e.cible.cible.genre === 'nom' && e.cible.cible.nom === 'System' && (e.nom === 'println' || e.nom === 'print')) {
      const valeurs = yield* this.listeArguments(e.arguments, portee)
      this.options.ecrire(valeurs.map(enTexte).join(' '))
      return undefined
    }

    const cible = yield* this.valeur(e.cible, portee)
    if (cible === null) throw this.objetVide(e.cible)
    const valeurs = yield* this.listeArguments(e.nom === 'comparerType' ? this.modelesEnTextes(e.arguments, portee) : e.arguments, portee)
    if (typeof cible === 'string') return this.garder(this.a(e, () => appelerSurTexte(cible, e.nom, valeurs)), e, portee)
    if (!estObjet(cible)) {
      throw new ErreurTangara(`${nomDuGenre(cible)} n'a pas de commandes`, 'Le point s\'utilise après un objet, comme personnage.avancer(100).', e)
    }
    this.compter(1, e, portee)
    const resultat = this.concernant(cible.classe.nom, () => this.commander(cible, e, valeurs))
    if (resultat instanceof Attente || resultat instanceof Lancement) {
      for (let etape: Attente | Lancement | void = resultat; etape;) {
        if (etape instanceof Lancement) {
          yield* this.inclure(etape, e)
          break
        }
        const suite: Attente['suite'] = etape.suite
        yield etape
        etape = suite ? this.a(e, () => this.concernant(cible.classe.nom, suite)) : undefined
      }
      return undefined
    }
    return resultat as Valeur | undefined
  }

  /** outils.comparerType(objet, Personnage) est la seule commande où un modèle d'objet s'écrit comme une valeur. */
  private modelesEnTextes(expressions: Expression[], portee: Portee): Expression[] {
    return expressions.map((e) => (e.genre === 'nom' && !portee.chercher(e.nom) && this.options.classes.has(e.nom) ? { genre: 'texte', valeur: e.nom, debut: e.debut, fin: e.fin } : e))
  }

  private commander(cible: Objet, e: ExpressionDe<'appel'>, valeurs: Valeur[]): unknown {
    const commandes = cible.classe.commandes.filter((c) => sansAccents(c.nom) === e.nom)
    if (commandes.length === 0) {
      throw this.nomInconnu(e.nom, e.zoneNom, `${cible.classe.nom} ne connaît pas ${this.joli(e.nom)}`, cible.classe.commandes.map((c) => c.nom))
    }
    const { signature, valeurs: natives } = this.a(e, () => choisirSignature(commandes, valeurs))
    return this.a(e, () => (commandes[signature] as Commande).executer(cible, natives))
  }

  private *corps(fonction: FonctionEleve, portee: Portee): Execution<Fin> {
    const [source, position] = [this.sourceCourante, this.positionCourante]
    this.sourceCourante = fonction.source
    try {
      this.declarerFonctions(fonction.corps)
      return yield* this.bloc(fonction.corps, portee)
    } catch (erreur) {
      // La fonction a pu être écrite ailleurs que la commande qui l'appelle.
      if (erreur instanceof ErreurTangara && erreur.source === null) {
        erreur.source = fonction.source
        erreur.zone ??= { debut: this.positionCourante, fin: this.positionCourante }
      }
      throw erreur
    } finally {
      this.sourceCourante = source
      this.positionCourante = position
    }
  }

  /** eval("3 + 4") fait ce qui est écrit dans le texte, et donne le résultat, comme dans l'ancien Tangara. */
  private *calculerTexte(e: ExpressionDe<'appel'>, portee: Portee): Execution<Valeur | undefined> {
    const [texte] = yield* this.listeArguments(e.arguments, portee)
    if (typeof texte !== 'string') throw new ErreurTangara('eval attend un texte entre guillemets', `Tu donnes ${nomDuGenre(texte)}.`, e)
    if (this.appelsImbriques >= APPELS_IMBRIQUES_MAX) throw new ErreurTangara('eval s\'appelle lui-même sans s\'arrêter', 'Vérifie ce que tu lui donnes à calculer.', e)
    this.appelsImbriques++
    const position = this.positionCourante
    try {
      const { instructions } = analyser(texte, { pointVirguleFinalFacultatif: true, valeursPermises: true })
      this.derniereValeur = undefined
      const fin = yield* this.bloc(instructions, portee)
      if (typeof fin === 'object') return fin.retour
      return instructions.at(-1)?.genre === 'expression' ? this.derniereValeur : null
    } catch (erreur) {
      // L'endroit de l'erreur est dans ce texte, que l'élève ne voit pas : on montre la commande eval.
      if (erreur instanceof ErreurTangara && erreur.source === null) throw new ErreurTangara(erreur.titre, `${erreur.aide} Le texte donné à eval est "${texte.length > 60 ? `${texte.slice(0, 60)}…` : texte}".`, e)
      throw erreur
    } finally {
      this.appelsImbriques--
      this.positionCourante = position
    }
  }

  private *appelFonction(e: ExpressionDe<'appel'>, portee: Portee): Execution<Valeur | undefined> {
    const candidates = this.fonctions.get(e.nom)
    if (!candidates) {
      if (e.nom === 'eval' && e.arguments.length === 1) return yield* this.calculerTexte(e, portee)
      const commande = this.commandeSansObjet(e)
      if (commande) throw commande
      throw this.nomInconnu(e.nom, e.zoneNom, `la fonction ${this.joli(e.nom)} n'existe pas`, [...this.fonctions.keys()])
    }
    const fonction = candidates.find((f) => f.parametres.length === e.arguments.length)
    if (!fonction) {
      const n = candidates[0]!.parametres.length
      throw new ErreurTangara(`${this.joli(e.nom)} attend ${n} valeur${n > 1 ? 's' : ''}`, `Tu en donnes ${e.arguments.length}.`, e)
    }
    const valeurs = yield* this.listeArguments(e.arguments, portee)
    if (this.appelsImbriques >= APPELS_IMBRIQUES_MAX) {
      throw new ErreurTangara(`${this.joli(e.nom)} s'appelle elle-même sans s'arrêter`, 'Ajoute une condition if qui arrête les appels.', e)
    }
    const interieure = new Portee(this.globale, true, portee)
    fonction.parametres.forEach((p, n) => {
      if (p.type) this.verifierType(p.type)
      interieure.variables.set(p.nom, { valeur: this.a(e.arguments[n]!, () => ranger(valeurs[n], p.type)), type: p.type })
    })
    this.appelsImbriques++
    try {
      const fin = yield* this.corps(fonction, interieure)
      const retour = typeof fin === 'object' ? fin.retour : undefined
      if (!fonction.type || fonction.type.nom === 'void') return retour
      if (retour === undefined) {
        throw new ErreurTangara(`${this.joli(fonction.nom)} doit renvoyer une valeur`, `Elle est de type ${fonction.type.nom} : termine-la par return.`, e)
      }
      return this.a(e, () => ranger(retour, fonction.type))
    } finally {
      this.appelsImbriques--
    }
  }

  /** À appeler avant de créer quelque chose. Un programme qui garde trop de valeurs s'arrête ici, avec un message. */
  private compter(poids: number, zone: Zone, portee: Portee) {
    this.creees += poids
    if (this.creees < CREEES_ENTRE_DEUX_PESEES) return
    this.creees = 0
    if (peser(portee.valeurs()) + poids <= VALEURS_MAX) return
    throw new ErreurTangara('ce programme garde beaucoup trop de valeurs', 'Tes tableaux sont trop nombreux ou trop grands. Vérifie que ta boucle s\'arrête bien.', zone)
  }

  /** Compte un résultat tout neuf : un texte ou un tableau. */
  private garder<T extends Valeur | undefined>(resultat: T, zone: Zone, portee: Portee): T {
    if (typeof resultat === 'string') this.compter(1 + poidsTexte(resultat), zone, portee)
    else if (resultat instanceof Tableau) this.compter(poidsTableau(resultat.elements.length), zone, portee)
    return resultat
  }

  /** L'élève écrit avancer(100) ou écrire("a") sans dire à quel objet : on lui propose l'objet. */
  private commandeSansObjet(e: ExpressionDe<'appel'>): ErreurTangara | null {
    for (const [nom, variable] of this.globale.variables) {
      if (!estObjet(variable.valeur)) continue
      const commande = variable.valeur.classe.commandes.find((c) => sansAccents(c.nom) === e.nom)
      if (!commande) continue
      return new ErreurTangara(`il manque l'objet devant ${commande.nom}`, `Écris ${nom}.${commande.nom}(...).`, e.zoneNom, { debut: e.zoneNom.debut, fin: e.zoneNom.debut, texte: `${nom}.` })
    }
    return null
  }

  private objetVide(e: Expression): ErreurTangara {
    const nom = e.genre === 'nom' ? e.nom : 'cet objet'
    return new ErreurTangara(`${nom} est vide`, 'Donne-lui un objet avec new avant de l\'utiliser.', e)
  }

  /** Exécute une action et, en cas d'erreur, note l'objet concerné. */
  private concernant<T>(objet: string, action: () => T): T {
    try {
      return action()
    } catch (erreur) {
      if (erreur instanceof ErreurTangara) erreur.objet ??= objet
      throw erreur
    }
  }

  /** Exécute une action et, en cas d'erreur, indique l'endroit du programme concerné. */
  private a<T>(zone: Zone, action: () => T): T {
    try {
      return action()
    } catch (erreur) {
      if (erreur instanceof ErreurTangara && !erreur.zone) erreur.zone = { debut: zone.debut, fin: zone.fin }
      throw erreur
    }
  }
}

function listeParametres(parametres: ParametreNatif[]): string {
  return parametres.map((p) => p.nom).join(', ')
}

function versNatif(v: Valeur, p: ParametreNatif): unknown {
  switch (p.type) {
    case 'entier':
      if (estNombre(v) && !(v instanceof Caractere)) return Math.round(versNombre(v))
      break
    case 'nombre':
      if (estNombre(v) && !(v instanceof Caractere)) return versNombre(v)
      break
    case 'texte':
      if (typeof v === 'string') return v
      if (v instanceof Caractere) return v.c
      break
    case 'booleen':
      if (typeof v === 'boolean') return v
      break
    case 'tout':
      return v
  }
  return undefined
}

const ATTENDUS: Record<ParametreNatif['type'], string> = {
  entier: 'un nombre', nombre: 'un nombre', texte: 'un texte entre guillemets', booleen: 'true ou false', tout: 'une valeur',
}

/** Choisit la signature qui correspond aux valeurs données, ou explique ce qui est attendu. */
function choisirSignature(signatures: { nom: string; parametres: ParametreNatif[] }[], valeurs: Valeur[]): { signature: number; valeurs: unknown[] } {
  let presque: { signature: number; position: number } | null = null
  for (let signature = 0; signature < signatures.length; signature++) {
    const parametres = signatures[signature]!.parametres
    if (parametres.length !== valeurs.length) continue
    const natives = parametres.map((p, n) => versNatif(valeurs[n]!, p))
    const refusee = natives.indexOf(undefined)
    if (refusee === -1) return { signature, valeurs: natives }
    presque ??= { signature, position: refusee }
  }
  const nom = signatures[0]!.nom
  if (presque) {
    const parametre = signatures[presque.signature]!.parametres[presque.position]!
    throw new ErreurTangara(`${nom} attend ${ATTENDUS[parametre.type]}`, `Pour ${parametre.nom}, tu donnes ${nomDuGenre(valeurs[presque.position])}.`)
  }
  const formes = signatures.map((s) => `${nom}(${listeParametres(s.parametres)})`).join(' ou ')
  throw new ErreurTangara(`${nom} n'a pas le bon nombre de valeurs`, `Écris ${formes}.`)
}
