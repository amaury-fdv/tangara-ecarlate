import { describe, expect, test } from 'vitest'
import type { Dessin } from '../../src/moteur/protocole'
import { Banc, ecrit, erreur } from './aide'

const tableau = (code: string) => {
  const b = new Banc().lancer(code, 1000)
  expect(b.erreurs).toEqual([])
  return b.scene.find((d) => d.genre === 'tableau') as Extract<Dessin, { genre: 'tableau' }>
}

describe('Tableau', () => {
  test('range des nombres, à partir de la case 1', () => {
    expect(ecrit('n = new Tableau(2); n.définirValeur(1, 12); n.ajouterValeur(15); for (i = 1; i <= 3; i++) tangara.écrire(n.récupérerValeur(i));')).toEqual(['12', '0', '15'])
    // L'ancien Tangara rendait 200 négatif.
    expect(ecrit('n = new Tableau(1); n.définirValeur(1, 200); tangara.écrire(n.récupérerValeur(1) / 3);')).toEqual(['66'])
  })
  test('un seul nombre à virgule les change tous', () => {
    expect(ecrit('n = new Tableau(1); n.ajouterValeur(3.0); tangara.écrire(n.récupérerValeur(2)); n.ajouterValeur(0.5); tangara.écrire(n.récupérerValeur(2)); n.définirValeur(3, 4); tangara.écrire(n.récupérerValeur(3));')).toEqual(['3', '3.0', '4.0'])
  })
  test('les erreurs s\'expliquent', () => {
    expect(erreur('n = new Tableau(3); n.récupérerValeur(0);')).toMatchObject({ titre: 'il n\'y a pas de case 0', aide: 'Les cases vont de 1 à 3.' })
    expect(erreur('n = new Tableau(); n.définirValeur(1, 5);').aide).toContain('ajouterValeur')
    expect(erreur('n = new Tableau(); n.ajouterValeur("a");').titre).toBe('un Tableau garde seulement des nombres')
    expect(erreur('n = new Tableau(); n.ajouterValeur(\'a\');').titre).toBe('un Tableau garde seulement des nombres')
    expect(erreur('n = new Tableau(-1);').titre).toContain('moins de 0')
    expect(erreur('n = new Tableau(); while (true) n.ajouterValeur(1);').titre).toBe('ce tableau est trop grand')
  })
})

describe('AffichageTableau', () => {
  test('les lignes ont autant de cases que le tableau a de colonnes', () => {
    const t = tableau('t = new AffichageTableau(2, 1); t.définirTexte(1, 2, "b"); t.ajouterColonne("Fin"); t.insérerColonne(1); t.insérerLigne(1); t.définirTexte(1, 1, 5);')
    expect(t.titres).toEqual(['A', 'B', 'C', 'Fin'])
    expect(t.lignes).toEqual([['5', '', '', ''], ['', '', 'b', '']])
    expect(tableau('t = new AffichageTableau(3, 3); t.définirTexte(1, 1, "a"); t.supprimerColonne(2); t.supprimerLigne(3); t.définirNombreLignes(1); t.définirNombreColonnes(1);').lignes).toEqual([['a']])
  })
  test('une ligne se remplit avec une Liste, un Tableau ou un tableau de Java', () => {
    const t = tableau('l = new Liste(); l.ajouter("Zoé"); l.ajouter("15"); n = new Tableau(2); String[] s = {"x", "y"}; t = new AffichageTableau(2, 1); t.définirLigne(1, l); t.ajouterLigne(n); t.insérerLigne(1, s); t.définirTitresColonnes(l);')
    expect(t.lignes).toEqual([['x', 'y'], ['Zoé', '15'], ['0', '0']])
    expect(t.titres).toEqual(['Zoé', '15'])
    // Une ligne trop courte ne vide pas les autres cases.
    expect(tableau('l = new Liste(); l.ajouter("Zoé"); t = new AffichageTableau(2, 1); t.définirTexte(1, 2, "garde"); t.définirLigne(1, l);').lignes).toEqual([['Zoé', 'garde']])
  })
  test('trop de textes : le programme continue et l\'élève est prévenu', () => {
    const b = new Banc().lancer('l = new Liste(); l.ajouter("a"); l.ajouter("b"); t = new AffichageTableau(1); t.ajouterLigne(l);')
    expect(b.erreurs).toEqual([])
    expect(b.journal.find((m) => m.genre === 'avertissement')).toMatchObject({ texte: 'Cette ligne a 2 textes, mais le tableau a 1 colonne.', aide: expect.stringContaining('définirNombreColonnes(2)') })
  })
  test('il grandit avec ses textes, sauf si l\'élève a choisi sa taille', () => {
    const court = tableau('t = new AffichageTableau(2, 2);')
    const long = tableau('t = new AffichageTableau(2, 2); t.définirTexte(1, 1, "un texte bien plus long"); t.ajouterLigne();')
    expect(long.largeur).toBeGreaterThan(court.largeur)
    expect(long.hauteur).toBe(court.hauteur + court.hauteurLigne)
    const raccourci = tableau('t = new AffichageTableau(2, 2); t.définirTexte(1, 1, "un texte bien plus long"); t.définirTexte(1, 1, "");')
    expect(raccourci.largeur).toBe(court.largeur)
    const choisi = tableau('t = new AffichageTableau(2, 9); t.définirLargeur(200); t.définirHauteur(80); t.définirTexte(1, 1, "un texte bien plus long");')
    expect([choisi.largeur, choisi.hauteur]).toEqual([200, 80])
    expect(choisi.colonnes.reduce((a, b) => a + b)).toBeCloseTo(200)
    expect(tableau('t = new AffichageTableau();')).toMatchObject({ largeur: 100, hauteur: 100, titres: null, lignes: [] })
    expect(tableau('t = new AffichageTableau(1, 2); t.afficherTitres(false); t.afficherGrille(false);')).toMatchObject({ titres: null, grille: null, hauteur: 54 })
  })
  test('les erreurs s\'expliquent', () => {
    expect(erreur('t = new AffichageTableau(2, 1); t.définirTexte(2, 1, "a");')).toMatchObject({ titre: 'il n\'y a pas de ligne 2', aide: 'Les lignes vont de 1 à 1.' })
    expect(erreur('t = new AffichageTableau(); t.définirTitreColonne(1, "a");').aide).toBe('Le tableau n\'a encore aucune colonne.')
    expect(erreur('t = new AffichageTableau(2); t.ajouterLigne("Tom");').titre).toBe('il faut une Liste de textes')
    expect(erreur('l = new Liste(); l.ajouter(new Hasard()); t = new AffichageTableau(2); t.ajouterLigne(l);').aide).toBe('Elle contient un objet Hasard.')
    expect(erreur('t = new AffichageTableau(2); while (true) t.ajouterLigne();').titre).toBe('ce tableau est trop grand')
    expect(erreur('t = new AffichageTableau(-2);').titre).toContain('moins de 0')
  })
  test('remplir des milliers de cases reste rapide', () => {
    const debut = Date.now()
    expect(ecrit('t = new AffichageTableau(10, 500); for (int l = 1; l <= 500; l++) for (int c = 1; c <= 10; c++) t.définirTexte(l, c, l * c); tangara.écrire(t.récupérerTexte(500, 10));')).toEqual(['5000'])
    expect(Date.now() - debut).toBeLessThan(3000)
  })
})
