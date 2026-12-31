# Tangara Écarlate

**Un logiciel gratuit et libre pour apprendre à programmer, en français.**

L'élève écrit `minou.avancer(100);`, et le chat avance. Les commandes sont en français et la syntaxe est celle de Java : ce qu'on apprend ici sert ensuite pour de vrais langages.

## Télécharger

| Ton ordinateur | Clique pour télécharger |
| --- | --- |
| **Windows** 10 ou 11 | [**Télécharger pour Windows**](https://github.com/amaury-fdv/tangara-ecarlate/releases/download/v2.0.0-beta.4/Tangara-Ecarlate-2.0.0-beta.4-win-x64.exe) |
| **Mac** avec une puce Apple (M1 ou plus récent) | [**Télécharger pour Mac Apple**](https://github.com/amaury-fdv/tangara-ecarlate/releases/download/v2.0.0-beta.4/Tangara-Ecarlate-2.0.0-beta.4-mac-arm64.dmg) |
| **Mac** avec une puce Intel | [**Télécharger pour Mac Intel**](https://github.com/amaury-fdv/tangara-ecarlate/releases/download/v2.0.0-beta.4/Tangara-Ecarlate-2.0.0-beta.4-mac-x64.dmg) |
| **Linux** Debian ou Ubuntu | [**Télécharger le .deb**](https://github.com/amaury-fdv/tangara-ecarlate/releases/download/v2.0.0-beta.4/Tangara-Ecarlate-2.0.0-beta.4-linux-amd64.deb) |
| **Autres Linux**, avec `libfuse2` ([à lire](#installer)) | [**Télécharger l'AppImage**](https://github.com/amaury-fdv/tangara-ecarlate/releases/download/v2.0.0-beta.4/Tangara-Ecarlate-2.0.0-beta.4-linux-x86_64.AppImage) |

**Quel Mac ?** Ouvre le menu Pomme, puis « À propos de ce Mac ». Si tu lis « Puce Apple », prends Mac Apple. Si tu lis « Processeur Intel », prends Mac Intel. Il faut macOS 13 ou plus récent. Sur une puce Apple, ne prends pas la version Intel : elle y est très lente, et macOS prévient que sa version 28 ne l'ouvrira plus.

Un avertissement peut apparaître à la première ouverture : [voici quoi faire](#installer). C'est la version 2.0.0-beta.4, une bêta. [Voir les nouveautés](https://github.com/amaury-fdv/tangara-ecarlate/releases/tag/v2.0.0-beta.4).

![Le mode avancé : à gauche les fichiers, au centre le programme et la console, à droite l'écran où un chat et une fille se promènent](captures/avance.png)

## Pour qui ?

- **Les élèves** qui découvrent la programmation, à l'école, au collège ou à la maison.
- **Les enseignants** : pas de compte à créer, pas besoin d'internet, et le travail s'enregistre tout seul. Une erreur de l'élève est expliquée en français, avec la ligne et souvent une correction. Une boucle sans fin s'arrête d'un clic, sans fermer le logiciel.

## Ce qui change par rapport à l'ancien Tangara

Le premier Tangara, de l'association Colombbus, avait déjà les bonnes idées : des commandes en français, des personnages, une fiche par objet, un mode construction, l'export en `.jar`. Tangara Écarlate les garde, sur des bases d'aujourd'hui.

| | Tangara Écarlate 2.0.0-beta.4 |
| --- | --- |
| **Objets repris** | 44 des 68 objets de l'ancien Tangara, avec les mêmes noms |
| **Anciennes commandes** | Les 116 commandes citées par 10 des anciennes fiches sont réessayées à chaque version |
| **Aide** | 56 fiches, dont 55 avec une démo à lancer et à modifier dans la fiche |
| **Essais automatiques** | 1452 avant chaque version : 1363 sur le code et les `.jar`, 89 dans la vraie fenêtre. Toutes les démos y passent |
| **Systèmes** | Un seul code pour Windows, macOS et Linux, essayé sur les trois ([détails](#limites-connues)) |
| **Java** | Pas besoin de Java pour programmer, seulement pour ouvrir un `.jar` |

Et ce qui ne se compte pas : le programme s'enregistre tout seul, une erreur est expliquée avec sa ligne, une boucle sans fin s'arrête d'un clic, et les anciens fichiers `.tgr` s'ouvrent toujours.

### Mesuré sur le même ordinateur

| | Ancien Tangara 1.6.8, avec Java 8 | Tangara Écarlate 2.0.0-beta.2 |
| --- | --- | --- |
| **Ouverture**, jusqu'à la fenêtre utilisable | 1,23 s | **0,82 s** en simplifié, **0,88 s** en avancé |
| **Mémoire propre au logiciel** | 232 Mo | **134 Mo** en simplifié, **141 Mo** en avancé |
| **Mémoire en comptant les parties partagées** | **282 Mo** | 373 Mo en simplifié, 388 Mo en avancé |
| **Place sur le disque** | **13,7 Mo**, ou 264,9 Mo avec Java, à installer à part | 332,6 Mo, rien d'autre à installer |

Tangara Écarlate s'ouvre donc plus vite, mais il prend plus de place. Chaque nombre est la valeur du milieu de trois mesures, sous Windows 11, sur un ordinateur récent et très rapide. Sur un ordinateur d'école, l'ouverture sera plus longue et l'écart peut être différent.

### Ce que l'ancien Tangara a en plus

Il a 17 objets pour la 3D, 6 pour le réseau, 1 pour les cartes Arduino (`Description`), et des traductions en anglais et en espagnol.

## Un premier programme

```java
minou = new Personnage("chat");
minou.définirPosition(40, 250);

bouton = new Bouton("Avance !");
bouton.définirPosition(260, 420);
bouton.ajouterCommande("minou.avancer(100)");

for (i = 1; i <= 3; i++) {
    minou.avancer(60);
    tangara.écrire("Pas numéro " + i);
}
```

Il y a aussi des images, des sons, des vidéos, des questions, des minuteurs, des tableaux, des courbes, des objets qui se cognent ou qui suivent un chemin. Chaque objet a sa fiche, avec une démo à lancer et à modifier sans quitter le logiciel.

## Un projet en plusieurs fichiers

Un jeu peut avoir un menu, plusieurs niveaux et des dizaines d'images. Un programme peut en lancer un autre, et tout se range dans des dossiers :

```
Mon jeu/
  menu.tgr
  niveaux/   foret.tgr, chateau.tgr
  images/    chat.png, fond.png
  sons/      saut.wav
```

```java
fond = new Image("images/fond.png");
bouton = new Bouton("Jouer");
bouton.ajouterCommande("tangara.chargerProgramme("niveaux/foret.tgr")");
```

- **Tous les dossiers comptent**, pour les images, les sons, les vidéos et les programmes. Si le nom du dossier manque ou n'est pas le bon, Tangara cherche le fichier dans le reste du projet : ranger un ancien projet ne casse pas ses programmes.
- **L'explorateur** crée des dossiers, et on y range un fichier en le tirant avec la souris.
- **Un dessin ou un son peut s'enregistrer dans un dossier**, comme `dessin.enregistrerDessin("images/moi.png")`.
- **Le `.jar`** emporte les autres programmes du projet, avec leurs images et leurs sons.

### Ouvrir un projet de l'ancien Tangara

`tangara.initialiser()`, `tangara.chargerProgramme(…)`, `tangara.quitter()` et `eval(…)` marchent comme avant, ainsi que les guillemets écrits `#"`. S'il manque une image à une animation, Tangara prévient et le programme continue. L'essai a été fait avec un vrai projet de 2024 : un menu et 13 jeux, 17 programmes et plus de 350 images et sons.

## Deux modes

- **Simplifié** : l'écran du programme prend toute la place, avec la console et les commandes en dessous. C'est le mode du premier lancement. Son mode construction permet de placer les objets à la souris, et Tangara écrit leurs coordonnées dans le programme.
- **Avancé** : une interface proche de Visual Studio Code, avec les fichiers, les onglets, la recherche, l'aide et les réglages.

On passe de l'un à l'autre d'un clic, sans rien perdre. Dans les deux, l'interface s'agrandit ou se réduit avec Ctrl + et Ctrl - (⌘ sur Mac), de 70 à 150 %.

### Les raccourcis utiles

| Pour | Windows et Linux | Mac |
| --- | --- | --- |
| Exécuter le programme | Ctrl Entrée | ⌘ Entrée |
| Chercher dans le programme | Ctrl F | ⌘ F |
| Remplacer dans le programme | Ctrl H | ⌘ Alt F |
| Chercher dans tous les programmes du dossier | Ctrl Maj F | ⌘ Maj F |
| Trouver un fichier, un objet, une fiche ou une action | Ctrl P | ⌘ P |
| Nouveau fichier, enregistrer, fermer l'onglet | Ctrl N, Ctrl S, Ctrl W | ⌘ N, ⌘ S, ⌘ W |

![Le mode simplifié : l'écran du programme en grand, la console en dessous](captures/simplifie.png)

## Donner son programme à ses amis

Un programme s'enregistre dans un fichier `.tgr`. Il s'exporte aussi en `.jar` : une petite application qui s'ouvre sans Tangara, sur un ordinateur qui a Java 11 ou plus récent. L'objet `Cadre` choisit la partie de l'écran qu'elle montre.

## Installer

Prends d'abord le fichier de ton système dans [Télécharger](#télécharger).

| Système | Fichier | Ensuite |
| --- | --- | --- |
| Windows 10 ou 11 | `…-win-x64.exe` | Ouvre-le. Tangara s'installe sans droits d'administrateur. |
| Mac avec une puce Apple, macOS 13 ou plus | `…-mac-arm64.dmg` | Ouvre-le et glisse Tangara Écarlate dans Applications. |
| Mac avec une puce Intel, macOS 13 ou plus | `…-mac-x64.dmg` | Pareil. |
| Linux Debian ou Ubuntu | `…-linux-amd64.deb` | `sudo apt install ./le-fichier.deb` |
| Autres Linux | `…-linux-x86_64.AppImage` | Rends-le exécutable, puis ouvre-le. Si rien ne se passe, installe `libfuse2`. |

**Sous Linux, prends le `.deb` si tu peux** : il met Tangara dans le menu et ouvre les fichiers `.tgr` d'un double-clic. L'AppImage a besoin d'une bibliothèque que beaucoup de Linux n'ont plus, et sans elle rien ne s'affiche. Sur Ubuntu 24.04 ou plus récent : `sudo apt install libfuse2t64 fuse3`. Ailleurs, elle s'appelle souvent `libfuse2`.

### L'avertissement à la première ouverture

Les installateurs ne sont pas signés, car un certificat est payant. Windows et macOS ne connaissent donc pas leur auteur, et ils préviennent. Ce n'est pas le signe d'un virus, mais ne continue que si le fichier vient de ce dépôt.

- **Windows** peut afficher « Windows a protégé votre ordinateur ». Clique sur « Informations complémentaires », puis « Exécuter quand même ».
- **Mac** refuse d'ouvrir Tangara Écarlate la première fois. Ferme le message, va dans Réglages Système, Confidentialité et sécurité, et clique sur « Ouvrir quand même ». Ce n'est à faire qu'une fois.

### Vérifier le fichier

Pour être sûr que ton fichier vient bien d'ici, télécharge-le seulement depuis `github.com/amaury-fdv/tangara-ecarlate`. Tu peux aussi comparer son empreinte avec celle du fichier [SHA256SUMS.txt](https://github.com/amaury-fdv/tangara-ecarlate/releases/download/v2.0.0-beta.4/SHA256SUMS.txt) : si les deux sont identiques, le fichier est intact.

- Windows, dans PowerShell, depuis le dossier du fichier : `Get-FileHash Tangara-Ecarlate-2.0.0-beta.4-win-x64.exe`
- Mac, dans le Terminal, depuis le dossier du fichier : `shasum -a 256 Tangara-Ecarlate-*.dmg`
- Linux, dans un terminal, depuis le dossier du fichier : `sha256sum Tangara-Ecarlate-*`

## Limites connues

Cette version est une bêta. Elle est essayée sur Mac (puce Apple), sous Windows 11 et sous Ubuntu 24.04.

- Sous Linux, l'essai s'est fait avec la 2.0.0-beta.2, sous Ubuntu 24.04 dans un conteneur, pas encore sur un vrai bureau GNOME ou KDE, ni sur un autre Linux.
- La 2.0.0-beta.2 pour Mac Intel s'ouvre et lance un programme sur un Mac Apple qui imite un Intel. Elle n'a pas encore été essayée sur un vrai Mac Intel.
- Les objets du réseau et de la 3D de l'ancien Tangara ne sont pas repris.
- Les arbres `.nod` enregistrés par l'ancien Tangara ne se relisent pas.
- Dans un `.jar`, toutes les vidéos ensemble durent 2 minutes au plus, et les longs calculs sont plus lents.
- Le logiciel n'existe qu'en français.

Un bug ? Raconte-le dans les [Issues](https://github.com/amaury-fdv/tangara-ecarlate/issues), avec ton système et, si possible, le programme.

## Lancer et tester le code

Tangara Écarlate est écrit en TypeScript, avec Electron et Monaco, l'éditeur de VS Code. Il faut [Node](https://nodejs.org) 22.18 ou plus récent.

```bash
cd app
npm ci
npm run demarrer
```

`npm test` lance les essais rapides. `npm run verifier` les lance tous, et demande aussi un JDK 11 ou plus récent. Le [guide du code](app/README.md) explique le reste.

Le dossier `app` contient Tangara Écarlate. Les autres dossiers sont ceux de l'ancien Tangara, en Java, gardés avec tout leur historique et leur [présentation d'origine](ANCIEN-README.mediawiki).

## L'ancien Tangara, les crédits et la licence

Le premier Tangara a été créé par l'association [Colombbus](http://www.colombbus.org) et ses contributeurs. Son dépôt, [colombbus/tangara](https://github.com/colombbus/tangara), est archivé. Tangara Écarlate reprend son idée, son langage, ses objets, ses personnages et ses textes d'aide, avec un code entièrement nouveau. Ce projet est indépendant : il n'est pas publié par Colombbus.

Tangara Écarlate est un logiciel libre, sous [licence GNU GPL version 3](LICENSE) ou ultérieure. Les logiciels et la police qu'il utilise sont cités dans le [guide du code](app/README.md#licences).
