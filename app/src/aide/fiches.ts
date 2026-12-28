import { classeFournie, classeParNom } from '../objets'
import documentation from './fiches.json'

/**
 * Les fiches de documentation. Les textes sont dans fiches.json, qui décrit tout l'ancien Tangara.
 * Seul ce que Tangara sait déjà faire est montré : un objet ajouté dans src/objets fait apparaître sa fiche.
 * Un test exécute chaque démo et chaque commande montrée.
 */
export interface PageAide {
  nom: string
  /** automatique : existe toujours, comme tangara. */
  sorte: 'guide' | 'objet' | 'automatique'
  categorie: string
  /** Une ligne, pour les listes et la recherche. */
  resume: string
  intro: string
  /** Tracé de l'icône, dans un carré de 24 sur 24. */
  icone: string
  /** Montre les coordonnées des coins et du centre dans l'écran de la démo. */
  reperes?: boolean
  creer?: { code: string; texte: string }[]
  sections?: Section[]
  aSavoir?: string[]
  voirAussi?: string[]
  /** La démo, que l'élève peut modifier et lancer. */
  exemple?: { code: string; objets: string[]; aide?: string }
  /** Ce que « Mettre dans le programme » ajoute. */
  inserer?: string
}

export interface Section {
  titre: string
  /** Fermée au départ. */
  repliee?: boolean
  commandes: Commande[]
}

export interface Commande {
  code: string
  texte: string
  /** Répond une valeur : « Essayer » l'écrit. */
  reponse?: boolean
}

const TEXTES = documentation as unknown as { categories: { nom: string; fiches: string[] }[]; fiches: Record<string, PageAide> }

/**
 * Ce qui change par rapport à fiches.json. Deux raisons :
 * - les mouvements demandés à la suite se font en même temps, la démo attend donc pour qu'on les voie ;
 * - le texte parle d'un objet pas encore repris (Hasard, Cercle, Minuteur…) : à enlever quand il le sera.
 */
const CHANGEMENTS: Record<string, Partial<PageAide>> = {
  'La fenêtre de Tangara': {
    aSavoir: [
      'Exécuter efface l\'écran, puis lance ton programme depuis la première ligne.',
      'Commandes, sous le programme, sert à essayer une commande tout de suite, sans changer ton programme. Si elle te plaît, clique sur Vers le programme pour l\'y ajouter.',
      'Messages affiche ce que ton programme écrit avec tangara.écrire, et les erreurs.',
      'S\'il y a une erreur, le programme s\'arrête à la ligne à corriger. Tangara t\'explique le problème et te propose souvent la correction.',
      'Le plein écran s\'ouvre avec F11. Il donne accès au mode construction, pour placer les objets à la souris.',
    ],
  },
  'Se placer sur l\'écran': {
    exemple: demo('minou = new Personnage("chat");\nminou.définirPosition(0, 0);\ntangara.attendre(800);\nminou.définirPosition(320, 0);\ntangara.attendre(800);\nminou.définirPosition(320, 240);\ntangara.attendre(800);\nminou.définirPosition(80, 300);'),
  },
  'Les variables': {
    exemple: demo('minou = new Personnage("chat");\nminou.définirPosition(20, 300);\n\npas = 40;\nminou.avancer(pas);\ntangara.attendre(800);\npas = pas + 60;\nminou.avancer(pas);\ntangara.écrire("Dernier pas : " + pas);'),
  },
  'Répéter avec for': {
    intro: 'Une boucle for répète les commandes écrites entre ses accolades. Ici, i compte 0, 1, 2, 3 : ces commandes sont donc exécutées quatre fois.',
    aSavoir: [
      'tangara.attendre(500); laisse au personnage le temps d\'arriver avant la commande suivante. Sans attente, il part en diagonale.',
      'Change le 4 dans la démo, puis relance : l\'escalier a plus ou moins de marches.',
      'Tu peux utiliser i dans une commande, par exemple minou.avancer(i * 20); pour avancer de plus en plus loin.',
    ],
    exemple: demo('minou = new Personnage("chat");\nminou.définirPosition(20, 340);\n\nfor (i = 0; i < 4; i++) {\n    minou.avancer(110);\n    tangara.attendre(500);\n    minou.monter(70);\n    tangara.attendre(500);\n}'),
  },
  'Répéter avec while': {
    exemple: demo('rex = new Personnage("chien");\nrex.définirPosition(20, 280);\n\ndistance = 160;\nwhile (distance > 10) {\n    rex.avancer(distance);\n    tangara.attendre(700);\n    distance = distance / 2;\n}\ntangara.écrire("Il reste " + distance);'),
  },
  'Écrire une fonction': {
    exemple: demo('minou = new Personnage("chat");\nminou.définirPosition(20, 300);\n\nsauter(hauteur) {\n    minou.monter(hauteur);\n    tangara.attendre(600);\n    minou.avancer(60);\n    minou.descendre(hauteur);\n    tangara.attendre(600);\n}\n\nsauter(60);\nsauter(120);\nsauter(180);'),
  },
  Personnage: {
    intro: 'Quatre personnages sont prêts à l\'emploi : "chat", "chien", "garçon" et "fille". Ils se déplacent et lèvent les bras.',
    exemple: demo('minou = new Personnage("chat");\nminou.définirPosition(60, 300);\n\nminou.avancer(200);\ntangara.attendre(1000);\nminou.leverBrasDroit(60);\nminou.monter(80);\ntangara.attendre(1000);\nminou.descendre(80);'),
  },
  Texte: {
    exemple: demo('titre = new Texte("Bonjour !");\ntitre.définirPosition(60, 180);\ntitre.définirTailleTexte(80);\ntangara.attendre(800);\n\ntitre.définirCouleur("rouge");\ntitre.définirTexte("Bravo !");'),
  },
  Hasard: {
    exemple: demo('hasard = new Hasard();\nrex = new Personnage("chien");\nrex.définirPosition(10, 280);\n\nfor (tour = 0; tour < 4; tour++) {\n    rex.avancer(hasard.jeterDé(6) * 20);\n    tangara.attendre(700);\n}', 'Lance la démo plusieurs fois : rex ne s\'arrête jamais au même endroit.'),
  },
  Minuteur: {
    exemple: demo('rex = new Personnage("chien");\nrex.définirPosition(240, 180);\n\nminuteur = new Minuteur();\nminuteur.définirDélai(500);\nminuteur.ajouterCommande("rex.leverBrasDroit(30)");\nminuteur.démarrer();'),
  },
  Calculatrice: {
    exemple: demo('calcul = new Calculatrice();\nrond = new Cercle();\nrond.définirRayon(30);\nrond.définirCouleur("rouge");\n\nfor (angle = 0; angle <= 360; angle = angle + 10) {\n    x = 320 + 180 * calcul.cosinus(angle);\n    y = 240 + 180 * calcul.sinus(angle);\n    rond.définirPositionCentre(calcul.arrondir(x), calcul.arrondir(y));\n    tangara.attendre(80);\n}'),
  },
  Position: {
    exemple: demo('depart = new Position(80, 300);\nminou = new Personnage("chat");\nminou.définirPosition(400, 100);\ntangara.attendre(1000);\nminou.définirPosition(depart.récupérerCoordonnéeX(), depart.récupérerCoordonnéeY());'),
  },
  CommandesClavier: {
    aSavoir: ['Les touches s\'appellent "gauche", "droite", "haut", "bas", "espace" et "entrée". Pour une lettre, écris la lettre : "a".', 'Pour jouer, clique d\'abord sur l\'écran.', 'Si tu gardes une touche appuyée, sa commande recommence dix fois par seconde.'],
    exemple: demo(TEXTES.fiches.CommandesClavier!.exemple!.code, 'Clique dans l\'écran de la démo, puis utilise les flèches.'),
  },
  Image: {
    aSavoir: [
      'Range tes images dans le même dossier que ton programme, ou dans un dossier Images à côté de lui.',
      'Dans l\'explorateur, clique sur une image pour la voir, puis sur Mettre dans le programme.',
      'Si tu n\'écris pas la fin du nom, Tangara cherche un fichier png, puis bmp, gif, jpg et jpeg.',
    ],
    exemple: demo('chateau = new Image("chateau.png");\nchateau.définirPosition(60, 200);\n\netoile = new Image("etoile.gif");\netoile.définirPosition(420, 40);\ntangara.attendre(800);\netoile.descendre(120);\nchateau.encadrer(true);'),
  },
  Dessin: {
    exemple: demo('feuille = new Dessin();\nfeuille.définirPosition(60, 50);\nfeuille.définirLargeur(520);\nfeuille.définirHauteur(370);\nfeuille.définirCouleur("bleu");\nfeuille.définirMode("crayon");', 'Dessine sur la feuille avec la souris ou le doigt.'),
  },
  Cercle: {
    exemple: demo('rond = new Cercle(140, 240, 80);\nrond.définirCouleur("rouge");\ntangara.attendre(800);\nrond.avancer(200);\ntangara.attendre(800);\nrond.définirRayon(140);'),
  },
  Rectangle: {
    exemple: demo('boite = new Rectangle(100, 120, 300, 240);\nboite.définirCouleur("orange");\ntangara.attendre(800);\nboite.avancer(150);\ntangara.attendre(800);\nboite.définirHauteur(220);'),
  },
  outils: {
    exemple: demo('minou = new Personnage("chat");\nminou.définirPosition(260, 300);\n\nage = outils.convertirTexteEnNombre("10");\ntangara.écrire("L\'an prochain : " + (age + 1));'),
  },
}

/** Commandes de Tangara absentes de fiches.json. */
const AJOUTS: Record<string, Section> = {
  tangara: {
    titre: 'Le temps',
    commandes: [
      { code: 'tangara.attendre(1000);', texte: 'Attend avant la commande suivante. 1000 vaut une seconde.' },
      { code: 'tangara.maintenant()', texte: 'Répond la date et l\'heure, dans un texte.', reponse: true },
    ],
  },
}

function demo(code: string, aide?: string) {
  return { code, objets: [], aide }
}

/** Le nom d'une fiche est exact : « Écran » n'est pas « écran ». */
const classe = (nom: string) => classeParNom(nom) ?? classeFournie(nom)

/** Deux réglages de départ ne sont pas ceux de l'ancien Tangara : la taille des lettres, et les commandes répétées, qui ne s'écrivent pas. */
function adapter(c: Commande): Commande {
  // Les démos n'ont pas de dessin déjà enregistré.
  if (c.code === 'feuille.chargerImage("dessin.png");') return { ...c, code: 'feuille.chargerImage("foret.jpg");' }
  if (c.code.includes('afficherCommandes(')) return { ...c, code: c.code.replace('false', 'true'), texte: 'Écrit ses commandes sous le programme, à chaque fois.' }
  return { ...c, texte: c.texte.replace(' Au départ, elle est de 11.', '') }
}

function preparer(brute: PageAide): PageAide | null {
  const fiche = { ...brute, ...CHANGEMENTS[brute.nom] }
  const objet = classe(brute.nom)
  if (brute.sorte !== 'guide' && !objet) return null
  // Une commande que l'objet n'a pas encore n'est pas montrée.
  const connue = ({ code }: Commande) => !objet || objet.commandes.some((c) => c.nom === /\.([^.(]+)\(/.exec(code)?.[1])
  const sections = [...(fiche.sections ?? []), ...(AJOUTS[brute.nom] ? [AJOUTS[brute.nom]!] : [])]
    .map((s) => ({ ...s, commandes: s.commandes.filter(connue).map(adapter) }))
    .filter((s) => s.commandes.length > 0)
    .sort((a, b) => Number(!!a.repliee) - Number(!!b.repliee))
  return { ...fiche, sections }
}

/** Le sommaire : seulement les catégories qui ont au moins une fiche. */
export const CATEGORIES = TEXTES.categories
  .map(({ nom, fiches }) => ({ nom, fiches: fiches.flatMap((f) => preparer(TEXTES.fiches[f]!) ?? []) }))
  .filter((c) => c.fiches.length > 0)

export const FICHES: PageAide[] = CATEGORIES.flatMap((c) => c.fiches)
for (const f of FICHES) f.voirAussi = f.voirAussi?.filter((nom) => FICHES.some((autre) => autre.nom === nom))

export const ficheParNom = (nom: string | null) => FICHES.find((f) => f.nom === nom)

/** Ce que fait « Essayer », ou null si la ligne n'est pas une commande entière, comme « a == b ». */
export function essai({ code, reponse }: Commande): string | null {
  if (reponse) return `tangara.écrire(${code});`
  return code.endsWith(';') ? code : null
}
