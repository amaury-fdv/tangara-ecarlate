# Tangara 2

Logiciel pour apprendre à programmer en français. L'élève écrit du pseudo-Java (mots de Java, objets et commandes en français) et voit le résultat à l'écran.

Une seule base de code en TypeScript, avec Electron et Monaco (l'éditeur de VS Code), pour Windows, macOS et Linux.

## Commandes

Il faut Node (développé et testé avec la version 26), puis `npm install`.

| Commande | Effet |
| --- | --- |
| `npm run demarrer` | Construit et lance Tangara |
| `npm run verifier` | Types, tests rapides, puis tests de l'application entière. **À lancer avant chaque livraison.** |
| `npm test` | Tests rapides seulement (moins d'une seconde) |
| `npm run installateur` | Fabrique l'installateur du système utilisé, dans `installateurs/` |

## Où se trouve quoi

```
src/langage/     Lit et exécute le pseudo-Java. Ne connaît rien du reste.
src/objets/      Personnage, Texte, Bouton, tangara, écran, outils.
src/moteur/      Fait vivre le programme : tranches de temps, attentes, clics, animations.
src/aide/        Suggestions et explications pendant l'écriture.
src/interface/   La fenêtre (React). Toute la logique est dans application.ts.
src/principal/   Fichiers, fenêtre du système, reprise après une panne (Electron).
tests/unites/        Tests rapides, sans fenêtre.
tests/application/   Tests de la vraie application, au clavier et à la souris.
```

## Comment un programme s'exécute

1. L'interface envoie le texte au moteur, qui tourne dans un **fil séparé** (`travailleur.ts`).
2. L'analyseur lit tout le programme. S'il y a une faute d'écriture, rien ne s'exécute.
3. L'interprète avance par tranches de 8 ms (ce sont des générateurs JavaScript). Entre deux tranches, le moteur reçoit les clics, la pause et l'arrêt.
4. Le moteur envoie une image de l'écran à la fois et attend qu'elle soit affichée. Un programme trop bavard ne peut donc pas noyer l'interface.
5. **Arrêter** interrompt le programme. S'il ne répond pas en une demi-seconde, `lecteur.ts` supprime son fil et en crée un autre.

## Règles à respecter

- **Un programme d'élève ne doit jamais bloquer ni faire planter Tangara.** Toute boucle ou réserve de mémoire possible a une limite.
- **Une erreur s'explique.** Utiliser `ErreurTangara(titre, aide, zone, correctif)`, avec des mots simples. Le correctif devient un bouton sous le code.
- **Ne jamais perdre de travail.** Les fichiers sont écrits à côté puis remplacés d'un coup (`ecrireSurement`). Un texte qui n'a pas pu être écrit reste dans la session.
- **Les noms se comparent sans accents** (`ecrire` = `écrire`), mais s'affichent comme l'élève les a écrits.
- **L'écran mesure toujours 640 × 480**, puis il est agrandi. Un programme donne le même résultat partout.
- **L'explorateur ne crée rien en dehors du dossier ouvert**, et les noms doivent convenir à Windows, macOS et Linux à la fois. Un très grand dossier n'est lu que là où l'élève le déplie.
- Les anciens fichiers `.tgr` doivent toujours s'ouvrir, quel que soit leur encodage.

## Ajouter un objet

1. Écrire `src/objets/monobjet.ts` sur le modèle de `texte.ts` : une classe qui sait se dessiner, et sa description (`Classe`) avec, pour chaque commande, un nom, une explication et un exemple.
2. L'ajouter à la liste `OBJETS` dans `src/objets/index.ts`.
3. Si son dessin est d'un genre nouveau : l'ajouter à `Dessin` dans `src/moteur/protocole.ts`, et à `ObjetDessine` dans `src/interface/composants/Ecran.tsx`.

L'aide, les suggestions, la recherche et le panneau Objets le trouvent tout seuls. Le test « chaque exemple de l'aide fonctionne vraiment » essaie chacune de ses commandes.

## Pas encore repris de l'ancien Tangara

Animation, Promeneur, Bloc, Dessin, Image, Son, Minuteur, Question, CommandesClavier, Hasard, Espace3D, Cube3D, Internet et les autres objets ; les commandes `définirTitre`, `quitter` et `chargerProgramme` ; les langues autres que le français.

## Distribuer

Les installateurs ne sont pas signés. Sans certificat Apple ni certificat Windows, les deux systèmes affichent un avertissement à l'ouverture.

## Licences

Tangara est sous licence GPL 3 ou ultérieure, et reprend les personnages de l'ancien Tangara (Colombbus). Monaco, React et Electron sont sous licence MIT, la police Atkinson Hyperlegible sous licence OFL.
