import { Attente, ErreurTangara, Reel, versNombre, type Classe, type Commande, type Objet, type Valeur } from '../langage'
import type { ReponseArbre } from '../moteur/protocole'
import { demanderRemplacement, nommerFichier, type Sorte } from './fichiers'
import { situer } from './noms'
import type { Monde } from './monde'
import { SerieNombres } from './tableaux'

const NOEUDS_MAX = 10_000

const ARBRES: Sorte = {
  fins: ['nod'],
  absent: (nom) => `il n'y a pas d'arbre "${nom}" dans ton dossier`,
  ranger: 'enregistrerFichier crée ce fichier. Range-le dans le même dossier que ton programme.',
  trouves: 'Arbres trouvés',
  abime: (nom) => [`l'arbre "${nom}" est abîmé`, 'Le fichier est bien là, mais Tangara n\'arrive pas à le lire.'],
  inconnu: (nom) => [`"${nom}" n'est pas un arbre`, 'Choisis un fichier dont le nom finit par .nod.'],
  finsEcrites: ['nod'],
  nomInterdit: (nom) => [`"${nom}" ne peut pas être un nom de fichier`, 'Écris un nom simple, par exemple "animal.nod".'],
  finInterdite: (fin) => [`Tangara ne sait pas enregistrer un arbre en .${fin}`, 'Choisis un nom qui finit par .nod.'],
  remplacer: (nom) => `L'arbre ${nom} existe déjà. Le remplacer ?`,
  garder: 'Garder l\'ancien',
}

/** Un arbre dans un fichier. Les nœuds ont un numéro : un même nœud peut avoir plusieurs parents. */
interface ArbreEcrit<E> {
  tangara: 'arbre'
  sorte: string
  noeuds: { contenu: E | null; fils: number[] }[]
}

/** Un contenu et des nœuds fils, comptés à partir de 1. */
abstract class Noeud<C extends Valeur, E> implements Objet {
  abstract readonly classe: Classe
  contenu: C | null
  fils: this[] = []
  protected readonly monde: Monde

  constructor(monde: Monde, contenu: C | null) {
    this.monde = monde
    this.contenu = contenu
  }

  protected abstract ecrire(contenu: C): E
  /** Undefined si ce n'est pas un contenu possible. */
  protected abstract lire(ecrit: unknown): C | undefined
  protected abstract creer(): this

  objetsRanges(): readonly Valeur[] {
    return this.contenu === null ? this.fils : [this.contenu, ...this.fils]
  }

  definir(contenu: C) {
    this.contenu = contenu
  }

  ajouterFils(fils: Valeur) {
    if ((fils as Objet | null)?.classe !== this.classe) throw new ErreurTangara(`le fils doit être un ${this.classe.nom}`, `Crée-le avant : fils = new ${this.classe.nom}();`)
    if (this.fils.length >= NOEUDS_MAX) throw trop()
    this.fils.push(fils as this)
  }

  recupererFils(numero: number): this {
    const { length } = this.fils
    if (numero < 1 || numero > length) throw new ErreurTangara(`il n'y a pas de fils ${numero}`, length === 0 ? 'Ce nœud n\'a pas encore de fils. ajouterFils en ajoute un.' : `Les fils vont de 1 à ${length}.`)
    return this.fils[numero - 1]!
  }

  private enTexte(): string {
    const numeros = new Map<this, number>([[this, 0]])
    // La carte grandit pendant qu'on la lit : tous les nœuds y passent une seule fois, même si l'arbre tourne en rond.
    for (const noeud of numeros.keys()) {
      for (const fils of noeud.fils) if (!numeros.has(fils)) numeros.set(fils, numeros.size)
      if (numeros.size > NOEUDS_MAX) throw trop()
    }
    const noeuds = [...numeros.keys()].map((n) => ({ contenu: n.contenu === null ? null : this.ecrire(n.contenu), fils: n.fils.map((f) => numeros.get(f)!) }))
    return JSON.stringify({ tangara: 'arbre', sorte: this.classe.nom, noeuds } satisfies ArbreEcrit<E>)
  }

  /** Remplace ce nœud et ses fils par ceux du fichier. Faux si ce texte n'est pas un arbre. */
  private reprendre(texte: string, nom: string) {
    let arbre: Partial<ArbreEcrit<unknown>> | null = null
    try {
      arbre = JSON.parse(texte)
    } catch {
      // Expliqué juste après.
    }
    const ecrits = arbre?.noeuds
    if (arbre?.tangara !== 'arbre' || !Array.isArray(ecrits) || ecrits.length === 0 || ecrits.length > NOEUDS_MAX) throw new ErreurTangara(...ARBRES.abime(nom))
    if (arbre.sorte !== this.classe.nom) throw new ErreurTangara(`l'arbre "${nom}" a été enregistré par un ${String(arbre.sorte).slice(0, 40)}`, `Un ${this.classe.nom} ne peut pas le lire.`)
    const lus = ecrits.map((e) => {
      const contenu = e?.contenu === null ? null : this.lire(e?.contenu)
      if (contenu === undefined || !Array.isArray(e.fils) || e.fils.length > NOEUDS_MAX || !e.fils.every((f) => Number.isInteger(f) && f >= 0 && f < ecrits.length)) throw new ErreurTangara(...ARBRES.abime(nom))
      return contenu
    })
    // Rien n'a changé avant ici : un fichier abîmé laisse l'arbre comme il était.
    const noeuds = lus.map((contenu, n) => {
      const noeud = n === 0 ? this : this.creer()
      noeud.contenu = contenu
      return noeud
    })
    noeuds.forEach((noeud, n) => (noeud.fils = ecrits[n]!.fils.map((f) => noeuds[f]!)))
  }

  enregistrer(demande: string): Attente {
    const { nom, dejaDemande, existants } = nommerFichier(this.monde, demande, ARBRES)
    const contenu = this.enTexte()
    // Un programme qui apprend enregistre souvent : il peut remplacer sans question un arbre qu'il a lui-même lu ou écrit.
    const { arbres, gardes } = this.monde
    const cle = nom.toLowerCase()
    const sien = arbres.has(cle) && !gardes.has(cle)
    let fini = false
    const garder = () => {
      gardes.add(cle)
      fini = true
    }
    const ecrire = (remplacer: boolean) => this.monde.fichierArbre({ nom, ecrire: { contenu, remplacer } }, ({ existe, probleme }) => {
      if (existe) return demanderRemplacement(this.monde, nom, ARBRES, () => ecrire(true), garder)
      if (!probleme) arbres.add(cle)
      fini = true
    })
    ecrire(sien || (dejaDemande && existants.length === 0))
    return new Attente(0, () => fini)
  }

  charger(demande: string): Attente {
    const fin = /[^/\\]\.([^./\\]*)$/.exec(demande.trim())?.[1]
    if (fin !== undefined && fin.toLowerCase() !== 'nod') throw new ErreurTangara(...ARBRES.inconnu(demande))
    const nom = fin === undefined ? `${demande.trim()}.nod` : demande.trim()
    let reponse: ReponseArbre | null = null
    this.monde.fichierArbre({ nom: situer(this.monde.lieu, nom), ecrire: null }, (r) => (reponse = r))
    return new Attente(0, () => reponse !== null, () => {
      const { contenu, noms, ancien } = reponse!
      if (ancien) throw new ErreurTangara(`l'arbre "${nom}" vient de l'ancien Tangara`, 'Cette version ne sait pas le lire. Crée l\'arbre avec ton programme, puis enregistre-le de nouveau.')
      if (contenu === null) throw new ErreurTangara(ARBRES.absent(nom), noms.length === 0 ? ARBRES.ranger : `${ARBRES.trouves} : ${noms.slice(0, 5).join(', ')}${noms.length > 5 ? '…' : '.'}`)
      this.reprendre(contenu, nom)
      this.monde.arbres.add(situer(this.monde.lieu, nom).toLowerCase())
    })
  }
}

const trop = () => new ErreurTangara('cet arbre est trop grand', `Tangara accepte ${NOEUDS_MAX} nœuds. Vérifie que ta boucle s'arrête bien.`)

export class NoeudTexte extends Noeud<string, string> {
  readonly classe: Classe = CLASSE_NOEUD_TEXTE
  protected ecrire = (texte: string) => texte
  protected lire = (ecrit: unknown) => (typeof ecrit === 'string' ? ecrit : undefined)
  protected creer = () => new NoeudTexte(this.monde, null) as this
}

interface NombresEcrits {
  /** Vrai si tous les nombres ont une virgule : 3 s'écrit alors 3.0. Voir SerieNombres. */
  virgule: boolean
  /** JSON ne connaît pas les nombres infinis : ils sont écrits en lettres. */
  nombres: (number | string)[]
}
const SANS_FIN = ['NaN', 'Infinity', '-Infinity']

export class NoeudTableau extends Noeud<SerieNombres, NombresEcrits> {
  readonly classe: Classe = CLASSE_NOEUD_TABLEAU

  constructor(monde: Monde, contenu: Valeur) {
    super(monde, null)
    if (contenu !== null) this.definir(contenu as SerieNombres)
  }

  override definir(contenu: SerieNombres) {
    if (!(contenu instanceof SerieNombres)) throw new ErreurTangara('un NoeudTableau contient un objet Tableau', 'Crée le tableau avant : notes = new Tableau(3);')
    super.definir(contenu)
  }

  protected ecrire = ({ valeurs }: SerieNombres) => ({ virgule: valeurs[0] instanceof Reel, nombres: valeurs.map(versNombre).map((n) => (Number.isFinite(n) ? n : String(n))) })
  protected lire = (ecrit: unknown) => {
    const { nombres, virgule } = (ecrit ?? {}) as Partial<NombresEcrits>
    if (!Array.isArray(nombres) || !nombres.every((n) => typeof n === 'number' || SANS_FIN.includes(n))) return undefined
    const serie = new SerieNombres(nombres.length)
    serie.valeurs = nombres.map(Number).map((n) => (virgule || !Number.isInteger(n) ? new Reel(n) : n))
    return serie
  }

  protected creer = () => new NoeudTableau(this.monde, null) as this
}

const NOM = [{ nom: 'nom', type: 'texte' as const }]
const FILS = [{ nom: 'fils', type: 'tout' as const }]
const NUMERO = [{ nom: 'numéro', type: 'entier' as const }]

const commandes = (contenu: { nom: string; type: 'texte' | 'tout' }, quoi: string, exemple: string, fils: string): Commande<NoeudTexte | NoeudTableau>[] => [
  { nom: 'définirContenu', description: `Change ${quoi} du nœud.`, parametres: [contenu], exemple: `définirContenu(${exemple})`, executer: (n, [valeur]) => n.definir(valeur as never) },
  { nom: 'récupérerContenu', description: `Donne ${quoi} du nœud.`, parametres: [], exemple: 'récupérerContenu()', executer: (n) => n.contenu },
  { nom: 'ajouterFils', description: 'Ajoute un nœud fils.', parametres: FILS, exemple: `ajouterFils(${fils})`, executer: (n, [valeur]) => n.ajouterFils(valeur) },
  { nom: 'récupérerFils', description: 'Donne un nœud fils. Le premier porte le numéro 1.', parametres: NUMERO, exemple: 'récupérerFils(1)', executer: (n, [numero]) => n.recupererFils(numero) },
  { nom: 'récupérerNombreFils', description: 'Donne le nombre de nœuds fils.', parametres: [], exemple: 'récupérerNombreFils()', executer: (n) => n.fils.length },
  { nom: 'enregistrerFichier', description: 'Garde ce nœud et tous ses fils dans un fichier.', parametres: NOM, exemple: 'enregistrerFichier("arbre.nod")', executer: (n, [nom]) => n.enregistrer(nom) },
  { nom: 'chargerFichier', description: 'Reprend un nœud et ses fils enregistrés dans un fichier.', parametres: NOM, exemple: 'chargerFichier("arbre.nod")', executer: (n, [nom]) => n.charger(nom) },
]

export const CLASSE_NOEUD_TEXTE: Classe = {
  nom: 'NoeudTexte',
  description: 'Un texte qui a des nœuds fils, pour fabriquer un arbre.',
  constructeurs: [{ parametres: [{ nom: 'texte', type: 'texte' }], exemple: 'new NoeudTexte("Il vole ?")' }, { parametres: [], exemple: 'new NoeudTexte()' }],
  commandes: commandes({ nom: 'texte', type: 'texte' }, 'le texte', '"Il nage ?"', 'oui'),
}

export const CLASSE_NOEUD_TABLEAU: Classe = {
  nom: 'NoeudTableau',
  description: 'Un Tableau de nombres qui a des nœuds fils, pour fabriquer un arbre.',
  constructeurs: [{ parametres: [{ nom: 'tableau', type: 'tout' }], exemple: 'new NoeudTableau(notes)' }, { parametres: [], exemple: 'new NoeudTableau()' }],
  commandes: commandes({ nom: 'tableau', type: 'tout' }, 'le tableau', 'notes', 'suite'),
}
