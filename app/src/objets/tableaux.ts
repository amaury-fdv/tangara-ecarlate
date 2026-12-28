import { Caractere, enTexte, ErreurTangara, estNombre, Reel, Tableau as TableauJava, versNombre, type Classe, type Commande, type Objet, type Valeur } from '../langage'
import type { Dessin } from '../moteur/protocole'
import { COMMANDES_COMMUNES, COMMANDES_TAILLE, ObjetSimple } from './commun'
import { lireCouleur } from './couleurs'
import { Liste } from './liste'
import type { Monde } from './monde'

const NOMBRES_MAX = 100_000

/** Une série de nombres. Les cases se comptent à partir de 1. À ne pas confondre avec int[], qui fait partie du langage. */
export class SerieNombres implements Objet {
  readonly classe: Classe = CLASSE_TABLEAU
  valeurs: (number | Reel)[] = []

  constructor(taille: number) {
    if (taille < 0) throw new ErreurTangara('un tableau ne peut pas avoir moins de 0 case', 'Donne un nombre positif : new Tableau(5)')
    if (taille > NOMBRES_MAX) throw trop()
    this.valeurs = Array<number>(taille).fill(0)
  }

  objetsRanges(): readonly Valeur[] {
    return this.valeurs
  }

  /** Comme dans l'ancien Tangara, un seul nombre à virgule suffit pour que tous le deviennent. */
  private preparer(valeur: Valeur): number | Reel {
    if (!estNombre(valeur) || valeur instanceof Caractere) throw new ErreurTangara('un Tableau garde seulement des nombres', 'Pour des objets ou des textes, utilise une Liste.')
    const nombre = versNombre(valeur)
    if (this.valeurs[0] instanceof Reel) return new Reel(nombre)
    // 12.0 devient 12, et -0.0 devient 0.
    if (Number.isInteger(nombre) && Math.abs(nombre) <= 2_147_483_647) return nombre + 0
    this.valeurs = this.valeurs.map((v) => (v instanceof Reel ? v : new Reel(v)))
    return new Reel(nombre)
  }

  private verifierCase(numero: number) {
    if (numero >= 1 && numero <= this.valeurs.length) return
    const { length } = this.valeurs
    throw new ErreurTangara(`il n'y a pas de case ${numero}`, length === 0 ? 'Le tableau est vide. ajouterValeur ajoute une case.' : `Les cases vont de 1 à ${length}.`)
  }

  modifier(numero: number, valeur: Valeur) {
    this.verifierCase(numero)
    const nombre = this.preparer(valeur)
    this.valeurs[numero - 1] = nombre
  }

  ajouter(valeur: Valeur) {
    if (this.valeurs.length >= NOMBRES_MAX) throw trop()
    const nombre = this.preparer(valeur)
    this.valeurs.push(nombre)
  }

  recuperer(numero: number): number | Reel {
    this.verifierCase(numero)
    return this.valeurs[numero - 1]!
  }
}

const trop = () => new ErreurTangara('ce tableau est trop grand', `Tangara accepte ${NOMBRES_MAX} nombres. Vérifie que ta boucle s'arrête bien.`)

const CASE = { nom: 'case', type: 'entier' as const }
const NOMBRE = { nom: 'nombre', type: 'tout' as const }

const COMMANDES_NOMBRES: Commande<SerieNombres>[] = [
  { nom: 'définirValeur', description: 'Range un nombre dans une case. La première est la case 1.', parametres: [CASE, NOMBRE], exemple: 'définirValeur(1, 5)', executer: (t, [numero, nombre]) => t.modifier(numero, nombre) },
  { nom: 'récupérerValeur', description: 'Donne le nombre rangé dans une case.', parametres: [CASE], exemple: 'récupérerValeur(1)', executer: (t, [numero]) => t.recuperer(numero) },
  { nom: 'ajouterValeur', description: 'Ajoute une case à la fin, avec ce nombre.', parametres: [NOMBRE], exemple: 'ajouterValeur(12)', executer: (t, [nombre]) => t.ajouter(nombre) },
]

export const CLASSE_TABLEAU: Classe = {
  nom: 'Tableau',
  description: 'Une série de nombres, rangés dans des cases numérotées.',
  constructeurs: [
    { parametres: [{ nom: 'nombre de cases', type: 'entier' }], exemple: 'new Tableau(5)' },
    { parametres: [], exemple: 'new Tableau()' },
  ],
  commandes: COMMANDES_NOMBRES,
}

const COLONNES_MAX = 50
const LIGNES_MAX = 500
/** Toutes les cases voyagent jusqu'à l'écran à chaque image. */
const CASES_MAX = 5000
/** Une case montre une seule ligne : le reste ne se verrait pas. */
const LETTRES_MONTREES = 200
/** Tant que le tableau n'a ni ligne ni colonne, on voit une feuille blanche. */
const COTE_VIDE = 100

/** Des textes en lignes et en colonnes. Les numéros commencent à 1. */
export class AffichageTableau extends ObjetSimple {
  readonly classe: Classe = CLASSE_AFFICHAGE_TABLEAU
  /** Null : la colonne porte sa lettre, A, B, C… */
  private titres: (string | null)[] = []
  private lignes: string[][] = []
  private taille = 18
  private couleur = '#000000'
  private couleurGrille = '#7a8a90'
  private grille = true
  private avecTitres = true
  /** Ce que l'élève a choisi. Sinon, le tableau prend la place qu'il lui faut. */
  private choisie: { largeur: number | null; hauteur: number | null } = { largeur: null, hauteur: null }
  /** La largeur qu'il faut à chaque colonne pour montrer ses textes, et celle qu'elle a. */
  private voulues: number[] = []
  private colonnes: number[] = []

  constructor(monde: Monde, colonnes: number, lignes: number) {
    super(monde, COTE_VIDE, COTE_VIDE)
    this.reglerColonnes(colonnes)
    this.reglerLignes(lignes)
  }

  objetsRanges(): readonly Valeur[] {
    return this.lignes.flat()
  }

  private get hauteurLigne(): number {
    return Math.ceil(this.taille * 1.5)
  }

  private verifier(quoi: 'ligne' | 'colonne', numero: number, nombre = quoi === 'ligne' ? this.lignes.length : this.titres.length) {
    if (numero >= 1 && numero <= nombre) return
    throw new ErreurTangara(`il n'y a pas de ${quoi} ${numero}`, nombre === 0 ? `Le tableau n'a encore aucune ${quoi}.` : `Les ${quoi}s vont de 1 à ${nombre}.`)
  }

  private verifierTaille(colonnes: number, lignes: number) {
    if (colonnes < 0 || lignes < 0) throw new ErreurTangara('un tableau ne peut pas avoir moins de 0 ligne ou colonne', 'Donne un nombre positif.')
    if (colonnes <= COLONNES_MAX && lignes <= LIGNES_MAX && colonnes * lignes <= CASES_MAX) return
    throw new ErreurTangara('ce tableau est trop grand', `Tangara accepte ${COLONNES_MAX} colonnes, ${LIGNES_MAX} lignes et ${CASES_MAX} cases.`)
  }

  private largeurPour(texte: string): number {
    return Math.ceil(Math.max(this.taille * 3, Math.min(400, texte.length * this.taille * 0.6 + 18)))
  }

  private mesurerColonne(n: number): number {
    return this.lignes.reduce((max, l) => Math.max(max, this.largeurPour(l[n]!)), this.avecTitres ? this.largeurPour(this.titre(n)) : 0)
  }

  /** À appeler quand tout le tableau a pu changer. */
  private mesurer() {
    this.voulues = this.titres.map((_, n) => this.mesurerColonne(n))
    this.etaler()
  }

  /** Donne sa place à l'objet, et partage la largeur entre les colonnes. */
  private etaler() {
    const voulue = this.voulues.reduce((somme, l) => somme + l, 0)
    const rangees = this.lignes.length + (this.avecTitres && this.titres.length > 0 ? 1 : 0)
    const vide = this.titres.length === 0
    this.largeur = this.choisie.largeur ?? (vide ? COTE_VIDE : voulue)
    this.hauteur = this.choisie.hauteur ?? (vide ? COTE_VIDE : Math.max(1, rangees) * this.hauteurLigne)
    this.colonnes = this.voulues.map((l) => (l * this.largeur) / voulue)
    this.monde.change = true
  }

  override dimensionner(largeur: number | null, hauteur: number | null) {
    if (largeur !== null) this.choisie.largeur = Math.max(1, largeur)
    if (hauteur !== null) this.choisie.hauteur = Math.max(1, hauteur)
    this.mesurer()
  }

  private titre(n: number): string {
    const texte = this.titres[n]
    return texte ?? (n < 26 ? '' : String.fromCharCode(64 + Math.floor(n / 26))) + String.fromCharCode(65 + (n % 26))
  }

  /** Les textes d'une Liste, d'un Tableau ou d'un tableau du langage comme String[]. */
  private lireTextes(valeur: Valeur): string[] {
    if (valeur instanceof SerieNombres) return valeur.valeurs.map(enTexte)
    if (valeur instanceof TableauJava) return valeur.elements.map(enTexte)
    if (!(valeur instanceof Liste)) throw new ErreurTangara('il faut une Liste de textes', 'Crée-la avant : textes = new Liste(); textes.ajouter("Tom");')
    return valeur.objets.map((texte) => {
      if (typeof texte === 'string') return texte
      throw new ErreurTangara('cette Liste ne doit contenir que des textes', `Elle contient un objet ${texte.classe.nom}.`)
    })
  }

  /** Une ligne a toujours autant de cases que le tableau a de colonnes. */
  private remplir(valeur: Valeur): string[] {
    const textes = this.lireTextes(valeur)
    const { length } = this.titres
    if (textes.length > length) {
      const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
      this.monde.avertir(`Cette ligne a ${pluriel(textes.length, 'texte')}, mais le tableau a ${pluriel(length, 'colonne')}.`, `Les textes en trop ne sont pas affichés. Pour les voir, écris avant définirNombreColonnes(${textes.length}).`)
    }
    return Array.from({ length }, (_, n) => textes[n] ?? '')
  }

  reglerColonnes(nombre: number) {
    this.verifierTaille(nombre, this.lignes.length)
    this.titres = Array.from({ length: nombre }, (_, n) => this.titres[n] ?? null)
    this.lignes = this.lignes.map((l) => this.titres.map((_, n) => l[n] ?? ''))
    this.mesurer()
  }

  reglerLignes(nombre: number) {
    this.verifierTaille(this.titres.length, nombre)
    this.lignes = Array.from({ length: nombre }, (_, n) => this.lignes[n] ?? this.titres.map(() => ''))
    this.mesurer()
  }

  /** Sans numéro, la colonne se met à droite. */
  insererColonne(numero: number | null, titre: string | null) {
    const place = numero ?? this.titres.length + 1
    this.verifier('colonne', place, this.titres.length + 1)
    this.verifierTaille(this.titres.length + 1, this.lignes.length)
    this.titres.splice(place - 1, 0, titre)
    for (const l of this.lignes) l.splice(place - 1, 0, '')
    this.mesurer()
  }

  /** Sans numéro, la ligne se met en bas. */
  insererLigne(numero: number | null, textes: Valeur) {
    const place = numero ?? this.lignes.length + 1
    this.verifier('ligne', place, this.lignes.length + 1)
    this.verifierTaille(this.titres.length, this.lignes.length + 1)
    this.lignes.splice(place - 1, 0, textes === null ? this.titres.map(() => '') : this.remplir(textes))
    this.mesurer()
  }

  retirerColonne(numero: number) {
    this.verifier('colonne', numero)
    this.titres.splice(numero - 1, 1)
    for (const l of this.lignes) l.splice(numero - 1, 1)
    this.mesurer()
  }

  retirerLigne(numero: number) {
    this.verifier('ligne', numero)
    this.lignes.splice(numero - 1, 1)
    this.mesurer()
  }

  nommerColonne(numero: number, titre: string) {
    this.verifier('colonne', numero)
    this.titres[numero - 1] = titre
    this.mesurer()
  }

  /** Comme dans l'ancien Tangara, il y a ensuite autant de colonnes que de titres. */
  nommerColonnes(valeur: Valeur) {
    const titres = this.lireTextes(valeur)
    this.reglerColonnes(titres.length)
    this.titres = titres
    this.mesurer()
  }

  ecrire(ligne: number, colonne: number, texte: string) {
    this.verifier('ligne', ligne)
    this.verifier('colonne', colonne)
    const [cases, n] = [this.lignes[ligne - 1]!, colonne - 1]
    const [avant, apres] = [this.largeurPour(cases[n]!), this.largeurPour(texte)]
    cases[n] = texte
    // Une seule case change : on évite de tout mesurer, car une boucle peut remplir des milliers de cases.
    if (apres >= this.voulues[n]!) this.voulues[n] = apres
    else if (avant === this.voulues[n]) this.voulues[n] = this.mesurerColonne(n)
    this.etaler()
  }

  /** Les cases sans nouveau texte ne changent pas. */
  ecrireLigne(numero: number, valeur: Valeur) {
    this.verifier('ligne', numero)
    const donnes = this.lireTextes(valeur).length
    const avant = this.lignes[numero - 1]!
    this.lignes[numero - 1] = this.remplir(valeur).map((texte, n) => (n < donnes ? texte : avant[n]!))
    this.mesurer()
  }

  lire(ligne: number, colonne: number): string {
    this.verifier('ligne', ligne)
    this.verifier('colonne', colonne)
    return this.lignes[ligne - 1]![colonne - 1]!
  }

  get nombreLignes(): number {
    return this.lignes.length
  }

  get nombreColonnes(): number {
    return this.titres.length
  }

  regler(changement: { taille?: number; couleur?: string; couleurGrille?: string; grille?: boolean; avecTitres?: boolean }) {
    if (changement.taille !== undefined) this.taille = Math.max(6, Math.min(200, changement.taille))
    if (changement.couleur !== undefined) this.couleur = changement.couleur
    if (changement.couleurGrille !== undefined) this.couleurGrille = changement.couleurGrille
    if (changement.grille !== undefined) this.grille = changement.grille
    if (changement.avecTitres !== undefined) this.avecTitres = changement.avecTitres
    this.mesurer()
  }

  dessiner(): Dessin {
    const montrer = (texte: string) => texte.slice(0, LETTRES_MONTREES).replace(/\s+/g, ' ')
    return {
      genre: 'tableau', ...this.place(), titres: this.avecTitres && this.titres.length > 0 ? this.titres.map((_, n) => montrer(this.titre(n))) : null, lignes: this.lignes.map((l) => l.map(montrer)),
      colonnes: this.colonnes, hauteurLigne: this.hauteurLigne, tailleTexte: this.taille, couleur: this.couleur, grille: this.grille ? this.couleurGrille : null, rogne: true,
    }
  }
}

const LIGNE = { nom: 'ligne', type: 'entier' as const }
const COLONNE = { nom: 'colonne', type: 'entier' as const }
const TITRE = { nom: 'titre', type: 'tout' as const }
const TEXTES = { nom: 'textes', type: 'tout' as const }
const NOMBRE_DE = { nom: 'nombre', type: 'entier' as const }
const COULEUR = { nom: 'couleur', type: 'texte' as const }
const OUI_NON = { nom: 'oui ou non', type: 'booleen' as const }

const COMMANDES_AFFICHAGE: Commande<AffichageTableau>[] = [
  { nom: 'définirTexte', description: 'Écrit dans une case : la ligne, la colonne, puis le texte.', parametres: [LIGNE, COLONNE, { nom: 'texte', type: 'tout' }], exemple: 'définirTexte(1, 1, "Tom")', executer: (t, [ligne, colonne, texte]) => t.ecrire(ligne, colonne, enTexte(texte)) },
  { nom: 'récupérerTexte', description: 'Donne le texte d\'une case.', parametres: [LIGNE, COLONNE], exemple: 'récupérerTexte(1, 1)', executer: (t, [ligne, colonne]) => t.lire(ligne, colonne) },
  { nom: 'définirLigne', description: 'Remplit une ligne avec une Liste de textes.', parametres: [LIGNE, TEXTES], exemple: 'définirLigne(1, textes)', executer: (t, [ligne, textes]) => t.ecrireLigne(ligne, textes) },
  { nom: 'ajouterLigne', description: 'Ajoute une ligne vide en bas.', parametres: [], exemple: 'ajouterLigne()', executer: (t) => t.insererLigne(null, null) },
  { nom: 'ajouterLigne', description: 'Ajoute en bas une ligne remplie avec une Liste de textes.', parametres: [TEXTES], exemple: 'ajouterLigne(textes)', executer: (t, [textes]) => t.insererLigne(null, textes) },
  { nom: 'insérerLigne', description: 'Ajoute une ligne vide à cette place.', parametres: [LIGNE], exemple: 'insérerLigne(1)', executer: (t, [ligne]) => t.insererLigne(ligne, null) },
  { nom: 'insérerLigne', description: 'Ajoute à cette place une ligne remplie avec une Liste de textes.', parametres: [LIGNE, TEXTES], exemple: 'insérerLigne(1, textes)', executer: (t, [ligne, textes]) => t.insererLigne(ligne, textes) },
  { nom: 'supprimerLigne', description: 'Retire une ligne.', parametres: [LIGNE], exemple: 'supprimerLigne(1)', executer: (t, [ligne]) => t.retirerLigne(ligne) },
  { nom: 'définirNombreLignes', description: 'Choisit combien il y a de lignes.', parametres: [NOMBRE_DE], exemple: 'définirNombreLignes(4)', executer: (t, [nombre]) => t.reglerLignes(nombre) },
  { nom: 'récupérerNombreLignes', description: 'Donne le nombre de lignes.', parametres: [], exemple: 'récupérerNombreLignes()', executer: (t) => t.nombreLignes },
  { nom: 'ajouterColonne', description: 'Ajoute une colonne à droite.', parametres: [], exemple: 'ajouterColonne()', executer: (t) => t.insererColonne(null, null) },
  { nom: 'ajouterColonne', description: 'Ajoute une colonne à droite, avec son titre.', parametres: [TITRE], exemple: 'ajouterColonne("Points")', executer: (t, [titre]) => t.insererColonne(null, enTexte(titre)) },
  { nom: 'insérerColonne', description: 'Ajoute une colonne à cette place.', parametres: [COLONNE], exemple: 'insérerColonne(1)', executer: (t, [colonne]) => t.insererColonne(colonne, null) },
  { nom: 'insérerColonne', description: 'Ajoute une colonne à cette place, avec son titre.', parametres: [COLONNE, TITRE], exemple: 'insérerColonne(1, "Points")', executer: (t, [colonne, titre]) => t.insererColonne(colonne, enTexte(titre)) },
  { nom: 'supprimerColonne', description: 'Retire une colonne.', parametres: [COLONNE], exemple: 'supprimerColonne(1)', executer: (t, [colonne]) => t.retirerColonne(colonne) },
  { nom: 'définirNombreColonnes', description: 'Choisit combien il y a de colonnes.', parametres: [NOMBRE_DE], exemple: 'définirNombreColonnes(3)', executer: (t, [nombre]) => t.reglerColonnes(nombre) },
  { nom: 'récupérerNombreColonnes', description: 'Donne le nombre de colonnes.', parametres: [], exemple: 'récupérerNombreColonnes()', executer: (t) => t.nombreColonnes },
  { nom: 'définirTitreColonne', description: 'Choisit le titre d\'une colonne.', parametres: [COLONNE, TITRE], exemple: 'définirTitreColonne(1, "Joueur")', executer: (t, [colonne, titre]) => t.nommerColonne(colonne, enTexte(titre)) },
  { nom: 'définirTitresColonnes', description: 'Choisit tous les titres avec une Liste de textes. Il y a ensuite autant de colonnes que de titres.', parametres: [TEXTES], exemple: 'définirTitresColonnes(textes)', executer: (t, [textes]) => t.nommerColonnes(textes) },
  { nom: 'afficherTitres', description: 'Montre ou cache les titres des colonnes.', parametres: [OUI_NON], exemple: 'afficherTitres(false)', executer: (t, [avecTitres]) => t.regler({ avecTitres }) },
  { nom: 'afficherGrille', description: 'Montre ou cache les traits du tableau.', parametres: [OUI_NON], exemple: 'afficherGrille(false)', executer: (t, [grille]) => t.regler({ grille }) },
  { nom: 'définirTailleTexte', description: 'Change la taille des lettres.', parametres: [{ nom: 'taille', type: 'entier' }], exemple: 'définirTailleTexte(26)', executer: (t, [taille]) => t.regler({ taille }) },
  { nom: 'définirCouleur', description: 'Change la couleur du texte.', parametres: [COULEUR], exemple: 'définirCouleur("bleu")', executer: (t, [couleur]) => t.regler({ couleur: lireCouleur(couleur) }) },
  { nom: 'définirCouleurGrille', description: 'Change la couleur des traits.', parametres: [COULEUR], exemple: 'définirCouleurGrille("rouge")', executer: (t, [couleur]) => t.regler({ couleurGrille: lireCouleur(couleur) }) },
  ...COMMANDES_TAILLE,
  ...COMMANDES_COMMUNES,
]

export const CLASSE_AFFICHAGE_TABLEAU: Classe = {
  nom: 'AffichageTableau',
  description: 'Un tableau de textes affiché à l\'écran, avec des lignes et des colonnes.',
  constructeurs: [
    { parametres: [{ nom: 'colonnes', type: 'entier' }, { nom: 'lignes', type: 'entier' }], exemple: 'new AffichageTableau(2, 4)' },
    { parametres: [{ nom: 'colonnes', type: 'entier' }], exemple: 'new AffichageTableau(2)' },
    { parametres: [], exemple: 'new AffichageTableau()' },
  ],
  commandes: COMMANDES_AFFICHAGE,
}
