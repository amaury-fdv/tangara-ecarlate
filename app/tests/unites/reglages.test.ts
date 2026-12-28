import { describe, expect, test } from 'vitest'
import { remplacerPourcent } from '../../src/objets/reglages'
import type { Dessin, EtapeSouris } from '../../src/moteur/protocole'
import { Banc, ecrit, erreur } from './aide'

const premier = <G extends Dessin['genre']>(b: Banc, genre: G) => b.scene.find((d) => d.genre === genre) as Extract<Dessin, { genre: G }>

describe('Variateur', () => {
  const ETATS = [0, 50, 100].map((n) => `v.ajouterEtat(${n}, "curseur-${n}.png"); v.ajouterCommande(${n}, "tangara.écrire(${n})");`).join(' ')
  const creer = (suite = '') => new Banc().lancer(`v = new Variateur(); v.définirPosition(100, 200); v.définirOrigine(20, 20); ${ETATS} ${suite}`, 100)
  const main = (b: Banc, etape: EtapeSouris, x: number, y: number) => b.demander({ genre: 'souris', objet: premier(b, 'image').id, etape, x, y }).passer(100)

  test('la première image se voit tout de suite, et la souris choisit l\'état le plus proche', () => {
    const b = creer()
    expect(premier(b, 'image')).toMatchObject({ largeur: 190, hauteur: 40, fichier: { nom: 'curseur-0.png' }, souris: 'prise' })
    expect(b.messages).toEqual([])
    main(b, 'appui', 165, 220)
    expect(b.messages).toEqual(['50'])
    // Encore plus près de 50 que de 100 : rien de nouveau.
    main(b, 'glisse', 190, 235)
    main(b, 'glisse', 600, 300)
    main(b, 'fin', 600, 300)
    main(b, 'glisse', 100, 220)
    expect(b.messages).toEqual(['50', '100'])
    expect(premier(b, 'image').fichier!.nom).toBe('curseur-100.png')
  })
  test('vers le haut avec une orientation de 90', () => {
    const b = creer('v.définirOrientation(90);')
    main(b, 'appui', 120, 170)
    main(b, 'glisse', 300, 120)
    expect(b.messages).toEqual(['50', '100'])
  })
  test('un bouton qui tourne passe de 350 à 0 sans faire le tour', () => {
    const b = new Banc().lancer('v = new Variateur(); v.définirMode("rotation"); v.définirPosition(100, 200); v.définirOrigine(20, 20); for (a = 0; a < 360; a += 30) { v.ajouterEtat(a, "balle.png"); v.ajouterCommande(a, "tangara.écrire(" + a + ")"); } v.ajouterEtat(-45, "balle.png"); v.ajouterCommande(-45, "tangara.écrire("moins")");', 100)
    main(b, 'appui', 120, 180)
    main(b, 'glisse', 160, 222)
    main(b, 'glisse', 160, 218)
    main(b, 'glisse', 140, 240)
    main(b, 'glisse', 80, 220)
    expect(b.messages).toEqual(['90', '0', 'moins', '180'])
  })
  test('définirEtat lance les commandes une fois, et un état retiré ne revient pas', () => {
    expect(creer('v.définirEtat(50); v.définirEtat(50); v.supprimerCommandes(100); v.définirEtat(100);').messages).toEqual(['50'])
    const b = creer('v.définirEtat(50); v.supprimerEtat(50);')
    main(b, 'appui', 175, 220)
    expect(b.messages).toEqual(['50', '100'])
  })
  test('l\'origine se montre, et les erreurs s\'expliquent', () => {
    expect(premier(creer('v.afficherOrigine(true);'), 'image').repere).toEqual({ x: 20, y: 20 })
    expect(erreur('v = new Variateur(); v.définirEtat(3);').titre).toBe('l\'état 3 n\'existe pas')
    expect(erreur(`v = new Variateur(); ${ETATS} v.définirEtat(3);`).aide).toContain('0, 50, 100')
    expect(erreur(`v = new Variateur(); ${ETATS} v.ajouterEtat(50, "balle.png");`).titre).toBe('l\'état 50 existe déjà')
    expect(erreur('v = new Variateur(); v.définirMode("rotatoin");').aide).toContain('"rotation"')
  })
})

describe('BoutonCouleur', () => {
  test('% entre guillemets devient la couleur, un reste de division ne change pas', () => {
    expect(remplacerPourcent('rond.définirCouleur("%")', 'rouge')).toBe('rond.définirCouleur("rouge")')
    expect(remplacerPourcent('n = 7 % 2; dire("%", "% !")', 'gris clair')).toBe('n = 7 % 2; dire("gris clair", "gris clair !")')
    expect(remplacerPourcent('b.ajouterCommande("r.définirCouleur("%")")', 'vert')).toBe('b.ajouterCommande("r.définirCouleur("vert")")')
    expect(remplacerPourcent('mal écrit % “', 'vert')).toBe('mal écrit % “')
  })
  test('le choix de l\'élève et celui du programme lancent les commandes', () => {
    const b = new Banc().lancer('b = new BoutonCouleur("Rouge"); b.ajouterCommande("tangara.écrire("%" + 7 % 4)"); b.définirCouleur("rouge"); b.définirCouleur("gris clair"); tangara.écrire(b.récupérerCouleur());', 100)
    expect(b.messages.sort()).toEqual(['gris clair', 'gris clair3'])
    const { id } = premier(b, 'couleurs')
    const choisir = (texte: string) => b.demander({ genre: 'saisie', objet: id, texte, valide: true }).passer(50)
    choisir('vert')
    choisir('vert')
    choisir('nimporte')
    expect(b.messages.slice(2)).toEqual(['vert3', 'vert3'])
    expect(premier(b, 'couleurs').choisie).toBe('vert')
  })
  test('une commande qui choisit sa propre couleur s\'arrête', () => {
    const b = new Banc().lancer('b = new BoutonCouleur(); b.ajouterCommande("b.définirCouleur("%")"); b.définirCouleur("bleu");', 500)
    expect(b.etat).toBe('repos')
    expect(b.erreurs).toEqual([])
  })
  test('une couleur inconnue ne laisse pas de bouton', () => {
    const b = new Banc().lancer('b = new BoutonCouleur("violet");', 50)
    expect(b.erreurs[0]!.titre).toBe('la couleur "violet" n\'existe pas')
    expect(b.scene).toEqual([])
  })
})

describe('AffichageSon', () => {
  const SON = 'm = new Son("miaou.wav"); a = new AffichageSon(m); a.définirPosition(40, 100);'
  test('suit l\'écoute, puis enlève le trait', () => {
    const b = new Banc().lancer(`${SON} m.écouter();`, 400)
    const { lecture, zoom, son } = premier(b, 'onde')
    expect(zoom).toBe(61)
    expect(son).toMatchObject({ debut: 0, fin: 849 })
    expect(lecture).toBeGreaterThan(15)
    expect(lecture).toBeLessThan(26)
    expect(premier(b.passer(1500), 'onde').lecture).toBeNull()
  })
  test('en pause, le trait reste ; un son coupé change de forme tout de suite', () => {
    const b = new Banc().lancer(`${SON} m.écouter(); tangara.attendre(300); m.pause();`, 1500)
    expect(premier(b, 'onde').lecture).toBeGreaterThan(15)
    b.demander({ genre: 'commande', source: 'm.supprimerAvant(200);', numero: 1 }).passer(50)
    expect(premier(b, 'onde')).toMatchObject({ lecture: null, son: { debut: 200, fin: 849 } })
  })
  test('le curseur répond en millisecondes, sans sortir du son', () => {
    const b = new Banc().lancer(`${SON} a.zoomer(); a.zoomer(); a.dézoomer();`, 100)
    const d = premier(b, 'onde')
    expect(d.zoom).toBe(81)
    const cliquer = (x: number) => b.demander({ genre: 'souris', objet: d.id, etape: 'appui', x, y: 120 }).demander({ genre: 'commande', source: 'tangara.écrire(a.récupérerPositionCurseur());', numero: 1 }).passer(50).messages.at(-1)
    expect(cliquer(40 + 40.5)).toBe('500')
    expect(cliquer(500)).toBe('849')
    expect(cliquer(41)).toBe('12')
  })
  test('le zoom reste dans ses limites, et les erreurs s\'expliquent', () => {
    expect(premier(new Banc().lancer(`${SON} for (i = 0; i < 9; i++) a.dézoomer();`, 100), 'onde').zoom).toBe(1)
    expect(premier(new Banc().lancer(`${SON} for (i = 0; i < 99; i++) a.zoomer();`, 100), 'onde').zoom).toBe(1001)
    expect(erreur('a = new AffichageSon("miaou.wav");').titre).toBe('AffichageSon montre seulement un Son')
    expect(ecrit('a = new AffichageSon(); tangara.écrire(a.récupérerPositionCurseur());')).toEqual(['0'])
  })
})

describe('Courbe', () => {
  const lire = (code: string) => premier(new Banc().lancer(`c = new Courbe(); c.définirLargeur(200); c.définirHauteur(100); ${code}`, 100), 'courbe')
  test('le point 0, 0 est au milieu, y compte vers le haut, et l\'échelle montre tout', () => {
    expect(lire('c.ajouterPoint(0, 0); c.ajouterPoint(3, 1); c.ajouterPoint(-3.5, -4);').traits).toEqual([{ couleur: '#ff0000', points: '100,50 160,40 30,90' }])
    expect(lire('c.ajouterPoint(0, 0);')).toMatchObject({ traits: [], ronds: [{ x: 100, y: 50, couleur: '#ff0000' }] })
    expect(lire('')).toMatchObject({ traits: [], ronds: [], axes: true, rayon: 2 })
  })
  test('chaque point garde sa couleur, et chaque style son tracé', () => {
    const points = 'c.ajouterPoint(1, 0); c.définirCouleur("bleu"); c.ajouterPoint(0, 1); c.ajouterPoint(-1, 0);'
    expect(lire(points).traits.map((t) => t.couleur)).toEqual(['#0000ff'])
    expect(lire(`${points} c.définirStyle("Boucle");`).traits.map((t) => t.couleur)).toEqual(['#0000ff', '#ff0000'])
    expect(lire(`${points} c.définirStyle("points"); c.définirTaillePoint(6);`)).toMatchObject({ traits: [], rayon: 6, ronds: [{}, {}, {}] })
    const deux = lire(`${points} c.définirStyle("lignes et points"); c.montrerAxes(false);`)
    expect([deux.traits.length, deux.ronds.length, deux.axes]).toEqual([1, 3, false])
  })
  test('ajouter, insérer, retirer et lire', () => {
    expect(ecrit('c = new Courbe(); c.ajouterPoint(1, 2); c.ajouterPoint(3, 4.5); c.insérerPoint(9, 8, 2); tangara.écrire(c.récupérerCoordonnéeX(2) + " " + c.récupérerCoordonnéeY(3)); c.effacerDernierPoint(); tangara.écrire(c.récupérerNombreDePoints()); c.effacerPoints(); c.effacerDernierPoint(); tangara.écrire(c.récupérerNombreDePoints());')).toEqual([expect.stringMatching(/^9(\.0)? 4\.5$/), '2', '0'])
  })
  test('les erreurs s\'expliquent', () => {
    expect(erreur('c = new Courbe(); c.récupérerCoordonnéeX(1);').aide).toBe('La courbe n\'a encore aucun point.')
    expect(erreur('c = new Courbe(); c.ajouterPoint(1, 1); c.insérerPoint(1, 1, 3);').aide).toBe('Choisis un nombre de 1 à 2.')
    expect(erreur('c = new Courbe(); c.définirStyle("ligne");').aide).toContain('"lignes"')
    expect(erreur('c = new Courbe(); c.ajouterPoint(1.0 / 0, 2);').titre).toBe('ce point n\'a pas de place sur la courbe')
    expect(erreur('c = new Courbe(); while (true) c.ajouterPoint(1, 1);').titre).toBe('cette courbe a trop de points')
  })
})
