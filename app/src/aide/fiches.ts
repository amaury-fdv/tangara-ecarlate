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
  /** Cet objet connaît aussi toutes les commandes d'un autre. */
  herite?: { de: string }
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
  Cadre: {
    intro: 'La fenêtre d\'un programme exporté montre ce qui est dans le cadre. Ce qui est en dehors ne se verra pas.',
    aSavoir: [
      'Pour exporter un programme en .jar, il faut un cadre. S\'il manque, Tangara propose de l\'ajouter.',
      'S\'il y a plusieurs cadres, c\'est le plus grand qui compte.',
      'Le mode simplifié montre aussi les objets qui sont autour du cadre. Le mode construction permet de le régler à la souris.',
    ],
  },
  Image: {
    aSavoir: [
      'Range tes images dans le même dossier que ton programme, ou dans un dossier Images à côté de lui.',
      'Dans l\'explorateur, clique sur une image pour la voir, puis sur Mettre dans le programme.',
      'Si tu n\'écris pas la fin du nom, Tangara cherche un fichier png, puis bmp, gif, jpg et jpeg.',
    ],
    exemple: demo('chateau = new Image("chateau.png");\nchateau.définirPosition(60, 200);\n\netoile = new Image("etoile.gif");\netoile.définirPosition(420, 40);\ntangara.attendre(800);\netoile.descendre(120);\nchateau.encadrer(true);'),
  },
  Son: {
    aSavoir: [
      'Range tes sons dans le même dossier que ton programme, ou dans un dossier Sons à côté de lui.',
      'Tangara lit les fichiers .wav. Si tu n\'écris pas la fin du nom, il ajoute .wav.',
      'Pour enregistrer ta voix : voix.enregistrer(); puis tangara.attendre(3000); puis voix.arrêter(); et voix.écouter();. Un enregistrement dure deux minutes au maximum.',
    ],
    exemple: demo('miaou = new Son("miaou.wav");\nbouton = new Bouton("Miaou !");\nbouton.définirPosition(60, 60);\nbouton.ajouterCommande("miaou.écouter()");', 'Clique sur le bouton de la démo.'),
  },
  Dessin: {
    exemple: demo('feuille = new Dessin();\nfeuille.définirPosition(60, 50);\nfeuille.définirLargeur(520);\nfeuille.définirHauteur(370);\nfeuille.définirCouleur("bleu");\nfeuille.définirMode("crayon");', 'Dessine sur la feuille avec la souris ou le doigt.'),
  },
  Animation: {
    exemple: demo('mur = new Animation("chateau.png");\nmur.définirPosition(380, 160);\n\netoile = new Animation("etoile.gif");\netoile.ajouterImage("soleil.png", "jour");\netoile.définirPosition(20, 200);\n\netoile.siCollisionAvec(mur, "etoile.arrêter()");\netoile.siCollisionAvec(mur, "etoile.afficherImageSuivante()");\netoile.siClic("etoile.définirPosition(20, 200)");\netoile.siClic("etoile.avancerToujours()");\netoile.avancerToujours();', 'Clique sur l\'étoile : elle repart du début, et se transforme en touchant le château.'),
  },
  AffichageTableau: {
    aSavoir: [
      'Les lignes et les colonnes se comptent à partir de 1.',
      'Le tableau grandit avec ses textes. Si tu choisis une hauteur trop petite, fais défiler les lignes avec la molette de la souris.',
      'Pour remplir une ligne d\'un coup, range ses textes dans une Liste.',
    ],
    exemple: demo('scores = new AffichageTableau(2, 2);\nscores.définirPosition(120, 100);\nscores.définirTailleTexte(26);\nscores.définirTitreColonne(1, "Joueur");\nscores.définirTitreColonne(2, "Points");\nscores.définirTexte(1, 1, "Lia");\nscores.définirTexte(1, 2, 12);\nscores.définirTexte(2, 1, "Milo");\nscores.définirTexte(2, 2, 9);\n\ntextes = new Liste();\ntextes.ajouter("Zoé");\ntextes.ajouter("15");\nscores.ajouterLigne(textes);'),
  },
  Tableau: {
    aSavoir: ['Les cases se comptent à partir de 1.', 'Un seul nombre à virgule suffit pour que tous les nombres du tableau en aient une : 12 devient 12.0.'],
  },
  Promeneur: {
    exemple: demo('sol = new Bloc("sol.png");\nsol.définirPosition(0, 380);\nmarche = new Bloc("marche.png");\nmarche.définirPosition(380, 330);\n\nheros = new Promeneur("etoile.gif");\nheros.définirPosition(60, 20);\nheros.ajouterBloc(sol);\nheros.ajouterBloc(marche);\nheros.peutTomber(true);\n\nclavier = new CommandesClavier();\nclavier.ajouterCommande("gauche", "heros.reculer(25)");\nclavier.ajouterCommande("droite", "heros.avancer(25)");\nclavier.ajouterCommande("espace", "heros.sauter()");', 'Clique dans l\'écran, puis utilise les flèches gauche et droite, et espace pour sauter.'),
  },
  Question: {
    aSavoir: [
      'La question ne s\'affiche pas toute seule : il faut écrire question.poser();',
      'Le programme attend la réponse. Il exécute d\'abord les commandes de cette réponse, puis il continue.',
      'Fermer la question sans choisir, ou appuyer sur Échap, veut dire non.',
    ],
  },
  Information: {
    aSavoir: ['Le message ne s\'affiche pas tout seul : il faut écrire message.montrer();', 'Le programme attend que le message soit fermé, exécute les commandes du message, puis continue.'],
  },
  Variateur: {
    aSavoir: [
      'Il faut une image pour chaque état. Ici, la poignée est plus loin dans chaque image.',
      'Place l\'origine à l\'endroit de la poignée dans la première image. afficherOrigine(true) la montre.',
      'Pour un bouton qui tourne, 0 est à droite, 90 en haut, 180 à gauche et 270 en bas.',
    ],
    exemple: demo('rond = new Cercle(420, 240, 40);\n\nvolume = new Variateur();\nvolume.définirPosition(40, 220);\nvolume.définirOrigine(20, 20);\nvolume.ajouterEtat(0, "curseur-0.png");\nvolume.ajouterEtat(50, "curseur-50.png");\nvolume.ajouterEtat(100, "curseur-100.png");\nvolume.ajouterCommande(0, "rond.définirRayon(40)");\nvolume.ajouterCommande(50, "rond.définirRayon(80)");\nvolume.ajouterCommande(100, "rond.définirRayon(120)");', 'Tire la poignée rouge avec la souris.'),
  },
  AffichageSon: {
    exemple: demo('miaou = new Son("miaou.wav");\nvague = new AffichageSon(miaou);\nvague.définirPosition(40, 100);\nvague.définirLargeur(560);\nfor (i = 0; i < 29; i++) {\n    vague.zoomer();\n}\nmiaou.écouter();'),
    inserer: 'miaou = new Son("miaou.wav");\nvague = new AffichageSon(miaou);',
    creer: [
      { code: 'vague = new AffichageSon();', texte: 'Un affichage encore vide.' },
      { code: 'miaou = new Son("miaou.wav"); vague = new AffichageSon(miaou);', texte: 'Montre tout de suite ce son.' },
    ],
    aSavoir: ['Clique sur le son pour choisir un endroit. miaou.écouterDepuis(vague.récupérerPositionCurseur()); l\'écoute à partir de là.'],
  },
  Suiveur: {
    aSavoir: [
      'Place le suiveur sur le chemin avant de le faire avancer. S\'il est à côté, il rejoint le point le plus proche.',
      'La première commande choisit de quel côté il part. Ensuite, c\'est le chemin qui décide.',
      'Au bout du chemin, il s\'arrête. voiture.demiTour(); le fait repartir.',
      'Il ne connaît pas allerA : il va seulement où passe son chemin.',
    ],
    exemple: demo('route = new Chemin("route.png");\nroute.définirPosition(40, 70);\nroute.couleurTransparente("blanc");\n\nvoiture = new Suiveur("voiture.png");\nvoiture.définirChemin(route);\nvoiture.définirPositionCentre(60, 240);\nvoiture.définirVitesse(20);\nvoiture.avancerToujours();'),
  },
  Chemin: {
    aSavoir: ['Ce qui est blanc ou transparent dans l\'image ne fait pas partie du chemin.', 'Dessine une ligne assez fine : le suiveur reste alors bien au milieu.'],
    exemple: demo('route = new Chemin("route.png");\nroute.définirPosition(40, 70);\nroute.couleurTransparente("blanc");\nsentier = new Chemin("sentier.png");\nsentier.définirPosition(260, 20);\n\nvoiture = new Suiveur("voiture.png");\nvoiture.définirChemin(route);\nvoiture.définirPositionCentre(60, 240);\nvoiture.avancerToujours();'),
  },
  TémoinCroisement: {
    exemple: demo('route = new Chemin("route.png");\nroute.définirPosition(40, 70);\nsentier = new Chemin("sentier.png");\nsentier.définirPosition(260, 20);\n\nvoiture = new Suiveur("voiture.png");\nvoiture.définirChemin(route);\nvoiture.définirPositionCentre(60, 240);\n\ntémoin = new TémoinCroisement();\nvoiture.siCroisement("tangara.écrire(témoin.récupérerNomCheminRencontré())", témoin);\nvoiture.avancerToujours();'),
  },
  AEmporter: {
    exemple: demo('milo = new Personnage("garçon");\nmilo.définirPosition(20, 200);\n\nballe = new AEmporter("balle.png");\nballe.définirPosition(300, 330);\nballe.surveiller(milo, "mainGauche");\nballe.définirMessage("Milo a pris la balle !");\n\nmilo.avancer(300);\ntangara.attendre(2000);\nmilo.leverBrasGauche(90);'),
  },
  Bloc: {
    aSavoir: ['Un bloc arrête seulement les promeneurs qui le connaissent : heros.ajouterBloc(sol);', 'Un bloc caché n\'arrête plus personne.'],
  },
  Liste: {
    exemple: demo('minou = new Personnage("chat");\nminou.définirPosition(20, 60);\nrex = new Personnage("chien");\nrex.définirPosition(20, 270);\n\nchats = new Liste();\nchats.ajouter(minou);\n\nequipe = new Liste();\nequipe.ajouter(minou);\nequipe.ajouter(rex);\n\nequipe.revenirAuDébut();\nwhile (equipe.aEncoreDesObjets()) {\n    ami = equipe.récupérerObjetSuivant();\n    ami.avancer(300);\n    tangara.attendre(800);\n}'),
  },
  Témoin: {
    intro: 'Une Animation, un Promeneur ou un Bloc peut te dire quel objet a réagi, et à quel endroit. Il suffit de lui donner un témoin.',
    exemple: demo('témoin = new Témoin();\netoile = new Animation("etoile.gif");\netoile.définirPosition(260, 180);\netoile.siClic("tangara.écrire("Clic en " + témoin.récupérerCoordonnéeX())", témoin);', 'Clique sur l\'étoile à plusieurs endroits.'),
  },
  TémoinCollision: {
    exemple: demo('témoin = new TémoinCollision();\nmur = new Animation("chateau.png");\nmur.définirPosition(380, 160);\n\netoile = new Animation("etoile.gif");\netoile.définirPosition(20, 200);\netoile.siCollision("etoile.arrêter()");\netoile.siCollision("tangara.écrire("Aïe, " + témoin.récupérerNomObjetRencontré())", témoin);\netoile.avancerToujours();'),
  },
  TémoinChangementDirection: {
    exemple: demo('témoin = new TémoinChangementDirection();\netoile = new Animation("etoile.gif");\netoile.définirPosition(60, 100);\netoile.siChangementDirection("tangara.écrire("Je vais vers : " + témoin.récupérerDirection())", témoin);\n\netoile.avancer(300);\ntangara.attendre(1300);\netoile.descendre(200);'),
  },
  TémoinChangementImage: {
    exemple: demo('témoin = new TémoinChangementImage();\netoile = new Animation("etoile.gif");\netoile.définirPosition(260, 180);\netoile.ajouterImage("soleil.png");\netoile.siChangementImage("tangara.écrire(témoin.récupérerNomImage())", témoin);\netoile.siClic("etoile.afficherImageSuivante()");\n\ntangara.attendre(800);\netoile.afficherImageSuivante();', 'Clique sur l\'image pour en changer.'),
  },
  Photo: {
    aSavoir: [
      'La photo ne se voit pas toute seule : montre-la avec un objet Image ou Animation.',
      'Elle garde ce qui était à l\'écran à ce moment-là. Si un objet bouge ensuite, la photo ne change pas.',
      'Prendre une photo dure un petit instant. Dans une boucle, prends seulement le morceau utile.',
    ],
    creer: [
      { code: 'photo = new Photo();', texte: 'Une photo encore vide. photo.capturer la prendra.' },
      { code: 'photo = new Photo(0, 0, 200, 150);', texte: 'Photographie tout de suite un morceau de l\'écran.' },
    ],
    exemple: demo('rond = new Cercle(140, 200, 70);\nrond.définirCouleur("rouge");\ntoit = new Triangle(60, 130, 140, 40, 220, 130);\ntoit.définirCouleur("bleu");\n\nphoto = new Photo(40, 20, 200, 270);\nrond.définirCouleur("vert");\n\ncopie = new Image(photo.récupérerImage());\ncopie.définirPosition(360, 20);\nif (photo.contientCouleur("rouge")) {\n    tangara.écrire("Il y a du rouge dans la photo !");\n}', 'À droite, la photo : le rond y est encore rouge.'),
  },
  Pixel: {
    aSavoir: [
      'Les coordonnées sont celles de la photo : son coin en haut à gauche est le point 0, 0.',
      'Si aucune couleur de Tangara ne lui ressemble, récupérerCouleur() répond un texte vide.',
      'Changer la couleur d\'un pixel ne change ni la photo, ni l\'écran.',
    ],
    creer: [
      { code: 'point = new Pixel();', texte: 'Un pixel noir, en 0, 0.' },
      { code: 'photo = new Photo(0, 0, 200, 150); point = new Pixel(photo, 50, 60);', texte: 'Lit le point 50, 60 d\'une photo.' },
    ],
    inserer: 'photo = new Photo(0, 0, 200, 150);\npoint = new Pixel(photo, 50, 60);',
    exemple: demo('rond = new Cercle(200, 200, 100);\nrond.définirCouleur("rouge");\n\nphoto = new Photo(0, 0, 400, 400);\nviseur = new Cercle(20, 200, 8);\n\nfor (x = 20; x <= 380; x = x + 40) {\n    viseur.définirPositionCentre(x, 200);\n    point = new Pixel(photo, x, 200);\n    if (point.comparerCouleur("rouge")) {\n        tangara.écrire("Le point " + x + " est rouge");\n    }\n    tangara.attendre(300);\n}', 'Le petit rond montre le point que le programme regarde.'),
  },
  NoeudTexte: {
    aSavoir: [
      'Les fils se comptent à partir de 1.',
      'Un nœud peut avoir autant de fils que tu veux, et chaque fils peut avoir les siens.',
      'enregistrerFichier garde l\'arbre entier dans un fichier .nod, à côté de ton programme. Ton programme peut le relire un autre jour, et donc apprendre de nouvelles réponses.',
    ],
    exemple: demo('animal = new NoeudTexte("Il vole ?");\noui = new NoeudTexte("C\'est un tangara !");\nnon = new NoeudTexte("C\'est un chat !");\nanimal.ajouterFils(oui);\nanimal.ajouterFils(non);\n\nphrase = new Texte(animal.récupérerContenu());\nphrase.définirPosition(60, 80);\nphrase.définirTailleTexte(50);\n\nrepondre(numero) {\n    animal = animal.récupérerFils(numero);\n    phrase.définirTexte(animal.récupérerContenu());\n}\n\nboutonOui = new Bouton("Oui");\nboutonOui.définirPosition(60, 220);\nboutonOui.ajouterCommande("repondre(1)");\nboutonNon = new Bouton("Non");\nboutonNon.définirPosition(200, 220);\nboutonNon.ajouterCommande("repondre(2)");', 'Pense à un animal, puis clique sur Oui ou Non.'),
  },
  NoeudTableau: {
    creer: [
      { code: 'depart = new NoeudTableau();', texte: 'Un nœud encore vide.' },
      { code: 'notes = new Tableau(2); depart = new NoeudTableau(notes);', texte: 'Un nœud avec un Tableau.' },
    ],
    inserer: 'notes = new Tableau(2);\ndepart = new NoeudTableau(notes);',
    aSavoir: ['Les fils se comptent à partir de 1.', 'Tous les nœuds d\'un arbre sont du même genre : un NoeudTableau n\'accepte pas un NoeudTexte comme fils.'],
    exemple: demo('notes = new Tableau(2);\nnotes.définirValeur(1, 15);\n\ndepart = new NoeudTableau(notes);\nsuite = new NoeudTableau();\ndepart.ajouterFils(suite);\ntangara.écrire("Nombre de fils : " + depart.récupérerNombreFils());\n\nchiffres = depart.récupérerContenu();\ntangara.écrire("Première note : " + chiffres.récupérerValeur(1));'),
  },
  Projecteur: {
    aSavoir: [
      'Tangara lit les vidéos .mp4, .mov et .webm. Range la vidéo dans le même dossier que ton programme.',
      'Le projecteur mesure 300 sur 200. La vidéo s\'agrandit ou se réduit pour y tenir en entier : change sa taille avec définirLargeur et définirHauteur.',
      'À l\'envers, la vidéo n\'a pas de son.',
      'Dans un programme exporté, toutes les vidéos ensemble doivent durer moins de 2 minutes, et on n\'entend leur son qu\'à la vitesse 1.',
    ],
    exemple: demo('film = new Projecteur("video.mov");\nfilm.définirPosition(60, 40);\nfilm.définirLargeur(480);\nfilm.définirHauteur(360);\nfilm.démarrer();\n\nlent = new Bouton("Ralenti");\nlent.définirPosition(60, 420);\nlent.ajouterCommande("film.définirVitesse(0.3)");\nenvers = new Bouton("À l\'envers");\nenvers.définirPosition(200, 420);\nenvers.ajouterCommande("film.définirVitesse(-1)");\nenvers.ajouterCommande("film.démarrer()");\nnormal = new Bouton("Normal");\nnormal.définirPosition(360, 420);\nnormal.ajouterCommande("film.définirVitesse(1)");\nnormal.ajouterCommande("film.démarrer()");', 'Essaie les boutons pendant que la vidéo passe.'),
  },
  Fenêtre: {
    intro: 'Une autre fenêtre s\'ouvre par-dessus, avec son propre écran. Tu peux y lancer un programme ou des commandes. Déplace-la par sa barre, et ferme-la avec sa croix.',
    aSavoir: [
      'Range l\'autre programme dans le même dossier que celui-ci.',
      'Ton programme attend que celui de la fenêtre soit fini, puis il continue.',
      'Les deux programmes partagent leurs variables : donne des noms différents à leurs objets.',
      'Un cadre créé dans la fenêtre décide de sa taille.',
      'Si une fenêtre de ce nom existe déjà, elle revient devant et le programme n\'est pas lancé une deuxième fois.',
    ],
    exemple: demo('autre = new Fenêtre();\nautre.exécuterCommande("minou = new Personnage(\\"chat\\")");\nautre.exécuterCommande("minou.définirPosition(60, 200)");\ntangara.attendre(600);\nautre.exécuterCommande("minou.avancer(200)");'),
    inserer: 'autre = new Fenêtre();',
  },
  BoutonFichier: {
    aSavoir: [
      'Dans la commande, le signe % entre guillemets est remplacé par le nom du fichier choisi.',
      'Si tu fermes la fenêtre sans choisir, il ne se passe rien.',
      'Après choix.enregistrer();, la fenêtre choisit seulement l\'endroit : c\'est ta commande qui enregistre, par exemple feuille.enregistrerDessin("%").',
    ],
    exemple: demo('tableau = new Image();\ntableau.définirPosition(40, 120);\n\nchoix = new BoutonFichier("Choisir une image");\nchoix.définirPosition(40, 40);\nchoix.ajouterCommande("tableau.chargerImage("%")");\nchoix.ajouterCommande("tangara.écrire("%")");', 'Clique sur le bouton, puis choisis une image de ton ordinateur.'),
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

/** Des commandes qui ne marcheraient pas telles quelles dans la démo, ou qui parlent d'un objet absent. */
const CODES: Record<string, Partial<Commande>> = {
  // Le son de la démo dure moins d'une seconde.
  'miaou.écouterDepuis(1000);': { code: 'miaou.écouterDepuis(200);', texte: 'Commence un peu après le début. 1000 vaut une seconde.' },
  'miaou.supprimerAvant(500);': { code: 'miaou.supprimerAvant(200);' },
  'miaou.supprimerAprès(3000);': { code: 'miaou.supprimerAprès(500);' },
  'feuille.chargerImage("dessin.png");': { code: 'feuille.chargerImage("foret.jpg");' },
  'etoile.siCollision("etoile.arrêter()");': { texte: 'Quand elle touche une autre animation ou un promeneur.' },
  'etoile.récupérerObjetsChevauchés(liste);': { code: 'liste = new Liste(); etoile.récupérerObjetsChevauchés(liste);' },
  'scores.définirTitresColonnes(titres);': { code: 'titres = new Liste(); titres.ajouter("Nom"); titres.ajouter("Note"); scores.définirTitresColonnes(titres);' },
  'voiture.siCroisement("voiture.arrêter()", témoin);': { code: 'témoin = new TémoinCroisement(); voiture.siCroisement("voiture.arrêter()", témoin);' },
  'volume.ajouterEtat(50, "curseur.png");': { code: 'volume.ajouterEtat(150, "curseur-150.png");' },
  'volume.définirOrientation(90);': { texte: 'Choisit la direction du curseur, en degrés. 0 va vers la droite, 90 vers le haut.' },
  'heros.ajouterImage(photo.récupérerImage(), "photo");': { code: 'copie.chargerImage(photo.récupérerImage());', texte: 'Montre la photo dans une Image. Une Animation l\'accepte aussi, avec ajouterImage.' },
  'choix.ajouterCommande("tableau.chargerImage(\\"%\\")");': { code: 'choix.ajouterCommande("tableau.chargerImage("%")");' },
  'animal.chargerFichier("animal.nod");': { code: 'animal.enregistrerFichier("animal.nod"); animal.chargerFichier("animal.nod");', texte: 'Enregistre le nœud, puis reprend celui du fichier.' },
  'depart.chargerFichier("arbre.nod");': { code: 'depart.enregistrerFichier("arbre.nod"); depart.chargerFichier("arbre.nod");', texte: 'Enregistre le nœud, puis reprend celui du fichier.' },
  'equipe.contientUnObjetParmi(autres)': { code: 'equipe.contientUnObjetParmi(chats)' },
}

function demo(code: string, aide?: string) {
  return { code, objets: [], aide }
}

/** Le nom d'une fiche est exact : « Écran » n'est pas « écran ». */
const classe = (nom: string) => classeParNom(nom) ?? classeFournie(nom)

/** Deux réglages de départ ne sont pas ceux de l'ancien Tangara : la taille des lettres, et les commandes répétées, qui ne s'écrivent pas. */
function adapter(c: Commande): Commande {
  const autre = CODES[c.code]
  if (autre) c = { ...c, ...autre }
  if (c.code.includes('afficherCommandes(')) return { ...c, code: c.code.replace('false', 'true'), texte: 'Écrit ses commandes sous le programme, à chaque fois.' }
  return { ...c, texte: c.texte.replace(' Au départ, elle est de 11.', '') }
}

function preparer(brute: PageAide): PageAide | null {
  const fiche = { ...brute, ...CHANGEMENTS[brute.nom] }
  const objet = classe(brute.nom)
  if (brute.sorte !== 'guide' && !objet) return null
  // Une commande que l'objet n'a pas encore n'est pas montrée.
  const connue = ({ code }: Commande) => !objet || !!CODES[code] || objet.commandes.some((c) => c.nom === /\.([^.(]+)\(/.exec(code)?.[1])
  const sections = [...(fiche.sections ?? []), ...(AJOUTS[brute.nom] ? [AJOUTS[brute.nom]!] : [])]
    .map((s) => ({ ...s, commandes: s.commandes.filter(connue).map(adapter) }))
    .filter((s) => s.commandes.length > 0)
    .sort((a, b) => Number(!!a.repliee) - Number(!!b.repliee))
  return { ...fiche, sections, herite: fiche.herite && classe(fiche.herite.de) ? fiche.herite : undefined }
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
