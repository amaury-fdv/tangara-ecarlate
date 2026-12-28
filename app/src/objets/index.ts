import { sansAccents, type Classe, type Objet } from '../langage'
import { Bouton, CLASSE_BOUTON } from './bouton'
import { BoutonFichier, CLASSE_BOUTON_FICHIER } from './boutonfichier'
import { Cadre, CLASSE_CADRE } from './cadre'
import { CLASSE_CLAVIER, CommandesClavier } from './clavier'
import { CLASSE_INFORMATION, CLASSE_QUESTION, CLASSE_ZONE_SAISIE, Information, Question, ZoneSaisie } from './dialogues'
import { Cercle, CLASSE_CERCLE, CLASSE_RECTANGLE, CLASSE_TRIANGLE, Rectangle, Triangle } from './figures'
import { CLASSE_PROJECTEUR, Projecteur } from './projecteur'
import { CLASSE_FENETRE, Fenetre } from './fenetre'
import { CLASSE_ECRAN, CLASSE_OUTILS, CLASSE_TANGARA } from './fournis'
import { Animation, CLASSE_ANIMATION } from './animation'
import { CLASSES_TEMOINS, Temoin } from './evenements'
import { AEmporter, CLASSE_A_EMPORTER } from './emporter'
import { CLASSE_COURBE, Courbe } from './courbe'
import { CLASSE_LISTE, Liste } from './liste'
import { Bloc, CLASSE_BLOC, CLASSE_PROMENEUR, Promeneur } from './promeneur'
import { CLASSE_DESSIN, CLASSE_IMAGE, Feuille, Image } from './images'
import type { Monde } from './monde'
import { Chronometre, CLASSE_CALCULATRICE, CLASSE_CHRONOMETRE, CLASSE_HASARD, CLASSE_MINUTEUR, CLASSE_POSITION, Hasard, Minuteur, Position } from './temps'
import { CLASSE_NOEUD_TABLEAU, CLASSE_NOEUD_TEXTE, NoeudTableau, NoeudTexte } from './noeuds'
import { CLASSE_PHOTO, CLASSE_PIXEL, Photo, Pixel } from './photo'
import { AffichageSon, CLASSE_AFFICHAGE_SON } from './ondes'
import { BoutonCouleur, CLASSE_BOUTON_COULEUR, CLASSE_VARIATEUR, Variateur } from './reglages'
import { CLASSE_SON, Son } from './sons'
import { Chemin, CLASSE_CHEMIN, CLASSE_SUIVEUR, Suiveur } from './suiveur'
import { AffichageTableau, CLASSE_AFFICHAGE_TABLEAU, CLASSE_TABLEAU, SerieNombres } from './tableaux'
import { CLASSE_TEXTE, Texte } from './texte'
import { CLASSE_PERSONNAGE, Personnage } from './personnage'

/**
 * Pour ajouter un objet à Tangara : écrire son fichier sur le modèle de bouton.ts,
 * puis l'ajouter ici. L'aide, les suggestions et la liste des objets le trouvent toutes seules.
 */
export const OBJETS: { classe: Classe; creer: (monde: Monde, valeurs: any[], ancien?: unknown) => Objet }[] = [
  { classe: CLASSE_PERSONNAGE, creer: (monde, [type = 'garçon']) => new Personnage(monde, type) },
  { classe: CLASSE_TEXTE, creer: (monde, [texte = '']) => new Texte(monde, texte) },
  { classe: CLASSE_BOUTON, creer: (monde, [texte = '']) => new Bouton(monde, texte) },
  { classe: CLASSE_IMAGE, creer: (monde, [nom = null]) => new Image(monde, nom) },
  { classe: CLASSE_ANIMATION, creer: (monde, [nom = null]) => new Animation(monde, nom) },
  { classe: CLASSE_PROMENEUR, creer: (monde, [nom = null]) => new Promeneur(monde, nom) },
  { classe: CLASSE_BLOC, creer: (monde, [nom = null]) => new Bloc(monde, nom) },
  { classe: CLASSE_SUIVEUR, creer: (monde, [nom = null]) => new Suiveur(monde, nom) },
  { classe: CLASSE_CHEMIN, creer: (monde, [nom = null]) => new Chemin(monde, nom) },
  { classe: CLASSE_A_EMPORTER, creer: (monde, [nom = null]) => new AEmporter(monde, nom) },
  { classe: CLASSE_SON, creer: (monde, [nom = null]) => new Son(monde, nom) },
  { classe: CLASSE_AFFICHAGE_SON, creer: (monde, [son = null]) => new AffichageSon(monde, son) },
  { classe: CLASSE_CLAVIER, creer: (monde) => new CommandesClavier(monde) },
  { classe: CLASSE_MINUTEUR, creer: (monde) => new Minuteur(monde) },
  { classe: CLASSE_HASARD, creer: (monde) => new Hasard(monde) },
  { classe: CLASSE_QUESTION, creer: (monde, [texte = '']) => new Question(monde, texte) },
  { classe: CLASSE_INFORMATION, creer: (monde, [texte = '']) => new Information(monde, texte) },
  { classe: CLASSE_ZONE_SAISIE, creer: (monde) => new ZoneSaisie(monde) },
  { classe: CLASSE_BOUTON_COULEUR, creer: (monde, [couleur = null]) => new BoutonCouleur(monde, couleur) },
  { classe: CLASSE_BOUTON_FICHIER, creer: (monde, [texte = '']) => new BoutonFichier(monde, texte) },
  { classe: CLASSE_VARIATEUR, creer: (monde) => new Variateur(monde) },
  { classe: CLASSE_CERCLE, creer: (monde, valeurs) => new Cercle(monde, valeurs) },
  { classe: CLASSE_RECTANGLE, creer: (monde, valeurs) => new Rectangle(monde, valeurs) },
  { classe: CLASSE_TRIANGLE, creer: (monde, valeurs) => new Triangle(monde, valeurs) },
  { classe: CLASSE_DESSIN, creer: (monde) => new Feuille(monde) },
  { classe: CLASSE_PHOTO, creer: (monde, zone) => new Photo(monde, zone) },
  { classe: CLASSE_PIXEL, creer: (_, valeurs) => new Pixel(valeurs) },
  { classe: CLASSE_COURBE, creer: (monde) => new Courbe(monde) },
  { classe: CLASSE_CHRONOMETRE, creer: (monde) => new Chronometre(monde) },
  { classe: CLASSE_CALCULATRICE, creer: () => ({ classe: CLASSE_CALCULATRICE }) },
  { classe: CLASSE_POSITION, creer: (_, [x = 0, y = 0]) => new Position(x, y) },
  { classe: CLASSE_LISTE, creer: (monde) => new Liste(monde) },
  { classe: CLASSE_TABLEAU, creer: (_, [taille = 0]) => new SerieNombres(taille) },
  { classe: CLASSE_NOEUD_TEXTE, creer: (monde, [texte = null]) => new NoeudTexte(monde, texte) },
  { classe: CLASSE_NOEUD_TABLEAU, creer: (monde, [tableau = null]) => new NoeudTableau(monde, tableau) },
  { classe: CLASSE_AFFICHAGE_TABLEAU, creer: (monde, [colonnes = 0, lignes = 0]) => new AffichageTableau(monde, colonnes, lignes) },
  ...CLASSES_TEMOINS.map((classe) => ({ classe, creer: (monde: Monde) => new Temoin(monde, classe) })),
  { classe: CLASSE_CADRE, creer: (monde) => new Cadre(monde) },
  { classe: CLASSE_PROJECTEUR, creer: (monde, [nom = null]) => new Projecteur(monde, nom) },
  { classe: CLASSE_FENETRE, creer: (monde, [nom = null], ancien) => Fenetre.ouvrir(monde, nom, ancien) },
]

export const FOURNIS: { nom: string; classe: Classe }[] = [
  { nom: 'tangara', classe: CLASSE_TANGARA },
  { nom: 'écran', classe: CLASSE_ECRAN },
  { nom: 'outils', classe: CLASSE_OUTILS },
]

export function classeParNom(nom: string): Classe | undefined {
  const cle = sansAccents(nom)
  return OBJETS.find((o) => sansAccents(o.classe.nom) === cle)?.classe
}

export const classeFournie = (nom: string): Classe | undefined => FOURNIS.find((f) => f.nom === nom)?.classe
