import { describe, expect, test } from 'vitest'
import { planifier } from '../../src/interface/placement'
import type { Dessin } from '../../src/moteur/protocole'
import { Banc, ecrit } from './aide'

const chat = (x: number, y: number): Dessin => ({ genre: 'personnage', id: 1, nom: 'minou', classe: 'Personnage', x, y, largeur: 80, hauteur: 100, modele: 'chat', margeGauche: 0, rogne: false, margeHaut: 0, brasGauche: 0, brasDroit: 0, queue: 0, torse: 0 })
const cadre = (x: number, y: number, largeur: number, hauteur: number): Dessin => ({ genre: 'cadre', id: 2, nom: 'cadre', classe: 'Cadre', x, y, largeur, hauteur, couleur: null })
const appliquer = (source: string, d: Dessin) => {
  const { modifications, note } = planifier(source, d)
  return { note, code: [...modifications].reverse().reduce((s, m) => s.slice(0, m.debut) + m.texte + s.slice(m.fin), source) }
}

describe('écrire la place d\'un objet dans le programme', () => {
  test('remplace la position existante', () => {
    expect(appliquer('minou = new Personnage("chat");\nminou.définirPosition( 10, 20 ); // départ\nminou.avancer(5);\n', chat(33.4, 44))).toEqual({
      code: 'minou = new Personnage("chat");\nminou.définirPosition( 33, 44 ); // départ\nminou.avancer(5);\n', note: 'Remplace la ligne 2 du programme.',
    })
  })
  test('ajoute la position sous la création, après un commentaire', () => {
    expect(appliquer('Personnage minou = new Personnage("chat"); // lui\nminou.avancer(5);', chat(1, 2))).toEqual({
      code: 'Personnage minou = new Personnage("chat"); // lui\nminou.définirPosition(1, 2);\nminou.avancer(5);', note: 'Ajoute la ligne 2 du programme.',
    })
  })
  test('garde le retrait, et ne touche pas aux positions d\'une boucle', () => {
    const code = 'void debut() {\n    minou = new Personnage("chat");\n    for (int i = 0; i < 3; i++) { minou.definirPosition(i, 0); }\n}\ndebut();'
    expect(appliquer(code, chat(-5, 2)).code).toBe('void debut() {\n    minou = new Personnage("chat");\n    minou.définirPosition(-5, 2);\n    for (int i = 0; i < 3; i++) { minou.definirPosition(i, 0); }\n}\ndebut();')
  })
  test('plusieurs commandes sur la même ligne', () => {
    expect(ecrit(`${appliquer('minou = new Personnage("chat"); tangara.écrire("ok");', chat(1, 2)).code}`)).toEqual(['ok'])
  })
  test('respecte les coordonnées écrites séparément', () => {
    expect(appliquer('minou = new Personnage("chat");\nminou.définirCoordonnéeX(5);\nminou.definirCoordonneeY(6);', chat(7, 8)).code).toBe('minou = new Personnage("chat");\nminou.définirCoordonnéeX(7);\nminou.definirCoordonneeY(8);')
  })
  test('cadre : remplace ce qui existe et ajoute le reste', () => {
    expect(appliquer('cadre = new Cadre();\ncadre.définirLargeur(300);\nx = 1;', cadre(5, 6, 400, 200))).toEqual({
      code: 'cadre = new Cadre();\ncadre.définirPosition(5, 6);\ncadre.définirLargeur(400);\ncadre.définirHauteur(200);\nx = 1;', note: 'Remplace la ligne 3 et ajoute les lignes 2 et 4 du programme.',
    })
  })
  test('objet créé par une commande : ajouté à la fin', () => {
    expect(appliquer('x = 1;\n', cadre(5, 6, 400, 200)).code).toBe('x = 1;\ncadre = new Cadre();\ncadre.définirPosition(5, 6);\ncadre.définirLargeur(400);\ncadre.définirHauteur(200);\n')
    expect(appliquer('', chat(1, 2))).toEqual({ code: 'minou = new Personnage("chat");\nminou.définirPosition(1, 2);\n', note: 'Ajoute les lignes 1 et 2 du programme.' })
  })
  test('rien à faire, erreur dans le programme, objet sans nom', () => {
    expect(planifier('minou = new Personnage("chat");\nminou.définirPosition(1,2);', chat(1, 2))).toEqual({ modifications: [], note: 'Déjà dans le programme.' })
    expect(planifier('minou = new (', chat(1, 2)).modifications).toEqual([])
    expect(planifier('', { ...chat(1, 2), nom: null }).modifications).toEqual([])
  })
})

describe('mode construction dans le moteur', () => {
  test('le programme attend, l\'objet est placé, puis le programme repart de là', () => {
    const b = new Banc().lancer('p = new Personnage("chat"); tangara.attendre(1000); p.avancer(50); tangara.écrire("fini");', 300)
    b.demander({ genre: 'construire', actif: true }).passer(5000)
    expect([b.etat, b.messages]).toEqual(['pause', []])
    b.demander({ genre: 'placer', numero: 1, objet: b.scene[0]!.id, x: 200, y: 100, largeur: null, hauteur: null }).passer(50)
    expect(b.scene[0]).toMatchObject({ x: 200, y: 100 })
    b.demander({ genre: 'construire', actif: false }).passer(2000)
    expect(b.scene[0]).toMatchObject({ x: 250, y: 100 })
    expect(b.messages).toEqual(['fini'])
  })
  test('ajouter un cadre ne fait pas avancer le programme, et le cadre reste derrière', () => {
    const b = new Banc().lancer('p = new Texte("a"); tangara.attendre(10); p.avancer(50); tangara.attendre(9999);', 5)
    b.demander({ genre: 'construire', actif: true }).passer(500)
    b.demander({ genre: 'commande', numero: 7, source: 'cadre = new Cadre(); cadre.définirPosition(50, 50); cadre.définirLargeur(540)' }).passer(500)
    expect(b.scene.map((d) => [d.genre, d.x, d.largeur])).toMatchObject([['cadre', 50, 540], ['texte', 0, expect.any(Number)]])
    expect(b.fins[0]).toMatchObject({ numero: 7, erreur: null })
  })
  test('une commande pendant une longue pause ne fait pas sauter le temps', () => {
    const b = new Banc().lancer('tangara.attendre(1000); tangara.écrire("fini");', 100)
    b.demander({ genre: 'pause' }).passer(10)
    b.temps += 60_000
    b.demander({ genre: 'commande', numero: 2, source: 'tangara.écrire("x")' }).passer(100)
    expect(b.messages).toEqual(['x'])
  })
})
