import { expect, test } from 'vitest'
import { Banc } from './aide'

/** Les commandes citées par l'aide de l'ancien Tangara, telles qu'elles y étaient écrites (sans point-virgule quand il manquait). */
const PLACE = ['avancer(50);', 'reculer(50);', 'monter(50);', 'descendre(50);', 'définirPosition(100,10);', 'définirCoordonnéeX(100);', 'définirCoordonnéeY(10);', 'définirHauteur(300);', 'définirLargeur(400);', 'récupérerHauteur();', 'récupérerLargeur();']
const ANCIENNES: Record<string, string[]> = {
  'new Personnage()': [...PLACE, 'changer("chien")', 'leverBrasGauche(90);', 'leverBrasDroit(90);', 'baisserBrasGauche(90);', 'baisserBrasDroit(90);', 'supprimer();'],
  'new Texte()': [...PLACE, 'définirTexte("texte")', 'définirTexte(24)', 'définirTexte(12.5)', 'définirCouleur("bleu")', 'définirTailleTexte(12)', 'récupérerTexte()', 'définirCurseur("main")', 'définirCurseur("flèche")', 'ajouterCommande("commande")', 'supprimerCommandes()', 'supprimer()'],
  'new Bouton("avancer")': [...PLACE, 'définirTexte("avancer")', 'ajouterCommande("julien.avancer(5)")', 'supprimerCommandes()', 'définirTailleTexte(12)', 'colorier("bleu")', 'activer()', 'désactiver()', 'cacher()', 'montrer()', 'supprimer()'],
  'new Cadre()': [...PLACE, 'définirCouleur("bleu")', 'supprimer()'],
  'tangara': ['écrire("texte")', 'écrire(50)', 'pause()', 'reprendre()', 'définirTitre("nouveau titre")', 'initialiser()'],
  'écran': ['effacer()', 'ajusterTaille()', 'récupérerHauteur();', 'récupérerLargeur();'],
  'outils': ['convertirTexteEnNombre("10")', 'convertirNombreEnTexte(27)', 'comparerTextes("abc", "def")', 'comparerType(objet, Personnage)', 'récupérerNomObjet(objet)', 'récupérerObjet("objet")'],
}

test.each(Object.entries(ANCIENNES))('les commandes de l\'ancienne fiche « %s » marchent toujours', (creation, commandes) => {
  const nouveau = creation.startsWith('new')
  const banc = new Banc().lancer(`objet = ${nouveau ? creation : 'new Personnage()'};`)
  commandes.forEach((commande, numero) => banc.demander({ genre: 'commande', source: `${nouveau ? 'objet' : creation}.${commande}`, numero }).passer(100))
  expect(banc.fins.flatMap((fin) => (fin.erreur ? [`${commandes[fin.numero]} : ${fin.erreur.titre}`] : []))).toEqual([])
})
