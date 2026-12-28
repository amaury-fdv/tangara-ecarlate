import { describe, expect, test } from 'vitest'
import { Banc, ecrit, erreur } from './aide'

const touche = (nom: string, appuyee: boolean) => ({ genre: 'touche' as const, touche: nom, appuyee })
const ou = (b: Banc, nom: string) => { const d = b.scene.find((o) => o.nom === nom)!; return [d.x, d.y] }

describe('Minuteur et Hasard', () => {
  test('un minuteur répète ses commandes, puis s\'arrête', () => {
    const b = new Banc().lancer('n = 0; m = new Minuteur(); m.définirDélai(200); m.ajouterCommande("n = n + 1; tangara.écrire(n)"); m.démarrer();', 1050)
    expect(b.messages).toEqual(['1', '2', '3', '4', '5'])
    b.demander({ genre: 'commande', source: 'm.arrêter()', numero: 1 }).passer(1000)
    expect(b.messages).toHaveLength(5)
  })
  test('premier délai, une seule fois, et pas de répétition', () => {
    const b = new Banc().lancer('m = new Minuteur(); m.définirDélai(100); m.définirPremierDélai(500); m.répéter(false); m.ajouterCommande("tangara.écrire(\\"top\\")"); m.démarrer();', 450)
    expect(b.messages).toEqual([])
    expect(b.passer(3000).messages).toEqual(['top'])
  })
  test('tangara.pause, une pause, et effacer l\'écran arrêtent les minuteurs', () => {
    const programme = 'm = new Minuteur(); m.définirDélai(100); m.ajouterCommande("tangara.écrire(1)"); m.démarrer(); '
    expect(new Banc().lancer(`${programme}tangara.pause();`, 1000).messages).toEqual([])
    expect(new Banc().lancer(programme, 250).demander({ genre: 'construire', actif: true }).passer(1000).messages).toHaveLength(2)
    expect(new Banc().lancer(programme, 250).demander({ genre: 'effacerEcran' }).passer(1000).messages).toHaveLength(2)
    expect(new Banc().lancer(programme, 250).demander({ genre: 'arreter' }).passer(1000).messages).toHaveLength(2)
    expect(new Banc().lancer(`${programme}tangara.initialiser();`, 1000).messages).toEqual([])
  })
  test('une commande fausse n\'est signalée qu\'une fois, et un délai nul ne bloque rien', () => {
    const b = new Banc().lancer('m = new Minuteur(); m.définirDélai(0); m.ajouterCommande("rien.avancer(1)"); m.démarrer();', 2000)
    expect(b.messages).toHaveLength(1)
    expect(b.messages[0]).toContain('Dans la commande rien.avancer(1)')
  })
  test('un dé reste entre 1 et ses faces', () => {
    const jets = ecrit('h = new Hasard(); for (i = 0; i < 100; i++) tangara.écrire(h.jeterDé(3));').map(Number)
    expect(new Set(jets)).toEqual(new Set([1, 2, 3]))
    expect(erreur('h = new Hasard(); h.jeterDé(0);').titre).toContain('au moins une face')
  })
  test('le hasard attend entre ses deux bornes', () => {
    const b = new Banc().lancer('h = new Hasard(); h.définirBornes(300, 100); h.ajouterCommande("tangara.écrire(1)"); h.démarrer();', 3000)
    expect(b.messages.length).toBeGreaterThanOrEqual(10)
    expect(b.messages.length).toBeLessThanOrEqual(30)
  })
})

test('Chronomètre', () => {
  const b = new Banc().lancer('c = new Chronomètre(); c.démarrer(); tangara.attendre(61234); c.arrêter(); tangara.écrire(c.récupérerTemps()); tangara.écrire(c.récupérerTexteTemps());', 70000)
  expect(b.messages).toEqual(['61234', '01:01:23'])
  expect(b.scene[0]).toMatchObject({ classe: 'Chronomètre', texte: '01:01:23' })
  b.demander({ genre: 'commande', source: 'c.initialiser(); tangara.écrire(c.récupérerTemps())', numero: 1 }).passer(200)
  expect(b.messages.at(-1)).toBe('0')
})

test('Calculatrice et Position', () => {
  const c = 'c = new Calculatrice(); '
  expect(ecrit(`${c}tangara.écrire(c.arrondir(11.65)); tangara.écrire(c.arrondir(-2.5)); tangara.écrire(c.éleverALaPuissance(2, 8)); tangara.écrire(c.racineCarrée(100)); int x = c.arrondir(3.2) + 1; tangara.écrire(x);`)).toEqual(['12', '-2', '256.0', '10.0', '4'])
  expect(ecrit('p = new Position(8, 9); p.définirCoordonnéeX(5); tangara.écrire(p.récupérerCoordonnéeX() + p.récupérerCoordonnéeY());')).toEqual(['14'])
})

describe('CommandesClavier', () => {
  const jeu = 'r = new Rectangle(0, 0, 10, 10); k = new CommandesClavier(); k.ajouterCommande("droite", "r.avancer(10)"); k.ajouterCommande("Q", "r.descendre(1)"); k.ajouterCommandeRepos("droite", "tangara.écrire(\\"relâchée\\")"); k.ajouterCommandeRepos("tangara.écrire(\\"repos\\")");'
  test('une touche gardée appuyée se répète jusqu\'à ce qu\'on la relâche', () => {
    const b = new Banc().lancer(jeu)
    b.demander(touche('droite', true)).passer(20)
    expect(ou(b, 'r')).toEqual([10, 0])
    b.passer(330)
    expect(ou(b, 'r')).toEqual([40, 0])
    b.demander(touche('q', true)).passer(10).demander(touche('droite', false)).passer(10)
    expect(b.messages).toEqual(['relâchée'])
    b.demander(touche('q', false)).passer(500)
    expect(b.messages).toEqual(['relâchée', 'repos'])
    expect(ou(b, 'r')).toEqual([40, 1])
  })
  test('désactiver, et un mauvais nom de touche', () => {
    const b = new Banc().lancer(`${jeu} k.désactiver();`).demander(touche('droite', true)).passer(500)
    expect(ou(b, 'r')).toEqual([0, 0])
    expect(erreur('k = new CommandesClavier(); k.ajouterCommande("gouche", "x = 1");').aide).toContain('gauche')
  })
})

describe('Question, Information et ZoneSaisie', () => {
  test('le programme attend la réponse, puis exécute les bonnes commandes', () => {
    const b = new Banc()
    b.reponse = null
    b.lancer('q = new Question("Prêt ?"); q.ajouterCommandeOui("tangara.écrire(\\"oui\\")"); q.ajouterCommandeNon("tangara.écrire(\\"non\\")"); q.poser(); tangara.écrire("suite");', 1000)
    expect(b.dialogues).toEqual(['Prêt ?'])
    expect(b.messages).toEqual([])
    expect(b.etat).toBe('encours')
    b.reponse = 1
    b.demander({ genre: 'repondre', dialogue: 999, choix: 0 }).passer(10)
    expect(b.messages).toEqual([])
    b.demander({ genre: 'commande', source: 'x = 1', numero: 3 }).demander({ genre: 'repondre', dialogue: 1, choix: 1 }).passer(100)
    expect(b.messages).toEqual(['non', 'suite'])
    expect(b.etat).toBe('repos')
  })
  test('comme dans l\'ancien Tangara, les commandes de la réponse passent l\'une après l\'autre, avant la suite', () => {
    const b = new Banc().lancer(`q = new Question("?");
      q.ajouterCommandeOui("tangara.attendre(100); tangara.écrire("a")");
      q.ajouterCommandeOui("erreur ici");
      q.ajouterCommandeOui("tangara.écrire("b")");
      for (int i = 1; i <= 2; i++) { q.poser(); tangara.écrire(i); }`, 1000)
    expect(b.messages.filter((m) => m.length === 1)).toEqual(['a', 'b', '1', 'a', 'b', '2'])
    expect(b.erreurs).toEqual([])
  })
  test('une réponse peut poser d\'autres questions, très longtemps', () => {
    const b = new Banc().lancer(`int n = 0;
      q = new Question("?");
      q.ajouterCommandeOui("n = n + 1; if (n < 300) q.poser(); else tangara.écrire(n)");
      q.poser(); tangara.écrire("suite");`, 30_000)
    expect(b.messages).toEqual(['300', 'suite'])
  })
  test('arrêter ferme la fenêtre, et une fenêtre vide s\'explique', () => {
    const b = new Banc()
    b.reponse = null
    b.lancer('m = new Information("a"); m.montrer(); tangara.écrire("suite");', 100).demander({ genre: 'arreter' }).passer(100)
    expect(b.etat).toBe('repos')
    expect(b.messages).toEqual(['Programme arrêté.'])
    expect(erreur('m = new Information(); m.montrer();').titre).toBe('il n\'y a rien à afficher')
  })
  test('écrire dans une case puis valider', () => {
    const b = new Banc().lancer('z = new ZoneSaisie(); z.ajouterCommande("tangara.écrire(z.récupérerTexte())"); z.définirTexte("Tom");')
    const { id: objet, ...case_ } = b.scene[0]!
    expect(case_).toMatchObject({ genre: 'saisie', texte: 'Tom', version: 1 })
    b.demander({ genre: 'saisie', objet, texte: 'Léa', valide: false }).passer(20)
    expect(b.messages).toEqual([])
    b.demander({ genre: 'saisie', objet, texte: 'Léa', valide: true }).passer(20)
    expect(b.messages).toEqual(['Léa'])
  })
})

test('figures : place, taille et coins', () => {
  const forme = (code: string) => new Banc().lancer(`f = ${code}`).scene[0]!
  expect(forme('new Cercle(200, 240, 80);')).toMatchObject({ x: 120, y: 160, largeur: 161, hauteur: 161, coins: null })
  expect(forme('new Cercle(200, 240, 80); f.définirRayon(10); f.définirPositionCentre(50, 50);')).toMatchObject({ x: 40, y: 40, largeur: 21 })
  expect(forme('new Rectangle(300, 240, 100, 120); f.définirCouleur("orange");')).toMatchObject({ x: 100, y: 120, largeur: 201, hauteur: 121, couleur: '#ffc800' })
  expect(forme('new Triangle(320, 60, 160, 220, 480, 220);')).toMatchObject({ x: 160, y: 60, coins: [[0.5, 0], [0, 1], [1, 1]] })
  expect(forme('new Triangle(5, 5, 5, 5, 5, 5);')).toMatchObject({ x: 5, y: 5, largeur: 1, coins: [[0, 0], [0, 0], [0, 0]] })
})
