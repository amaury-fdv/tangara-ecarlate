/**
 * Les fiches de documentation. Un test exécute chaque démo et chaque commande citée :
 * une fiche ne peut pas montrer quelque chose que Tangara ne sait pas faire.
 */
export interface PageAide {
  nom: string
  genre: 'guide' | 'objet'
  /** Tracé de l'icône, dans un carré de 24 sur 24. */
  dessin: string
  resume: string
  intro: string
  /** La démo, que l'élève peut modifier et lancer. */
  code: string
  /** Quoi faire quand la démo est lancée. */
  consigne?: string
  /** Montre les coordonnées des coins et du centre dans l'écran de la démo. */
  reperes?: boolean
  commandes: [commande: string, explication: string][]
  savoir: string[]
  voir: string[]
}

export const FICHES: PageAide[] = [
  {
    nom: 'Premières commandes', genre: 'guide', dessin: 'M6 4l13 8-13 8z',
    resume: 'Crée un personnage et fais-le bouger, en trois commandes',
    intro: 'Une commande est un ordre donné à un objet. On écrit le nom de l\'objet, un point, puis ce qu\'il doit faire. Chaque commande se termine par un point-virgule.',
    code: 'felix = new Personnage("chat");\nfelix.définirPosition(200, 270);\nfelix.avancer(80);',
    commandes: [['felix.avancer(80);', 'Avance de 80 vers la droite.'], ['felix.monter(50);', 'Monte de 50.'], ['felix.descendre(50);', 'Redescend de 50.']],
    savoir: ['Tu choisis le nom de l\'objet : felix, minou, robot… Un nom s\'écrit sans espace.', 'Les textes, comme "chat", s\'écrivent entre guillemets. Les nombres, non.'],
    voir: ['Se placer sur l\'écran', 'Personnage', 'Répéter avec for'],
  },
  {
    nom: 'Se placer sur l\'écran', genre: 'guide', dessin: 'M4 3v17h17M9 15l6-6M10 9h5v5', reperes: true,
    resume: 'Lire et choisir des coordonnées',
    intro: 'L\'écran mesure 640 de large et 480 de haut. Le premier nombre compte vers la droite, le second vers le bas. Le point 0, 0 est en haut à gauche.',
    code: 'minou = new Personnage("chat");\nminou.définirPosition(0, 0);\ntangara.attendre(800);\nminou.définirPosition(320, 0);\ntangara.attendre(800);\nminou.définirPosition(320, 240);\ntangara.attendre(800);\nminou.définirPosition(80, 300);',
    commandes: [['minou.définirPosition(0, 0);', 'En haut à gauche.'], ['minou.définirPosition(550, 0);', 'En haut à droite.'], ['minou.définirPosition(0, 360);', 'En bas à gauche.']],
    savoir: ['La position est celle du coin en haut à gauche de l\'objet.', 'Pour trouver une position sans calculer, ouvre le mode construction dans le menu Affichage : tu déplaces l\'objet à la souris et tu lis ses coordonnées.'],
    voir: ['Personnage', 'Cadre'],
  },
  {
    nom: 'Répéter avec for', genre: 'guide', dessin: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
    resume: 'Exécuter plusieurs fois les mêmes commandes',
    intro: 'Une boucle for répète les commandes écrites entre ses accolades. Ici, i compte 0, 1, 2, 3 : ces commandes sont donc exécutées quatre fois.',
    code: 'minou = new Personnage("chat");\nminou.définirPosition(20, 340);\n\nfor (i = 0; i < 4; i++) {\n    minou.avancer(110);\n    tangara.attendre(500);\n    minou.monter(70);\n    tangara.attendre(500);\n}',
    commandes: [],
    savoir: ['tangara.attendre(500); laisse au personnage le temps d\'arriver avant la commande suivante. Sans attente, il part en diagonale.', 'Change le 4 dans la démo, puis relance : l\'escalier a plus ou moins de marches.', 'Tu peux utiliser i dans une commande, par exemple minou.avancer(i * 20); pour avancer de plus en plus loin.'],
    voir: ['Premières commandes', 'Personnage'],
  },
  {
    nom: 'Personnage', genre: 'objet', dessin: 'M12 3a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7zM5 21c0-4.5 3-8 7-8s7 3.5 7 8',
    resume: 'Un personnage animé qui peut bouger et lever les bras',
    intro: 'Quatre personnages sont prêts à l\'emploi : "chat", "chien", "garçon" et "fille". Ils se déplacent et lèvent les bras.',
    code: 'minou = new Personnage("chat");\nminou.définirPosition(60, 300);\n\nminou.avancer(200);\ntangara.attendre(1000);\nminou.leverBrasDroit(60);\nminou.monter(80);\ntangara.attendre(1000);\nminou.descendre(80);',
    commandes: [
      ['minou.avancer(60);', 'Va vers la droite.'], ['minou.reculer(60);', 'Va vers la gauche.'], ['minou.monter(50);', 'Va vers le haut.'], ['minou.descendre(50);', 'Va vers le bas.'],
      ['minou.définirPosition(60, 300);', 'Se place à 60 vers la droite et 300 vers le bas.'],
      ['minou.leverBrasDroit(45);', 'Lève le bras droit de 45 degrés.'], ['minou.leverBrasGauche(45);', 'Lève le bras gauche de 45 degrés.'],
      ['minou.baisserBrasDroit(45);', 'Baisse le bras droit de 45 degrés.'], ['minou.baisserBrasGauche(45);', 'Baisse le bras gauche de 45 degrés.'],
      ['minou.changer("chien");', 'Prend l\'apparence d\'un autre personnage.'],
    ],
    savoir: ['Sans rien entre les parenthèses, new Personnage() crée un garçon.', 'Les angles se comptent en degrés : 90 fait un quart de tour.'],
    voir: ['Se placer sur l\'écran', 'Bouton', 'Texte'],
  },
  {
    nom: 'Texte', genre: 'objet', dessin: 'M5 7V4h14v3M12 4v16M9 20h6',
    resume: 'Affiche du texte',
    intro: 'Un texte peut être un titre, un score ou la bulle d\'un personnage. Il se déplace comme les autres objets.',
    code: 'titre = new Texte("Bonjour !");\ntitre.définirPosition(60, 180);\ntitre.définirTailleTexte(80);\ntangara.attendre(800);\n\ntitre.définirCouleur("rouge");\ntitre.définirTexte("Bravo !");',
    commandes: [['titre.définirTexte("Gagné !");', 'Change ce qui est écrit.'], ['titre.définirTailleTexte(50);', 'Change la taille des lettres.'], ['titre.définirCouleur("bleu");', 'Change la couleur.'], ['titre.descendre(40);', 'Se déplace vers le bas.'], ['titre.définirCurseur("main");', 'Montre une main au-dessus du texte, comme pour un bouton.']],
    savoir: ['Tu peux aussi afficher un nombre : titre.définirTexte(12);'],
    voir: ['Personnage', 'Bouton'],
  },
  {
    nom: 'Bouton', genre: 'objet', dessin: 'M4 5h16v7H4zM12 9.5v11l3-3h4z',
    resume: 'Un bouton sur lequel on clique pour exécuter des commandes',
    intro: 'Quand on clique sur le bouton, il exécute les commandes que tu lui as données.',
    code: 'minou = new Personnage("chat");\nminou.définirPosition(60, 300);\n\nbouton = new Bouton("Avancer");\nbouton.définirPosition(60, 60);\nbouton.ajouterCommande("minou.avancer(40)");',
    consigne: 'Clique sur « Avancer » dans l\'écran de la démo.',
    commandes: [
      ['bouton.ajouterCommande("minou.monter(20)");', 'Ajoute une commande à exécuter au clic.'], ['bouton.définirTexte("En avant !");', 'Change le texte du bouton.'],
      ['bouton.définirTailleTexte(30);', 'Change la taille des lettres.'], ['bouton.colorier("rouge");', 'Change la couleur du bouton.'],
      ['bouton.cacher();', 'Cache le bouton.'], ['bouton.montrer();', 'Le montre à nouveau.'],
    ],
    savoir: ['Un bouton peut exécuter plusieurs commandes, dans l\'ordre où tu les ajoutes.', 'La commande s\'écrit entre guillemets.'],
    voir: ['Personnage', 'Texte'],
  },
  {
    nom: 'Cadre', genre: 'objet', dessin: 'M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4',
    resume: 'Choisit la partie de l\'écran montrée par le programme exporté',
    intro: 'Le cadre choisit la partie de l\'écran que montrera ton programme une fois exporté. Ce qui est en dehors ne se verra pas.',
    code: 'cadre = new Cadre();\ncadre.définirPosition(80, 60);\ncadre.définirLargeur(480);\ncadre.définirHauteur(360);\n\nminou = new Personnage("chat");\nminou.définirPosition(120, 290);',
    commandes: [['cadre.définirPosition(40, 40);', 'Déplace le cadre.'], ['cadre.définirLargeur(300);', 'Change sa largeur.'], ['cadre.définirHauteur(200);', 'Change sa hauteur.'], ['cadre.définirCouleur("blanc");', 'Colorie l\'intérieur.']],
    savoir: ['En plein écran, le mode construction permet de régler le cadre à la souris.', 'S\'il y a plusieurs cadres, c\'est le plus grand qui compte.'],
    voir: ['Se placer sur l\'écran'],
  },
]

export const ficheParNom = (nom: string | null) => FICHES.find((f) => f.nom === nom)
