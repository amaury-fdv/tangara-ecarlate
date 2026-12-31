import { describe, expect, test } from 'vitest'
import { Masque, resumer } from '../../src/objets/masque'
import { chevauche, type Zone } from '../../src/objets/zone'
import { Banc, ecrit, erreur } from './aide'

type Image = Extract<Banc['scene'][number], { genre: 'image' }>
const objet = (b: Banc, nom: string) => b.scene.find((d) => d.nom === nom) as Image
const place = (b: Banc, nom: string) => { const { x, y } = objet(b, nom); return [x, y] }
/** L'étoile fait 100 sur 100, le château 200 sur 160 : voir images.ts. */
const ETOILE = 'e = new Animation("etoile.gif"); e.définirPosition(0, 200);'

describe('Animation', () => {
  test('avance petit à petit jusqu\'au bout, puis s\'arrête', () => {
    const b = new Banc().lancer(`${ETOILE} e.siArrêt("tangara.écrire("arrivé " + e.récupérerCoordonnéeX())"); e.avancer(100);`, 100)
    expect(place(b, 'e')[0]).toBeGreaterThan(0)
    expect(place(b, 'e')[0]).toBeLessThan(100)
    b.passer(1000)
    expect(place(b, 'e')).toEqual([100, 200])
    expect(b.messages).toEqual(['arrivé 100'])
  })
  test('deux déplacements s\'ajoutent, et la vitesse compte', () => {
    expect(place(new Banc().lancer(`${ETOILE} e.avancer(100); e.descendre(50);`, 2000), 'e')).toEqual([100, 250])
    const apres = (vitesse: number) => place(new Banc().lancer(`${ETOILE} e.définirVitesse(${vitesse}); e.avancerToujours();`, 520), 'e')[0]!
    expect(apres(100)).toBeGreaterThan(apres(50) * 1.8)
    expect(apres(1)).toBeLessThan(5)
    expect(apres(0)).toBeGreaterThan(0)
    expect(place(new Banc().lancer(`${ETOILE} e.avancerToujours(); e.définirVitesse(0);`, 520), 'e')).toEqual([0, 200])
  })
  test('arrêter dans la commande d\'une collision laisse l\'objet hors du mur', () => {
    const b = new Banc().lancer(`${ETOILE} mur = new Animation("chateau.png"); mur.définirPosition(300, 160); e.siCollisionAvec(mur, "e.arrêter(); tangara.écrire("aïe")"); e.avancerToujours();`, 4000)
    const { x, largeur } = objet(b, 'e')
    expect(x + largeur).toBeLessThanOrEqual(300)
    expect(x + largeur).toBeGreaterThan(280)
    expect(b.messages).toEqual(['aïe'])
    b.demander({ genre: 'commande', source: 'e.avancerToujours()', numero: 2 }).passer(1000)
    expect(b.messages).toEqual(['aïe', 'aïe'])
  })
  test('sans l\'arrêter, la collision est annoncée une seule fois et l\'objet traverse', () => {
    const b = new Banc().lancer(`${ETOILE} mur = new Animation("chateau.png"); mur.définirPosition(200, 160); e.siCollision("tangara.écrire("aïe")"); mur.siCollision("tangara.écrire("touché")"); e.siHorsEcran("tangara.écrire("sorti")"); e.avancerToujours();`, 6000)
    expect([...b.messages].sort()).toEqual(['aïe', 'sorti', 'touché'])
    expect(place(b, 'e')[0]).toBeGreaterThan(640)
  })
  test('un objet caché ne touche rien, et les zones se choisissent', () => {
    const essai = (code: string) => ecrit(`a = new Animation("chateau.png"); a.définirPosition(100, 100); b = new Animation("etoile.gif"); b.définirPosition(110, 110); l = new Liste(); ${code} a.récupérerObjetsChevauchés(l); tangara.écrire(l.récupérerTaille());`)
    expect(essai('')).toEqual(['1'])
    expect(essai('b.cacher();')).toEqual(['0'])
    expect(essai('a.définirRectangleCollision(150, 0, 20, 20);')).toEqual(['0'])
    expect(essai('a.définirMarges(0, 0, 120, 0);')).toEqual(['0'])
  })
  test('les témoins gardent ce qui s\'est passé', () => {
    const b = new Banc().lancer(`${ETOILE} mur = new Animation("chateau.png"); mur.définirPosition(200, 160);
      tc = new TémoinCollision(); e.siCollision("e.arrêter(); tangara.écrire(tc.récupérerNomObjet() + " touche " + tc.récupérerNomObjetRencontré())", tc);
      td = new TémoinChangementDirection(); e.siChangementDirection("tangara.écrire(td.récupérerDirectionPrécédente() + " puis " + td.récupérerDirection())", td);
      e.avancerToujours();`, 3000)
    expect(b.messages).toEqual(['haut puis droite', 'e touche mur'])
    expect(ecrit('t = new Témoin(); tangara.écrire(t.récupérerCoordonnéeX());')).toEqual(['Ce témoin n\'a encore rien vu de tel.', '0'])
    expect(erreur(`${ETOILE} e.siClic("x = 1", e);`).titre).toBe('la dernière valeur doit être un témoin')
  })
  test('changer d\'image', () => {
    const b = new Banc().lancer(`${ETOILE} t = new TémoinChangementImage(); e.siChangementImage("tangara.écrire(t.récupérerNomImagePrécédente() + " " + t.récupérerNomImage())", t); e.ajouterImage("soleil.png", "jour"); e.afficherImageSuivante(); tangara.attendre(50); e.afficherImageSuivante();`, 500)
    expect(b.messages).toEqual(['etoile.gif jour', 'jour etoile.gif'])
    expect(objet(b, 'e').fichier!.nom).toBe('etoile.gif')
    // Une image qui manque ne fait pas tout arrêter : l'animation a les autres.
    const manque = new Banc().lancer(`${ETOILE} e.ajouterImage("soleil.png", "jour");\ne.afficherImage("jours"); e.supprimerImage("nuit"); e.ajouterImage("zut.png"); tangara.écrire("fini");`)
    expect(manque.messages).toEqual(['fini'])
    expect(manque.journal.filter((m) => m.genre === 'avertissement').map((m) => [m.texte, m.ligne])).toEqual([['Cet objet n\'a pas d\'image "jours".', 2], ['Cet objet n\'a pas d\'image "nuit".', 2], ['Il n\'y a pas d\'image "zut.png" dans ton dossier.', 2]])
    expect(erreur('e = new Animation("etoil.gif");').aide).toContain('etoile.gif')
    expect(ecrit(`${ETOILE} e.ajouterImage("soleil.png"); e.bouclerImages(false); e.afficherImagePrécédente(); tangara.écrire(e.récupérerNomImage());`)).toEqual(['etoile.gif'])
  })
  test('la souris clique et déplace', () => {
    const b = new Banc().lancer(`${ETOILE} e.suivreSouris(true); t = new Témoin(); e.siClic("tangara.écrire("clic " + t.récupérerCoordonnéeX())", t); e.siArrêtClic("tangara.écrire("fini")");`)
    const { id, souris } = objet(b, 'e')
    expect(souris).toBe('prise')
    b.demander({ genre: 'souris', objet: id, etape: 'appui', x: 20, y: 220 }).demander({ genre: 'souris', objet: id, etape: 'glisse', x: 120, y: 240 }).demander({ genre: 'souris', objet: id, etape: 'fin', x: 120, y: 240 }).demander({ genre: 'souris', objet: id, etape: 'glisse', x: 300, y: 300 }).passer(100)
    expect(place(b, 'e')).toEqual([100, 220])
    expect(b.messages).toEqual(['clic 20', 'fini'])
  })
  test('arrêter le programme arrête aussi les objets', () => {
    const b = new Banc().lancer(`${ETOILE} e.avancerToujours();`, 300).demander({ genre: 'arreter' }).passer(50)
    const avant = place(b, 'e')
    expect(place(b.passer(500), 'e')).toEqual(avant)
    expect(b.moteur.avancer()).toBeNull()
  })
  test('annuler et afficher les commandes', () => {
    expect(ecrit(`${ETOILE} e.siArrêt("tangara.écrire("a")"); e.annulerCommandesEvénement("arrêt"); e.avancer(20);`)).toEqual([])
    expect(ecrit(`${ETOILE} e.siArrêt("tangara.écrire("a")"); e.afficherCommandes(true); e.avancer(20);`)).toEqual(['tangara.écrire("a")', 'a'])
    expect(erreur(`${ETOILE} e.annulerCommandesEvénement("clik");`).aide).toContain('"clic"')
  })
})

test('zones qui se touchent', () => {
  const zone = (forme: Zone['forme'], x: number, y: number, largeur: number, hauteur: number): Zone => ({ forme, x, y, largeur, hauteur })
  expect(chevauche(zone('rectangle', 0, 0, 10, 10), zone('rectangle', 10, 0, 10, 10))).toBe(false)
  expect(chevauche(zone('rectangle', 0, 0, 10, 10), zone('rectangle', 9, 9, 10, 10))).toBe(true)
  // Dans le coin du rectangle qui entoure le cercle, mais pas dans le cercle.
  expect(chevauche(zone('ovale', 0, 0, 100, 100), zone('rectangle', 90, 90, 20, 20))).toBe(false)
  expect(chevauche(zone('ovale', 0, 0, 100, 100), zone('rectangle', 80, 80, 20, 20))).toBe(true)
  expect(chevauche(zone('ovale', 0, 0, 100, 100), zone('ovale', 90, 90, 100, 100))).toBe(false)
  expect(chevauche(zone('ovale', 0, 0, 100, 100), zone('ovale', 60, 60, 100, 100))).toBe(true)
  expect(chevauche(zone('ovale', 0, 0, 100, 100), zone('ovale', 45, 45, 4, 4))).toBe(true)
  expect(chevauche(zone('ovale', 45, 45, 4, 4), zone('ovale', 0, 0, 100, 100))).toBe(true)
})

test('masque : résumé puis relu', () => {
  const dessin = ['..##..', '..##..', '######', '......', '#.#.#.']
  const resume = resumer(6, 5, (x, y) => dessin[y]![x] === '#')
  expect(resume).toBe('2,2;=;0;;0,1,1,1,1,1')
  const masque = new Masque(6, 5, resume)
  expect(dessin.map((_, y) => Array.from({ length: 6 }, (_, x) => (masque.plein(x, y) ? '#' : '.')).join(''))).toEqual(dessin)
  expect(masque.plein(-1, 0) || masque.plein(6, 2) || masque.plein(0, 5)).toBe(false)
  expect(new Masque(6, 5, null).plein(3, 3)).toBe(true)
})

describe('Promeneur et Bloc', () => {
  /** Le sol fait 640 sur 100, la marche 200 sur 30, l'étoile 100 sur 100. */
  const SCENE = `sol = new Bloc("sol.png"); sol.définirPosition(0, 380);
    p = new Promeneur("etoile.gif"); p.définirPosition(60, 20); p.ajouterBloc(sol); p.peutTomber(true);`
  const lancer = (code = '', masque: string | null = null, ms = 3000) => {
    const b = new Banc()
    b.masque = masque
    return b.lancer(SCENE + code, ms)
  }
  const pieds = (b: Banc) => objet(b, 'p').y + objet(b, 'p').hauteur

  test('tombe sur le sol, y marche et y saute', () => {
    const b = lancer()
    expect(b.erreurs).toEqual([])
    expect(pieds(b)).toBe(380)
    b.demander({ genre: 'commande', source: 'p.avancer(100)', numero: 2 }).passer(1000)
    expect(place(b, 'p')).toEqual([160, 280])
    b.demander({ genre: 'commande', source: 'p.sauter()', numero: 3 }).passer(200)
    expect(pieds(b)).toBeLessThan(330)
    b.passer(2000)
    expect(pieds(b)).toBe(380)
  })
  test('sans bloc il continue de tomber, et un bloc caché ne porte plus', () => {
    expect(pieds(lancer(' p.supprimerBlocs();'))).toBeGreaterThan(480)
    expect(pieds(lancer(' tangara.attendre(1500); sol.cacher();'))).toBeGreaterThan(480)
  })
  test('un mur arrête, et on peut sauter sur une marche', () => {
    const marche = ' m = new Bloc("marche.png"); m.définirPosition(250, 350); p.ajouterBloc(m); tangara.attendre(1500);'
    const arrete = lancer(`${marche} p.avancerToujours();`, null, 4000)
    expect(objet(arrete, 'p').x + objet(arrete, 'p').largeur).toBe(250)
    const saute = lancer(`${marche} p.avancer(100); tangara.attendre(500); p.sauter(); p.avancer(60);`, null, 5000)
    expect(pieds(saute)).toBe(350)
  })
  test('il passe dans les parties transparentes', () => {
    // Un trou dans tout le sol, sauf les 20 dernières lignes.
    const b = lancer('', `${Array.from({ length: 80 }, () => '').join(';')};0,640${';='.repeat(19)}`)
    expect(pieds(b)).toBe(460)
  })
  test('un petit défaut du sol ne l\'arrête pas', () => {
    // Le sol monte de 2 pixels à partir du milieu.
    const b = lancer(' tangara.attendre(1500); p.avancer(300);', `320,320;=;0,640${';='.repeat(97)}`, 5000)
    expect(place(b, 'p')[0]).toBe(360)
    expect(pieds(b)).toBe(380)
  })
  test('une image lue pour rien ne bloque pas, et ajouterBloc explique ce qu\'il attend', () => {
    expect(erreur('p = new Promeneur(); p.ajouterBloc(p);').titre).toBe('ajouterBloc attend un objet Bloc')
    expect(ecrit('b = new Bloc(); b.siClic("x = 1"); b.supprimer(); tangara.écrire(1);')).toEqual(['1'])
  })
})

describe('Liste', () => {
  const DEUX = 'a = new Personnage("chat"); b = new Personnage("chien"); l = new Liste(); l.ajouter(a); l.ajouter(b);'
  test('lire les objets un par un, même en en retirant', () => {
    expect(ecrit(`${DEUX} while (l.aEncoreDesObjets()) { o = l.récupérerObjetSuivant(); l.retirer(o); tangara.écrire(l.récupérerTaille()); }`)).toEqual(['1', '0'])
    expect(ecrit(`${DEUX} tangara.écrire(l.récupérer(2) == b); tangara.écrire(l.contient(a)); l.retirer(1); tangara.écrire(l.contient(a));`)).toEqual(['true', 'true', 'false'])
    expect(ecrit(`${DEUX} m = new Liste(); tangara.écrire(l.contientUnObjetParmi(m)); m.ajouter(b); tangara.écrire(l.contientUnObjetParmi(m));`)).toEqual(['false', 'true'])
  })
  test('les erreurs s\'expliquent', () => {
    expect(erreur(`${DEUX} l.récupérer(3);`).aide).toBe('Les places vont de 1 à 2.')
    expect(erreur('l = new Liste(); l.ajouter(12);').titre).toBe('une Liste garde seulement des objets et des textes')
    expect(ecrit(`${DEUX} l.ajouter(a);`)).toEqual(['Cet objet est déjà dans la liste.'])
  })
  test('elle garde aussi des textes, même deux fois le même', () => {
    expect(ecrit('l = new Liste(); l.ajouter("12"); l.ajouter("12"); l.ajouter("9"); l.retirer("12"); tangara.écrire(l.récupérerTaille()); tangara.écrire(l.récupérer(1) + l.récupérerObjetSuivant()); tangara.écrire(l.contient("9"));')).toEqual(['2', '1212', 'true'])
    expect(erreur('l = new Liste(); l.ajouter("mur"); a = new Animation("etoile.gif"); a.siCollisionAvec(l, "x = 1");').titre).toBe('seuls les objets Animation, Promeneur et Suiveur peuvent se toucher')
  })
})
