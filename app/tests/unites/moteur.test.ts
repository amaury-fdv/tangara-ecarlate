import { describe, expect, test } from 'vitest'
import { Moteur } from '../../src/moteur/moteur'
import type { Dessin } from '../../src/moteur/protocole'
import { Banc, ecrit } from './aide'

const bouton = (b: Banc) => b.scene.find((d): d is Extract<Dessin, { genre: 'bouton' }> => d.genre === 'bouton')!
const personnage = (b: Banc) => b.scene.find((d): d is Extract<Dessin, { genre: 'personnage' }> => d.genre === 'personnage')!

describe('moteur', () => {
  test('une boucle sans fin s\'arrête quand on le demande', () => {
    const b = new Banc()
    b.usure = 0.5
    b.demander({ genre: 'executer', source: 'Personnage p = new Personnage(); while (true) { }', numero: 1 })
    for (let i = 0; i < 20; i++) { b.moteur.avancer(); b.demander({ genre: 'imageAffichee' }) }
    expect(b.etat).toBe('encours')
    b.demander({ genre: 'arreter' }).moteur.avancer()
    expect(b.etat).toBe('repos')
    expect(b.scene).toHaveLength(1)
  })
  test('attendre ne bloque pas les animations', () => {
    const b = new Banc().lancer('Personnage p = new Personnage("chat"); p.avancer(100); tangara.attendre(1000); tangara.écrire("fini");', 500)
    expect(personnage(b).x).toBe(100)
    expect(personnage(b).nom).toBe('p')
    expect(b.messages).toEqual([])
    b.passer(600)
    expect(b.messages).toEqual(['fini'])
    expect(b.etat).toBe('repos')
  })
  test('la pause arrête le temps du programme', () => {
    const b = new Banc().lancer('tangara.attendre(1000); tangara.écrire("fini");', 500)
    b.demander({ genre: 'pause' }).passer(5000)
    expect(b.etat).toBe('pause')
    expect(b.messages).toEqual([])
    b.demander({ genre: 'reprendre' }).passer(400)
    expect(b.messages).toEqual([])
    b.passer(200)
    expect(b.messages).toEqual(['fini'])
  })
  test('une avalanche de messages reste limitée', () => {
    const b = new Banc().lancer('for (int i = 0; i < 50000; i++) tangara.écrire(i);', 2000)
    expect(b.messages.length).toBeLessThan(300)
    expect(b.messages.at(-1)).toBe('49999')
    expect(b.messages[0]).toContain('ne sont pas affichés')
  })
  test('une seule image à la fois quand l\'interface est lente', () => {
    const b = new Banc()
    b.accuser = false
    b.lancer('Personnage p = new Personnage(); p.avancer(1000); tangara.attendre(3000);', 2000)
    expect(b.images).toBe(1)
  })
  test('trop d\'objets donne une erreur claire', () => {
    const b = new Banc().lancer('while (true) { new Bouton("a"); }', 1000)
    expect(b.erreurs[0]!.titre).toContain('trop d\'objets')
  })
  test('commande tapée à la main, avec les variables du programme', () => {
    const b = new Banc().lancer('int x = 4;')
    b.demander({ genre: 'commande', source: 'tangara.écrire(x + 1)', numero: 1 }).passer(20)
    expect(b.messages).toEqual(['5'])
    expect(b.fins).toEqual([expect.objectContaining({ numero: 1, erreur: null })])
    b.demander({ genre: 'commande', source: 'tangara.ecrir(1)', numero: 2 }).passer(20)
    expect(b.fins[1]!.erreur!.correctif!.texte).toBe('écrire')
  })
  test('la ligne où le programme attend est montrée', () => {
    const b = new Banc().lancer('int x = 1;\ntangara.attendre(1000);\nx = 2;', 100)
    expect(b.ligne).toBe(2)
    b.passer(2000)
    expect(b.ligne).toBe(null)
  })
  test('une commande courte ne fait pas clignoter l\'état, une longue oui', () => {
    const b = new Banc()
    b.demander({ genre: 'commande', source: 'tangara.attendre(1000)', numero: 1 }).passer(100)
    expect(b.etat).toBe('repos')
    b.passer(100)
    expect(b.etat).toBe('encours')
    b.passer(1000)
    expect(b.etat).toBe('repos')
  })
  test('les accents choisis par l\'élève sont gardés', () => {
    const b = new Banc().lancer('chloé = new Personnage("fille"); chloe.avancer(10);', 200)
    expect(personnage(b).nom).toBe('chloé')
    b.demander({ genre: 'commande', source: 'chlo.avancer(1)', numero: 1 }).passer(10)
    expect(b.fins[0]!.erreur!.correctif!.texte).toBe('chloé')
  })
  test('initialiser efface tout', () => {
    const b = new Banc().lancer('Personnage p = new Personnage(); tangara.initialiser();', 200)
    expect(b.scene).toEqual([])
  })
})

describe('objets', () => {
  test.each(['b.ajouterCommande("tangara.écrire("ok")");', 'b.ajouterCommande("tangara.écrire(#"ok#")");', 'b.ajouterCommande("tangara.écrire(\\"ok\\")");'])('clic : %s', (ligne) => {
    const b = new Banc().lancer(`Bouton b = new Bouton("Va"); ${ligne}`)
    b.demander({ genre: 'clic', objet: bouton(b).id }).passer(20)
    expect(b.messages).toEqual(['ok'])
    b.demander({ genre: 'commande', source: 'b.désactiver()', numero: 1 }).passer(20)
    b.demander({ genre: 'clic', objet: bouton(b).id }).passer(20)
    expect(b.messages).toEqual(['ok'])
  })
  // x vaut 3. Des guillemets autour de signes : fréquent dans un score.
  test.each([
    ['"(" + x + ")"', '(3)'], ['"[" + x + "]"', '[3]'], ['"a, " + x + ", b"', 'a, 3, b'], ['"score : " + x + " / 10"', 'score : 3 / 10'], ['"+" + x + "+"', '+3+'],
    ['"x = " + x', 'x = 3'], ['"Bravo ! " + x + " points."', 'Bravo ! 3 points.'], ['x + ")"', '3)'], ['") " + x', ') 3'], ['"" + x', '3'], ['"-" + x + "-" + x', '-3-3'],
    ['"f(" + x + ")"', 'f(3)'], ['"x = " + x + ", y = " + x + ";"', 'x = 3, y = 3;'], ['"{" + x + "}"', '{3}'], ['x+"+"+x+"="+(x+x)', '3+3=6'], ['"+10"', '+10'], ['" + " + x', ' + 3'],
  ])('un texte dans une commande : %s', (expression, attendu) => {
    const b = new Banc().lancer(`int x = 3; Bouton b = new Bouton("Va"); b.ajouterCommande("tangara.écrire(${expression})"); // "fin"`)
    b.demander({ genre: 'clic', objet: bouton(b).id }).passer(20)
    expect(b.messages).toEqual([attendu])
    expect(ecrit(`int x = 3; tangara.écrire(${expression});`)).toEqual([attendu])
  })
  test('une commande faite de morceaux garde le nombre du moment', () => {
    const b = new Banc().lancer('int n = 7; Bouton b = new Bouton("Va"); b.ajouterCommande("tangara.écrire(" + n + ")"); b.ajouterCommande("tangara.écrire(" + n + " + 1)"); n = 8;')
    b.demander({ genre: 'clic', objet: bouton(b).id }).passer(20)
    expect(b.messages).toEqual(['7', '8'])
  })
  test('le bouton lance une fonction du programme', () => {
    const b = new Banc().lancer('int n = 0; void plus() { n++; tangara.écrire(n); } Bouton b = new Bouton("+"); b.ajouterCommande("plus()");')
    for (let i = 0; i < 3; i++) b.demander({ genre: 'clic', objet: bouton(b).id }).passer(20)
    expect(b.messages).toEqual(['1', '2', '3'])
  })
  test('les bras tournent de 10 degrés par pas', () => {
    const b = new Banc().lancer('p = new Personnage("chat"); p.leverBrasGauche(45); p.leverBrasDroit(45);', 1000)
    expect([personnage(b).brasGauche, personnage(b).brasDroit]).toEqual([-45, 45])
  })
  test('changer garde les pieds au même endroit', () => {
    const b = new Banc().lancer('p = new Personnage("fille"); p.définirPosition(200, 100);')
    b.demander({ genre: 'commande', source: 'p.changer("chien")', numero: 1 }).passer(20)
    expect(personnage(b).modele).toBe('chien')
  })
  test('outils et écran', () => {
    expect(ecrit('p = new Bouton("a"); tangara.écrire(outils.récupérerNomObjet(p)); tangara.écrire(écran.récupérerLargeur()); tangara.écrire(outils.convertirTexteEnNombre("4") + 1);')).toEqual(['p', '640', '5'])
  })
})

test('des textes immenses sont coupés avant d\'arriver à l\'interface', () => {
  const banc = new Banc()
  banc.accuser = false
  banc.usure = 0.05
  banc.lancer('String s = "a"; while (s.length() < 500000) s = s + s; while (true) tangara.écrire(s);', 200)
  banc.demander({ genre: 'imageAffichee' }).passer(50)
  expect(banc.messages.some((m) => m.includes('texte coupé : il a 524288 caractères'))).toBe(true)
  expect(banc.messages.join('').length).toBeLessThan(120_000)
})

test('tangara.définirTitre, et le type d\'un objet', () => {
  const titres: (string | null)[] = []
  const moteur = new Moteur(() => 0, (a) => a.genre === 'image' && titres.push(a.titre))
  moteur.recevoir({ genre: 'executer', source: 'tangara.définirTitre("Mon jeu");', numero: 1 })
  moteur.avancer()
  expect(titres).toEqual(['Mon jeu'])
  expect(ecrit('p = new Texte("a"); tangara.écrire(outils.comparerType(p, Texte)); tangara.écrire(outils.comparerType(p, Bouton));')).toEqual(['true', 'false'])
})
