import type { Expression, Instruction, Parametre, Programme, TypeEcrit } from './arbre'
import { ErreurTangara, type Correctif, type Zone } from './erreurs'
import { analyserJetons, type Jeton } from './lexeur'

export interface OptionsAnalyse {
  /** Accepte une dernière commande sans point-virgule (ligne de commande, boutons). */
  pointVirguleFinalFacultatif?: boolean
  /** Accepte une valeur seule à la fin, comme « 3 + 4 » : la console la montre. */
  valeursPermises?: boolean
}

const TYPES_SIMPLES = new Set(['int', 'long', 'short', 'byte', 'float', 'double', 'boolean', 'char', 'void'])
const MODIFICATEURS = new Set(['final', 'static', 'public', 'private', 'protected', 'abstract'])
const MOTS_FRANCAIS: Record<string, string> = {
  si: 'if', sinon: 'else', tantque: 'while', pour: 'for', faire: 'do', retourner: 'return', retourne: 'return',
  nouveau: 'new', nouvelle: 'new', vrai: 'true', faux: 'false', rien: 'null',
}
const PRIORITES: string[][] = [
  ['||'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>=', 'instanceof'], ['<<', '>>', '>>>'], ['+', '-'], ['*', '/', '%'],
]
const AFFECTATIONS = new Set(['=', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=', '>>>='])
const PROFONDEUR_MAX = 200

/** Transforme le texte de l'élève en arbre, ou lance une ErreurTangara qui explique la première faute. */
export function analyser(source: string, options: OptionsAnalyse = {}): Programme {
  const jetons = analyserJetons(source)
  const ecritures = new Map<string, string>()
  for (const jeton of jetons) {
    const ecrit = source.slice(jeton.debut, jeton.fin)
    if (jeton.genre === 'nom' && ecrit !== jeton.valeur && !ecritures.has(jeton.valeur)) ecritures.set(jeton.valeur, ecrit)
  }
  return { source, instructions: new Analyseur(source, jetons, options).programme(), ecritures }
}

class Analyseur {
  private index = 0
  private profondeur = 0
  private readonly source: string
  private readonly jetons: Jeton[]
  private readonly options: OptionsAnalyse

  constructor(source: string, jetons: Jeton[], options: OptionsAnalyse) {
    this.source = source
    this.jetons = jetons
    this.options = options
  }

  programme(): Instruction[] {
    const instructions: Instruction[] = []
    while (this.jeton.genre !== 'fin') {
      if (this.est('}')) throw this.erreur('cette accolade } est en trop', 'Elle ne ferme aucun bloc. Efface-la, ou ajoute l\'accolade { qui manque avant.', this.jeton)
      instructions.push(this.instruction())
    }
    return instructions
  }

  // ----- Instructions -----

  private instruction(): Instruction {
    return this.enProfondeur(() => this.lireInstruction())
  }

  private lireInstruction(): Instruction {
    const debut = this.jeton
    if (this.est(';')) {
      this.avancer()
      return { genre: 'vide', ...this.zone(debut) }
    }
    if (this.est('{')) {
      const instructions = this.bloc()
      return { genre: 'bloc', instructions, ...this.zone(debut) }
    }
    if (debut.genre === 'motcle') {
      switch (debut.valeur) {
        case 'if': return this.si()
        case 'while': return this.tantque()
        case 'do': return this.faire()
        case 'for': return this.pour()
        case 'switch': return this.selon()
        case 'break':
        case 'continue':
          this.avancer()
          this.finInstruction()
          return { genre: debut.valeur === 'break' ? 'sortir' : 'continuer', ...this.zone(debut) }
        case 'return': {
          this.avancer()
          const valeur = this.est(';') || this.est('}') || this.jeton.genre === 'fin' ? null : this.expression()
          this.finInstruction()
          return { genre: 'retour', valeur, ...this.zone(debut) }
        }
        case 'else':
          throw this.erreur('ce else n\'a pas de if', 'Un else se place juste après le bloc d\'un if.', debut)
        case 'case':
        case 'default':
          throw this.erreur(`${debut.valeur} s'utilise seulement dans un switch`, 'Place cette ligne entre les accolades d\'un switch.', debut)
        case 'class': case 'interface': case 'enum': case 'import': case 'package':
        case 'try': case 'catch': case 'finally': case 'throw': case 'throws':
          throw this.erreur(`${debut.valeur} n'existe pas dans Tangara`, 'Tangara garde seulement les bases : objets, conditions, boucles et fonctions.', debut)
      }
    }
    while (this.jeton.genre === 'motcle' && MODIFICATEURS.has(this.jeton.valeur)) this.avancer()
    this.signalerMotFrancais()
    if (this.estFonction()) return this.fonction(debut)
    if (this.estDeclaration()) {
      const declaration = this.declaration(debut)
      this.finInstruction()
      return declaration
    }
    const expression = this.expression()
    this.verifierUtile(expression)
    this.finInstruction()
    return { genre: 'expression', expression, ...this.zone(debut) }
  }

  private verifierUtile(expression: Expression) {
    if (['appel', 'affectation', 'increment', 'nouveau'].includes(expression.genre)) return
    if (this.options.valeursPermises && expression.genre !== 'champ' && this.jeton.genre === 'fin') return
    if (this.jeton.genre === 'texte' && expression.genre !== 'texte') {
      const texte = this.source.slice(this.jeton.debut, this.jeton.fin)
      const nom = this.source.slice(expression.debut, expression.fin)
      throw this.erreur('il manque des parenthèses autour du texte', `Écris ${nom}(${texte}).`, { debut: expression.debut, fin: this.jeton.fin }, { debut: expression.debut, fin: this.jeton.fin, texte: `${nom}(${texte})` })
    }
    const ecrit = this.source.slice(expression.debut, expression.fin)
    if (expression.genre === 'champ') {
      throw this.erreur(`il manque les parenthèses après ${this.source.slice(expression.zoneNom.debut, expression.zoneNom.fin)}`, 'Une commande se termine toujours par des parenthèses, même vides.', expression, { debut: expression.fin, fin: expression.fin, texte: '()' })
    }
    if (expression.genre === 'nom' && this.jeton.genre === 'nom') return
    throw this.erreur('cette ligne ne fait rien', `${ecrit.length > 40 ? 'Ceci' : ecrit} est une valeur, pas une commande.`, expression)
  }

  private bloc(): Instruction[] {
    const ouvrante = this.attendre('{', 'il manque une accolade {', 'Un bloc commence par { et se termine par }.')
    const instructions: Instruction[] = []
    while (!this.est('}')) {
      if (this.jeton.genre === 'fin') {
        const fin = this.source.trimEnd().length
        throw this.erreur('cette accolade { n\'est jamais fermée', 'Ajoute une accolade } à la fin du bloc.', ouvrante, { debut: fin, fin, texte: '\n}' })
      }
      instructions.push(this.instruction())
    }
    this.avancer()
    return instructions
  }

  private condition(motCle: string): Expression {
    this.attendre('(', `il manque une parenthèse après ${motCle}`, `Écris la condition entre parenthèses : ${motCle} (condition).`)
    const expression = this.expression()
    this.fermerParenthese()
    if (expression.genre === 'affectation' && expression.operateur === null) {
      const place = this.source.indexOf('=', expression.cible.fin)
      throw this.erreur('un seul = ne compare pas', 'Pour comparer deux valeurs, écris == avec deux signes égal.', expression, { debut: place, fin: place + 1, texte: '==' })
    }
    return expression
  }

  private si(): Instruction {
    const debut = this.avancer()
    const condition = this.condition('if')
    this.refuserPointVirgule('if')
    const alors = this.instruction()
    let sinon: Instruction | null = null
    if (this.estMot('else')) {
      this.avancer()
      sinon = this.instruction()
    }
    return { genre: 'si', condition, alors, sinon, ...this.zone(debut) }
  }

  private tantque(): Instruction {
    const debut = this.avancer()
    const condition = this.condition('while')
    this.refuserPointVirgule('while')
    return { genre: 'tantque', condition, corps: this.instruction(), ...this.zone(debut) }
  }

  private faire(): Instruction {
    const debut = this.avancer()
    const corps = this.instruction()
    if (!this.estMot('while')) throw this.erreur('il manque while après ce do', 'Écris do { ... } while (condition);', debut)
    this.avancer()
    const condition = this.condition('while')
    this.finInstruction()
    return { genre: 'faire', corps, condition, ...this.zone(debut) }
  }

  private pour(): Instruction {
    const debut = this.avancer()
    this.attendre('(', 'il manque une parenthèse après for', 'Écris for (int i = 0; i < 10; i++).')
    const chaque = this.pourChaque(debut)
    if (chaque) return chaque
    const depart: Instruction[] = []
    if (!this.est(';')) {
      const jeton = this.jeton
      if (this.estDeclaration()) depart.push(this.declaration(jeton))
      else for (const expression of this.listeExpressions()) depart.push({ genre: 'expression', expression, debut: expression.debut, fin: expression.fin })
    }
    this.separateurPour()
    const condition = this.est(';') ? null : this.expression()
    this.separateurPour()
    const suite = this.est(')') ? [] : this.listeExpressions()
    this.fermerParenthese()
    this.refuserPointVirgule('for')
    return { genre: 'pour', depart, condition, suite, corps: this.instruction(), ...this.zone(debut) }
  }

  private pourChaque(debut: Jeton): Instruction | null {
    const retour = this.index
    let type: TypeEcrit | null = null
    if (this.estDeclaration()) type = this.type()
    if (this.jeton.genre === 'nom' && this.voir(1).valeur === ':' && this.voir(1).genre === 'signe') {
      const nom = this.avancer().valeur
      this.avancer()
      const valeurs = this.expression()
      this.fermerParenthese()
      this.refuserPointVirgule('for')
      return { genre: 'pourChaque', nom, type, valeurs, corps: this.instruction(), ...this.zone(debut) }
    }
    this.index = retour
    return null
  }

  private separateurPour() {
    if (this.est(';')) {
      this.avancer()
      return
    }
    const correctif = this.est(',') ? { debut: this.jeton.debut, fin: this.jeton.fin, texte: ';' } : null
    throw this.erreur('il manque un point-virgule dans ce for', 'Les trois parties sont séparées par des points-virgules : for (int i = 0; i < 10; i++).', this.precedent, correctif)
  }

  private selon(): Instruction {
    const debut = this.avancer()
    const valeur = this.condition('switch')
    const ouvrante = this.attendre('{', 'il manque une accolade { après switch', 'Écris switch (valeur) { case 1: ... break; }')
    const cas: { valeur: Expression | null; instructions: Instruction[] }[] = []
    while (!this.est('}')) {
      if (this.jeton.genre === 'fin') throw this.erreur('cette accolade { n\'est jamais fermée', 'Ajoute une accolade } à la fin du switch.', ouvrante)
      let valeurCas: Expression | null = null
      if (this.estMot('case')) {
        this.avancer()
        valeurCas = this.choix()
      } else if (this.estMot('default')) {
        this.avancer()
      } else {
        throw this.erreur('un switch contient seulement des case', 'Commence cette partie par case valeur: ou default:.', this.jeton)
      }
      this.attendre(':', 'il manque deux-points après ce case', 'Écris case 1: puis les commandes.')
      const instructions: Instruction[] = []
      while (!this.estMot('case') && !this.estMot('default') && !this.est('}') && !this.aLaFin()) instructions.push(this.instruction())
      cas.push({ valeur: valeurCas, instructions })
    }
    this.avancer()
    return { genre: 'selon', valeur, cas, ...this.zone(debut) }
  }

  private refuserPointVirgule(motCle: string) {
    if (!this.est(';')) return
    throw this.erreur(`ce point-virgule arrête le ${motCle}`, `Après la parenthèse du ${motCle}, ouvre directement une accolade {.`, this.jeton, { debut: this.jeton.debut, fin: this.jeton.fin, texte: '' })
  }

  // ----- Déclarations -----

  private estType(depart: number): number | null {
    const jeton = this.voir(depart)
    if (jeton.genre !== 'nom' && !(jeton.genre === 'motcle' && TYPES_SIMPLES.has(jeton.valeur))) return null
    let i = depart + 1
    while (this.signeEn(i, '[') && this.signeEn(i + 1, ']')) i += 2
    return i
  }

  private estDeclaration(): boolean {
    const apres = this.estType(0)
    if (apres === null) return false
    if (this.jeton.genre === 'motcle') return true
    const nom = this.voir(apres)
    const suite = this.voir(apres + 1)
    // Deux noms à la suite sur la même ligne : « Personnage p ».
    return nom.genre === 'nom' && !this.source.slice(this.jeton.debut, nom.debut).includes('\n') &&
      (suite.genre === 'fin' || (suite.genre === 'signe' && ['=', ';', ',', ':', '[', ')'].includes(suite.valeur)) || suite.genre !== 'signe')
  }

  private estFonction(): boolean {
    let i = this.signeEn(1, '(') ? 0 : this.estType(0)
    if (i === null || this.voir(i).genre !== 'nom' || !this.signeEn(i + 1, '(')) return false
    let niveau = 0
    for (i = i + 1; this.voir(i).genre !== 'fin'; i++) {
      if (this.signeEn(i, '(')) niveau++
      if (this.signeEn(i, ')') && --niveau === 0) return this.signeEn(i + 1, '{')
    }
    return false
  }

  private type(): TypeEcrit {
    const jeton = this.avancer()
    let dimensions = 0
    while (this.est('[') && this.signeEn(1, ']')) {
      this.avancer()
      this.avancer()
      dimensions++
    }
    return { nom: jeton.valeur, simple: jeton.genre === 'motcle', dimensions, ...this.zone(jeton) }
  }

  private nom(aide: string): Jeton {
    if (this.jeton.genre === 'nom') return this.avancer()
    if (this.jeton.genre === 'motcle') throw this.erreur(`${this.jeton.valeur} est un mot réservé`, 'Choisis un autre nom.', this.jeton)
    throw this.erreur('il manque un nom', aide, this.jetonVisible())
  }

  private declaration(debut: Jeton): Instruction {
    const type = this.type()
    if (type.nom === 'void') throw this.erreur('une variable ne peut pas être de type void', 'Utilise int, double, boolean ou String.', type)
    const variables: { nom: string; zoneNom: Zone; dimensions: number; valeur: Expression | null }[] = []
    do {
      if (variables.length > 0) this.avancer()
      const nom = this.nom('Donne un nom à ta variable, comme int score = 0;')
      let dimensions = type.dimensions
      while (this.est('[') && this.signeEn(1, ']')) {
        this.avancer()
        this.avancer()
        dimensions++
      }
      let valeur: Expression | null = null
      if (this.est('=')) {
        this.avancer()
        valeur = this.est('{') ? this.listeValeurs() : this.expression()
      }
      variables.push({ nom: nom.valeur, zoneNom: nom, dimensions, valeur })
    } while (this.est(','))
    return { genre: 'declaration', type, variables, ...this.zone(debut) }
  }

  private fonction(debut: Jeton): Instruction {
    const type = this.signeEn(1, '(') ? null : this.type()
    const nom = this.nom('Donne un nom à ta fonction.')
    this.avancer()
    const parametres: Parametre[] = []
    while (!this.est(')')) {
      if (parametres.length > 0) this.attendre(',', 'il manque une virgule', 'Sépare les paramètres par des virgules.')
      const depart = this.jeton
      const typeParametre = this.voir(1).genre === 'nom' || this.jeton.genre === 'motcle' || this.signeEn(1, '[') ? this.type() : null
      const nomParametre = this.nom('Donne un nom à ce paramètre, comme int distance.')
      parametres.push({ nom: nomParametre.valeur, type: typeParametre, ...this.zone(depart) })
    }
    this.avancer()
    const corps = this.bloc()
    return { genre: 'fonction', nom: nom.valeur, type, parametres, corps, ...this.zone(debut) }
  }

  // ----- Expressions -----

  private listeExpressions(): Expression[] {
    const liste = [this.expression()]
    while (this.est(',')) {
      this.avancer()
      liste.push(this.expression())
    }
    return liste
  }

  private expression(): Expression {
    return this.enProfondeur(() => {
      const gauche = this.choix()
      if (this.jeton.genre !== 'signe' || !AFFECTATIONS.has(this.jeton.valeur)) return gauche
      const signe = this.avancer()
      if (!['nom', 'champ', 'case'].includes(gauche.genre)) {
        throw this.erreur('on ne peut pas ranger une valeur ici', 'À gauche du signe =, écris le nom d\'une variable.', gauche)
      }
      const valeur = this.expression()
      return { genre: 'affectation', operateur: signe.valeur === '=' ? null : signe.valeur.slice(0, -1), cible: gauche, valeur, debut: gauche.debut, fin: valeur.fin }
    })
  }

  private choix(): Expression {
    const condition = this.binaire(0)
    if (!this.est('?')) return condition
    this.avancer()
    const alors = this.expression()
    this.attendre(':', 'il manque deux-points', 'Écris condition ? valeurSiVrai : valeurSiFaux.')
    const sinon = this.expression()
    return { genre: 'choix', condition, alors, sinon, debut: condition.debut, fin: sinon.fin }
  }

  private binaire(niveau: number): Expression {
    if (niveau === PRIORITES.length) return this.unaire()
    let gauche = this.binaire(niveau + 1)
    while ((this.jeton.genre === 'signe' || this.estMot('instanceof')) && PRIORITES[niveau]!.includes(this.jeton.valeur)) {
      const operateur = this.avancer().valeur
      if (operateur === 'instanceof') {
        const type = this.type()
        gauche = { genre: 'estUn', valeur: gauche, type, debut: gauche.debut, fin: type.fin }
        continue
      }
      const droite = this.binaire(niveau + 1)
      const zone = { debut: gauche.debut, fin: droite.fin }
      gauche = operateur === '&&' || operateur === '||'
        ? { genre: 'logique', operateur, gauche, droite, ...zone }
        : { genre: 'binaire', operateur, gauche, droite, ...zone }
    }
    return gauche
  }

  private unaire(): Expression {
    return this.enProfondeur(() => {
      const debut = this.jeton
      if (this.est('++') || this.est('--')) {
        const pas = this.avancer().valeur === '++' ? 1 : -1
        const cible = this.unaire()
        this.verifierModifiable(cible)
        return { genre: 'increment', cible, pas, avant: true, debut: debut.debut, fin: cible.fin }
      }
      if (this.est('-') && (this.voir(1).genre === 'entier' || this.voir(1).genre === 'long') && this.voir(1).debut === debut.fin) {
        this.avancer()
        return this.suffixes(this.nombreEntier(this.avancer(), true, debut.debut))
      }
      if (this.est('+') || this.est('-') || this.est('!') || this.est('~')) {
        const operateur = this.avancer().valeur as '+' | '-' | '!' | '~'
        const operande = this.unaire()
        return { genre: 'unaire', operateur, operande, debut: debut.debut, fin: operande.fin }
      }
      if (this.estConversion()) {
        this.avancer()
        const type = this.type()
        this.fermerParenthese()
        const valeur = this.unaire()
        return { genre: 'conversion', type, valeur, debut: debut.debut, fin: valeur.fin }
      }
      return this.suffixes(this.element())
    })
  }

  private estConversion(): boolean {
    if (!this.est('(')) return false
    const apres = this.estType(1)
    if (apres === null || !this.signeEn(apres, ')')) return false
    if (this.voir(1).genre === 'motcle') return true
    const suivant = this.voir(apres + 1)
    return ['nom', 'texte', 'caractere', 'entier', 'long', 'reel'].includes(suivant.genre) ||
      (suivant.genre === 'motcle' && ['new', 'null', 'true', 'false'].includes(suivant.valeur))
  }

  private verifierModifiable(cible: Expression) {
    if (['nom', 'champ', 'case'].includes(cible.genre)) return
    throw this.erreur('++ et -- s\'utilisent sur une variable', 'Écris par exemple i++.', cible)
  }

  private suffixes(depart: Expression): Expression {
    let expression = depart
    for (;;) {
      if (this.est('.')) {
        const point = this.avancer()
        if (this.jeton.genre !== 'nom') {
          if (this.jeton.genre === 'motcle' && this.source[point.fin] !== '\n') throw this.erreur(`${this.jeton.valeur} n'est pas une commande`, 'Après le point, écris le nom d\'une commande.', this.jeton)
          throw this.erreur('il manque une commande après le point', 'Après le point, écris le nom d\'une commande, comme avancer(100).', point)
        }
        const nom = this.avancer()
        if (this.est('(')) {
          const args = this.arguments()
          expression = { genre: 'appel', cible: expression, nom: nom.valeur, zoneNom: nom, arguments: args, debut: expression.debut, fin: this.precedent.fin }
        } else {
          expression = { genre: 'champ', cible: expression, nom: nom.valeur, zoneNom: nom, debut: expression.debut, fin: nom.fin }
        }
      } else if (this.est('[')) {
        this.avancer()
        const indice = this.expression()
        this.attendre(']', 'il manque un crochet ]', 'Écris la position entre crochets, comme notes[0].')
        expression = { genre: 'case', cible: expression, indice, debut: expression.debut, fin: this.precedent.fin }
      } else if (this.est('++') || this.est('--')) {
        this.verifierModifiable(expression)
        const pas = this.avancer().valeur === '++' ? 1 : -1
        expression = { genre: 'increment', cible: expression, pas, avant: false, debut: expression.debut, fin: this.precedent.fin }
      } else {
        return expression
      }
    }
  }

  private arguments(): Expression[] {
    const ouvrante = this.avancer()
    const liste: Expression[] = []
    if (this.est(')')) {
      this.avancer()
      return liste
    }
    for (;;) {
      if (this.jeton.genre === 'fin' || this.est(';')) throw this.parentheseManquante(ouvrante)
      liste.push(this.expression())
      if (this.est(')')) {
        this.avancer()
        return liste
      }
      if (!this.est(',')) throw this.parentheseManquante(ouvrante)
      this.avancer()
    }
  }

  private element(): Expression {
    const jeton = this.jeton
    const zone = { debut: jeton.debut, fin: jeton.fin }
    switch (jeton.genre) {
      case 'entier':
      case 'long':
        this.avancer()
        return this.nombreEntier(jeton, false, jeton.debut)
      case 'reel':
        this.avancer()
        return { genre: 'reel', valeur: Number(jeton.valeur.replace('f', '')), court: jeton.valeur.endsWith('f'), ...zone }
      case 'texte':
        this.avancer()
        return { genre: 'texte', valeur: jeton.valeur, ...zone }
      case 'caractere':
        this.avancer()
        return { genre: 'caractere', valeur: jeton.valeur, ...zone }
      case 'nom': {
        this.signalerMotFrancais()
        this.avancer()
        if (!this.est('(')) return { genre: 'nom', nom: jeton.valeur, ...zone }
        const args = this.arguments()
        return { genre: 'appel', cible: null, nom: jeton.valeur, zoneNom: zone, arguments: args, debut: jeton.debut, fin: this.precedent.fin }
      }
      case 'motcle':
        if (jeton.valeur === 'true' || jeton.valeur === 'false') {
          this.avancer()
          return { genre: 'booleen', valeur: jeton.valeur === 'true', ...zone }
        }
        if (jeton.valeur === 'null') {
          this.avancer()
          return { genre: 'null', ...zone }
        }
        if (jeton.valeur === 'new') return this.nouveau()
        throw this.erreur(`${jeton.valeur} est mal placé`, 'Vérifie ce qui est écrit juste avant ce mot.', jeton)
      case 'signe':
        if (this.est('(')) {
          this.avancer()
          const contenu = this.expression()
          this.fermerParenthese(jeton)
          return { ...contenu, debut: jeton.debut, fin: this.precedent.fin }
        }
        if (this.est('{')) return this.listeValeurs()
        throw this.valeurManquante()
      case 'fin':
        throw this.valeurManquante()
    }
  }

  private nombreEntier(jeton: Jeton, negatif: boolean, debut: number): Expression {
    const valeur = negatif ? -BigInt(jeton.valeur) : BigInt(jeton.valeur)
    const zone = { debut, fin: jeton.fin }
    if (jeton.genre === 'long') return { genre: 'long', valeur: BigInt.asIntN(64, valeur), ...zone }
    if (valeur > 2147483647n || valeur < -2147483648n) {
      throw this.erreur('ce nombre est trop grand', 'Un nombre entier va jusqu\'à 2147483647. Ajoute un L à la fin pour aller plus loin.', zone, { debut: jeton.fin, fin: jeton.fin, texte: 'L' })
    }
    return { genre: 'entier', valeur: Number(valeur), ...zone }
  }

  private nouveau(): Expression {
    const debut = this.avancer()
    if (this.estType(0) === null) throw this.erreur('il manque un nom d\'objet après new', 'Écris par exemple new Personnage("chat").', debut)
    const nom = this.avancer()
    if (this.est('(')) {
      const args = this.arguments()
      return { genre: 'nouveau', classe: nom.valeur, zoneNom: nom, arguments: args, ...this.zone(debut) }
    }
    if (this.est('[')) {
      const tailles: Expression[] = []
      let dimensions = 0
      while (this.est('[')) {
        this.avancer()
        dimensions++
        if (!this.est(']')) tailles.push(this.expression())
        this.attendre(']', 'il manque un crochet ]', 'Écris la taille entre crochets, comme new int[10].')
      }
      const valeurs = this.est('{') ? this.listeValeurs() : null
      if (tailles.length === 0 && !valeurs) throw this.erreur('il manque la taille du tableau', 'Écris le nombre de cases, comme new int[10].', debut)
      return { genre: 'nouveauTableau', type: { nom: nom.valeur, simple: nom.genre === 'motcle', dimensions, debut: nom.debut, fin: nom.fin }, tailles, valeurs, ...this.zone(debut) }
    }
    throw this.erreur(`il manque les parenthèses après ${this.source.slice(nom.debut, nom.fin)}`, 'Pour créer un objet, termine par des parenthèses.', { debut: debut.debut, fin: nom.fin }, { debut: nom.fin, fin: nom.fin, texte: '()' })
  }

  private listeValeurs(): Expression {
    const debut = this.avancer()
    const elements: Expression[] = []
    while (!this.est('}')) {
      if (elements.length > 0) this.attendre(',', 'il manque une virgule entre deux valeurs', 'Écris les valeurs ainsi : {1, 2, 3}.')
      if (this.est('}')) break
      elements.push(this.est('{') ? this.listeValeurs() : this.expression())
    }
    this.avancer()
    return { genre: 'listeValeurs', elements, ...this.zone(debut) }
  }

  // ----- Erreurs fréquentes -----

  private finInstruction() {
    if (this.est(';')) {
      this.avancer()
      return
    }
    if (this.options.pointVirguleFinalFacultatif && this.jeton.genre === 'fin') return
    const avant = this.precedent
    if (this.est(')')) throw this.erreur('cette parenthèse ) est en trop', 'Compte les parenthèses : il en faut autant de ( que de ).', this.jeton, { debut: this.jeton.debut, fin: this.jeton.fin, texte: '' })
    throw this.erreur('il manque un point-virgule', 'Chaque commande se termine par un point-virgule ;', avant, { debut: avant.fin, fin: avant.fin, texte: ';' })
  }

  private fermerParenthese(ouvrante: Zone = this.jeton) {
    if (!this.est(')')) throw this.parentheseManquante(ouvrante)
    this.avancer()
  }

  private parentheseManquante(ouvrante: Zone): ErreurTangara {
    const avant = this.precedent
    if (['nom', 'texte', 'entier', 'reel'].includes(this.jeton.genre) && ['nom', 'texte', 'entier', 'reel'].includes(avant.genre)) {
      return this.erreur('il manque un signe entre ces deux valeurs', 'Utilise + pour coller deux textes, ou une virgule pour séparer deux valeurs.', { debut: avant.debut, fin: this.jeton.fin })
    }
    return this.erreur('il manque une parenthèse fermante', 'Chaque parenthèse ( doit être refermée par ).', { debut: Math.min(ouvrante.debut, avant.debut), fin: avant.fin }, { debut: avant.fin, fin: avant.fin, texte: ')' })
  }

  private valeurManquante(): ErreurTangara {
    // Dans la commande d'un objet, l'élève oublie souvent les guillemets.
    if (this.est('%')) return this.erreur('le signe % est mal placé', 'Dans la commande d\'un objet, écris-le entre guillemets : "%". Ailleurs, il se met entre deux nombres, comme 7 % 2.', this.jeton)
    const avant = this.precedent
    if (avant.genre === 'signe') {
      const zone = { debut: avant.debut, fin: avant.fin }
      return this.erreur(`il manque une valeur après ${avant.valeur}`, 'Écris un nombre, un texte ou le nom d\'une variable.', zone)
    }
    return this.erreur(`le signe ${this.jeton.valeur} est mal placé`, 'Vérifie ce qui est écrit juste avant ce signe.', this.jeton)
  }

  private signalerMotFrancais() {
    const jeton = this.jeton
    if (jeton.genre !== 'nom') return
    const traduction = MOTS_FRANCAIS[jeton.valeur.toLowerCase()]
    if (!traduction) return
    const suivant = this.voir(1)
    const commeBloc = ['if', 'while', 'for'].includes(traduction) && suivant.valeur === '(' && suivant.genre === 'signe'
    const commeMot = ['new', 'return', 'else', 'do'].includes(traduction) && (['nom', 'motcle', 'entier', 'texte'].includes(suivant.genre) || (suivant.valeur === '{' && suivant.genre === 'signe'))
    if (commeBloc || commeMot) {
      throw this.erreur(`${this.source.slice(jeton.debut, jeton.fin)} s'écrit ${traduction}`, 'Les objets et les commandes sont en français, mais les mots du langage restent ceux de Java.', jeton, { debut: jeton.debut, fin: jeton.fin, texte: traduction })
    }
  }

  // ----- Outils -----

  private get jeton(): Jeton {
    return this.jetons[this.index]!
  }

  private aLaFin(): boolean {
    return this.jeton.genre === 'fin'
  }

  /** Le jeton courant, ou le dernier du texte quand on est arrivé à la fin. */
  private jetonVisible(): Jeton {
    return this.jeton.genre === 'fin' ? this.precedent : this.jeton
  }

  private get precedent(): Jeton {
    return this.jetons[Math.max(0, this.index - 1)]!
  }

  private voir(decalage: number): Jeton {
    return this.jetons[Math.min(this.index + decalage, this.jetons.length - 1)]!
  }

  private avancer(): Jeton {
    const jeton = this.jeton
    if (jeton.genre !== 'fin') this.index++
    return jeton
  }

  private est(signe: string): boolean {
    return this.jeton.genre === 'signe' && this.jeton.valeur === signe
  }

  private signeEn(decalage: number, signe: string): boolean {
    const jeton = this.voir(decalage)
    return jeton.genre === 'signe' && jeton.valeur === signe
  }

  private estMot(mot: string): boolean {
    return this.jeton.genre === 'motcle' && this.jeton.valeur === mot
  }

  private attendre(signe: string, titre: string, aide: string): Jeton {
    if (this.est(signe)) return this.avancer()
    const avant = this.precedent
    throw this.erreur(titre, aide, avant, { debut: avant.fin, fin: avant.fin, texte: signe })
  }

  private zone(debut: Zone): Zone {
    return { debut: debut.debut, fin: Math.max(debut.fin, this.precedent.fin) }
  }

  private erreur(titre: string, aide: string, zone: Zone, correctif: Correctif | null = null): ErreurTangara {
    return new ErreurTangara(titre, aide, { debut: zone.debut, fin: zone.fin }, correctif)
  }

  private enProfondeur<T>(lire: () => T): T {
    if (++this.profondeur > PROFONDEUR_MAX) throw this.erreur('ce programme a trop de niveaux imbriqués', 'Découpe-le en plusieurs commandes plus simples.', this.jeton)
    try {
      return lire()
    } finally {
      this.profondeur--
    }
  }
}
