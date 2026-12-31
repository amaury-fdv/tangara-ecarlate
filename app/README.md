# Tangara Écarlate

Logiciel pour apprendre à programmer en français. L'élève écrit du pseudo-Java (mots de Java, objets et commandes en français) et voit le résultat à l'écran.

Une seule base de code en TypeScript, avec Electron et Monaco (l'éditeur de VS Code), pour Windows, macOS et Linux.

## Commandes

Il faut Node 22.18 ou plus récent (développé et testé avec la version 26), puis `npm ci` (qui, contrairement à `npm install`, ne réécrit pas `package-lock.json`). Pour `npm run verifier` et pour changer l'export, il faut aussi un JDK 11 ou plus récent.

| Commande | Effet |
| --- | --- |
| `npm run demarrer` | Construit et lance Tangara |
| `npm run verifier` | Types, tests rapides, puis tests de l'application entière. **À lancer avant chaque livraison.** |
| `npm test` | Tests rapides seulement (quelques secondes) |
| `npm run test:jar` | Compare Tangara et ses programmes exportés sur des milliers de programmes, puis ouvre leur vraie fenêtre |
| `node compiler-java.mjs` | Refait `src/export/lecteur.jar`. **À lancer après chaque changement dans `src/export/java`.** |
| `npm run installateur:mac`, `installateur:win` ou `installateur:linux` | Fabrique les installateurs de ce système, dans `installateurs/` |

## Où se trouve quoi

```
src/langage/     Lit et exécute le pseudo-Java. Ne connaît rien du reste.
src/objets/      Les objets des élèves : Personnage, Texte, Bouton, Image, Son, Cadre, tangara…
src/moteur/      Fait vivre le programme : tranches de temps, attentes, clics, animations.
src/aide/        Suggestions pendant l'écriture. Les textes des fiches sont dans fiches.json.
src/export/      Le programme exporté en .jar : le même moteur, et une petite fenêtre en Java.
src/interface/   La fenêtre (React). Toute la logique est dans application.ts, et celle de la console dans journal.ts.
                 La place de chaque carte est calculée dans geometrie.ts. Menus, raccourcis et recherche passent par actions.ts.
src/ressources/  Exemples, personnages, icônes, et les images des démos.
src/principal/   Fichiers, fenêtre du système, reprise après une panne (Electron).
tests/unites/        Tests rapides, sans fenêtre.
tests/export/        Tests des programmes exportés (il faut Java).
tests/application/   Tests de la vraie application, au clavier et à la souris.
```

## Comment un programme s'exécute

1. L'interface envoie le texte au moteur, qui tourne dans un **fil séparé** (`travailleur.ts`).
2. L'analyseur lit tout le programme. S'il y a une faute d'écriture, rien ne s'exécute.
3. L'interprète avance par tranches de 8 ms (ce sont des générateurs JavaScript). Entre deux tranches, le moteur reçoit les clics, la pause et l'arrêt.
4. Le moteur envoie une image de l'écran à la fois et attend qu'elle soit affichée. Un programme trop bavard ne peut donc pas noyer l'interface.
5. **Arrêter** interrompt le programme. S'il ne répond pas en une demi-seconde, `lecteur.ts` supprime son fil et en crée un autre.

## Exporter en .jar

Le `.jar` contient le moteur de Tangara, le même code TypeScript, exécuté par Rhino. Java dessine l'écran et transmet les clics, rien de plus : un programme ne peut donc pas se comporter autrement une fois exporté. Il faut Java 11 ou plus récent pour l'ouvrir. Les très longs calculs y sont nettement plus lents. La fenêtre a la taille du plus grand `Cadre` : s'il n'y en a pas, Tangara propose d'en écrire un avant d'exporter. Java ne lit aucune vidéo : à l'export, l'interface en fait une suite de photos et un son (`src/interface/video.ts`), pour deux minutes de vidéo au plus.

La fenêtre du `.jar` montre les messages et les erreurs, mais pas les avertissements : ils aident l'élève pendant qu'il programme, pas la personne qui utilise son `.jar`. C'est voulu (`Moteur.java`).

## Mode construction

Dans le mode simplifié, l'élève déplace les objets pendant que le programme attend (demande `construire` au moteur). `placement.ts` écrit leur place dans son code, en remplaçant les commandes qui existent déjà.

## Les fichiers d'un projet

Le dossier ouvert est le projet (`projetDe` dans `principal.ts`). Un programme voit d'abord les fichiers de son dossier et de ce qu'il contient, puis le reste du projet (`listerFichiers`). `src/objets/noms.ts` retrouve un fichier : le nom exact, puis sans les premiers dossiers, puis le nom seul. `Moteur.java` suit la même règle dans le `.jar`.

`tangara.chargerProgramme` lance l'autre programme à la même place, avec les mêmes variables et les mêmes fonctions, puis le premier continue. Ses fichiers sont cherchés à partir de son dossier à lui (`monde.lieu`). `tangara.initialiser` efface tout de suite les objets et les variables, mais garde les fonctions du programme en cours.

## Règles à respecter

- **Un programme d'élève ne doit jamais bloquer ni faire planter Tangara.** Toute boucle ou réserve de mémoire possible a une limite.
- **Une erreur s'explique.** Utiliser `ErreurTangara(titre, aide, zone, correctif)`, avec des mots simples. Le correctif devient un bouton sous le code.
- **Ne jamais perdre de travail.** Les fichiers sont écrits à côté puis remplacés d'un coup (`ecrireSurement`). Un texte qui n'a pas pu être écrit reste dans la session. Quand le système ne demande pas avant de remplacer un fichier, Tangara le fait (`remplacer.ts`).
- **Les noms se comparent sans accents** (`ecrire` = `écrire`), mais s'affichent comme l'élève les a écrits.
- **Un point de l'écran garde partout les mêmes coordonnées.** Le mode avancé montre 640 × 480, réduits à la place disponible. Le mode simplifié remplit la fenêtre sans rien agrandir : on y voit aussi ce qui dépasse.
- **L'explorateur ne crée rien en dehors du dossier ouvert**, et les noms doivent convenir à Windows, macOS et Linux à la fois. Un très grand dossier n'est lu que là où l'élève le déplie.
- Les anciens fichiers `.tgr` doivent toujours s'ouvrir, quel que soit leur encodage.

## Ajouter un objet

1. Écrire `src/objets/monobjet.ts` sur le modèle de `texte.ts` : une classe qui sait se dessiner, et sa description (`Classe`) avec, pour chaque commande, un nom, une explication et un exemple.
2. L'ajouter à la liste `OBJETS` dans `src/objets/index.ts`.
3. Si son dessin est d'un genre nouveau : l'ajouter à `Dessin` dans `src/moteur/protocole.ts`, et à `ObjetDessine` dans `src/interface/composants/Ecran.tsx`.

4. Sa fiche, déjà écrite dans `src/aide/fiches.json`, apparaît toute seule. Un test exécute sa démo et chacune de ses commandes. Relire `CHANGEMENTS` dans `src/aide/fiches.ts` : certains textes attendent cet objet.

L'aide, les suggestions, la recherche et le panneau Objets le trouvent tout seuls. Le test « chaque exemple de l'aide fonctionne vraiment » essaie chacune de ses commandes.

## Pas encore repris de l'ancien Tangara

`récupérerCoordonnées` d'un personnage ; les objets que `src/aide/fiches.json` décrit et qui ne sont pas dans `OBJETS` (les objets du réseau, volontairement laissés de côté, et les objets 3D) ; les langues autres que le français.

## Distribuer

Electron ne démarre pas sur Mac si ses fichiers portent un accent. Les fichiers et les dossiers s'appellent donc `Tangara-Ecarlate` ou `Tangara Ecarlate`, et « Tangara Écarlate » est le nom affiché. Toujours essayer l'application fabriquée, pas seulement `npm run demarrer` : `TANGARA_LOGICIEL=chemin/du/logiciel npx playwright test`.

Les installateurs ne sont pas signés. Sans certificat Apple ni certificat Windows, les deux systèmes affichent un avertissement à l'ouverture.

## Licences

Tangara Écarlate est sous licence GPL 3 ou ultérieure, et reprend les personnages de l'ancien Tangara (Colombbus). Monaco, React et Electron sont sous licence MIT, la police Atkinson Hyperlegible sous licence OFL. Rhino, dans les `.jar`, est sous licence MPL 2.0. Les textes sont dans `LICENSE` et, une fois Tangara installé, dans son dossier `licences`.
