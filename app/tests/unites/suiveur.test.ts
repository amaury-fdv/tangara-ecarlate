import { describe, expect, test } from 'vitest'
import { Banc, ecrit, erreur } from './aide'

/** Une route de 560 sur 340 : un anneau rectangulaire de 8 points d'épaisseur, à 20 points du bord. */
const anneau = (x: number, y: number) => x >= 20 && x < 540 && y >= 20 && y < 320 && !(x >= 28 && x < 532 && y >= 28 && y < 312)
/** Un sentier vertical, au milieu de son image. */
const vertical = (x: number) => x >= 56 && x < 64

const ROUTE = 'route = new Chemin("route.png"); v = new Suiveur("voiture.png"); v.définirChemin(route);'
const banc = (code: string, ms = 0, route: (x: number, y: number) => boolean = anneau) => {
  const b = new Banc()
  b.formes = { 'route.png': route, 'sentier.png': vertical }
  return b.lancer(code, ms)
}
const centre = (b: Banc) => {
  const d = b.scene.find((o) => o.classe === 'Suiveur')!
  return { x: d.x + d.largeur / 2, y: d.y + d.hauteur / 2 }
}

describe('Suiveur', () => {
  test.each([5, 20, 50, 100])('fait le tour de la route, à la vitesse %i', (vitesse) => {
    const b = banc(`${ROUTE} v.définirPositionCentre(24, 100); v.définirVitesse(${vitesse}); v.monterToujours();`)
    const coins = new Set<string>()
    for (let n = 0; n < (vitesse === 5 ? 3000 : 600); n++) {
      const { x, y } = centre(b.passer(50))
      // Jamais loin de la ligne : le pas le plus grand fait 30 points.
      const bord = Math.min(Math.abs(x - 24), Math.abs(x - 536), Math.abs(y - 24), Math.abs(y - 316))
      expect(bord, `${x}, ${y}`).toBeLessThan(vitesse === 100 ? 31 : 16)
      if (n > 5) coins.add(`${x < 280 ? 'gauche' : 'droite'} ${y < 170 ? 'haut' : 'bas'}`)
    }
    expect([...coins].slice(0, 4)).toEqual(['gauche haut', 'droite haut', 'droite bas', 'gauche bas'])
    expect(b.erreurs).toEqual([])
  })
  test('avancer d\'une distance suit le chemin, puis s\'arrête', () => {
    const b = banc(`${ROUTE} v.définirPositionCentre(100, 24); v.siArrêt("tangara.écrire("arrivé")"); tangara.écrire(v.estEnArrêt()); v.avancer(140); tangara.attendre(50); tangara.écrire(v.estEnArrêt()); tangara.attendre(2000); tangara.écrire(v.estEnArrêt());`, 3000)
    expect(b.messages).toEqual(['true', 'false', 'arrivé', 'true'])
    expect(centre(b).x).toBeGreaterThanOrEqual(240)
    expect(centre(b).x).toBeLessThan(256)
  })
  test('il rejoint le chemin au départ, et demiTour le fait revenir', () => {
    const b = banc(`${ROUTE} v.définirPositionCentre(200, 90); v.avancerToujours();`, 200)
    expect(Math.abs(centre(b).y - 24)).toBeLessThan(5)
    for (const vitesse of [10, 50]) {
      const c = banc(`${ROUTE} v.définirPositionCentre(200, 24); v.définirVitesse(${vitesse}); v.avancerToujours(); tangara.attendre(1000); tangara.écrire(v.récupérerCoordonnéeX()); v.demiTour(); tangara.attendre(500); tangara.écrire(v.récupérerCoordonnéeX());`, 2000)
      expect(Number(c.messages[1])).toBeLessThan(Number(c.messages[0]))
    }
  })
  test('au bout du chemin il s\'arrête, et demiTour le fait repartir', () => {
    const ligne = (x: number, y: number) => y >= 20 && y < 28 && x >= 20 && x < 300
    const b = banc(`${ROUTE} v.définirPositionCentre(200, 24); v.siArrêt("n = n + 1; if (n < 3) v.demiTour();"); n = 0; v.avancerToujours();`, 0, ligne)
    const places = Array.from({ length: 130 }, () => centre(b.passer(50)).x)
    // Il s'arrête à moins d'un pas du bout : la ligne va de 20 à 300.
    expect(Math.max(...places)).toBeGreaterThan(285)
    expect(Math.min(...places)).toBeLessThan(35)
    expect(b.messages).toEqual([])
    b.demander({ genre: 'commande', source: 'tangara.écrire(n); tangara.écrire(v.estEnArrêt());', numero: 1 }).passer(50)
    expect(b.messages).toEqual(['3', 'true'])
  })
  test('sa direction change dans les virages', () => {
    const b = banc(`${ROUTE} v.définirPositionCentre(24, 100); v.siChangementDirection("tangara.écrire(v.récupérerDirection())"); v.monterToujours(); tangara.attendre(12000); v.arrêter();`, 13_000)
    const suite = b.messages.filter((m) => !m.includes(' ')).filter((m, n, tous) => m !== tous[n - 1])
    expect(suite.slice(0, 4).join()).toBe('droite,bas,gauche,haut')
  })
  test('un croisement est annoncé une fois à chaque passage, et on peut repartir', () => {
    const b = banc(`${ROUTE} s = new Chemin("sentier.png"); s.définirPosition(200, 0); t = new TémoinCroisement(); v.définirPositionCentre(100, 24); v.siCroisement("v.arrêter(); tangara.écrire(t.récupérerNomCheminRencontré() + " " + (t.récupérerCheminRencontré() == s))", t); v.avancerToujours();`, 3000)
    expect(b.messages).toEqual(['s true'])
    expect(Math.abs(centre(b).x - 260)).toBeLessThan(20)
    b.demander({ genre: 'commande', source: 'v.avancerToujours();', numero: 1 }).passer(1000)
    expect(b.messages).toEqual(['s true'])
    // Il revient par le bas, et recoupe le même sentier.
    b.passer(10_000)
    expect(b.messages).toEqual(['s true', 's true'])
  })
  test('un chemin associé prend la suite, même caché', () => {
    const haut = (x: number, y: number) => y >= 20 && y < 28 && x >= 20 && x < 264
    const b = banc(`${ROUTE} s = new Chemin("sentier.png"); s.définirPosition(200, 20); s.cacher(); route.associerChemin(s); v.définirPositionCentre(100, 24); v.siCroisement("tangara.écrire("croisé")"); v.avancerToujours(); tangara.attendre(4000); tangara.écrire(v.récupérerChemin() == s);`, 4500, haut)
    expect(centre(b).y).toBeGreaterThan(200)
    expect(b.messages.at(-1)).toBe('true')
    expect(b.messages.filter((m) => m === 'croisé').length).toBeLessThanOrEqual(1)
  })
  test('sans chemin, ou loin de tout chemin, le programme continue et l\'élève est prévenu', () => {
    const avertis = (code: string, route = anneau) => banc(code, 500, route).journal.filter((m) => m.genre === 'avertissement').map((m) => m.texte)
    expect(avertis('v = new Suiveur("voiture.png"); v.avancer(10); v.avancerToujours(); tangara.écrire("suite");')).toEqual(['v n\'a pas de chemin, il ne peut pas avancer.'])
    expect(avertis(`${ROUTE} v.avancerToujours();`, () => false)).toEqual(['v ne trouve pas son chemin.'])
    expect(avertis(`${ROUTE} v.avancerToujours(); route.supprimer();`)).toEqual(['v ne trouve pas son chemin.'])
    expect(erreur('v = new Suiveur(); v.définirChemin(v);').titre).toBe('définirChemin attend un objet Chemin')
    expect(erreur('r = new Chemin(); r.associerChemin(r);').titre).toContain('lui-même')
    expect(ecrit('t = new TémoinCroisement(); tangara.écrire(t.récupérerNomCheminRencontré());')).toEqual(['Ce témoin n\'a encore rien vu de tel.', ''])
  })
  test('la souris le tire le long du chemin', () => {
    const b = banc(`${ROUTE} v.définirPositionCentre(100, 24); v.suivreSouris(true);`, 100)
    const { id } = b.scene.find((d) => d.classe === 'Suiveur')!
    b.demander({ genre: 'souris', objet: id, etape: 'appui', x: 100, y: 24 }).demander({ genre: 'souris', objet: id, etape: 'glisse', x: 180, y: 50 }).passer(2000)
    expect(Math.abs(centre(b).x - 180)).toBeLessThan(16)
    expect(Math.abs(centre(b).y - 24)).toBeLessThan(5)
  })
  test('une image d\'une autre taille garde le même centre', () => {
    const b = banc(`${ROUTE} v.définirPositionCentre(100, 24); v.ajouterImage("soleil.png"); v.afficherImage("soleil.png");`, 100)
    expect(centre(b)).toEqual({ x: 100, y: 24 })
  })
})

describe('AEmporter', () => {
  const place = (b: Banc) => {
    const d = b.scene.find((o) => o.classe === 'AEmporter')!
    return [d.x + d.largeur / 2, d.y + d.hauteur / 2] as const
  }
  const MILO = 'milo = new Personnage("garçon"); milo.définirPosition(20, 100); b = new AEmporter("balle.png"); b.définirPosition(300, 250); b.surveiller(milo, "mainGauche"); b.définirMessage("pris");'
  test('suit la main qui le touche, même quand le bras se lève', () => {
    const b = new Banc().lancer(`${MILO} milo.avancer(60);`, 2000)
    expect(b.messages).toEqual([])
    expect(place(b)).toEqual([320, 270])
    b.demander({ genre: 'commande', source: 'milo.avancer(200);', numero: 1 }).passer(3000)
    expect(b.messages).toEqual(['pris'])
    const [x, y] = place(b)
    // La main gauche est à 127, 118 du dessin, qui commence à 47, 42.
    expect(Math.abs(x - (280 + 47 + 127))).toBeLessThan(6)
    expect(Math.abs(y - (100 + 42 + 118))).toBeLessThan(6)
    b.demander({ genre: 'commande', source: 'milo.leverBrasGauche(90);', numero: 2 }).passer(3000)
    expect(place(b)[1]).toBeLessThan(y - 50)
    expect(b.messages).toEqual(['pris'])
  })
  test('un personnage supprimé le lâche', () => {
    const b = new Banc().lancer(`${MILO} milo.avancer(200); tangara.attendre(2000); milo.supprimer(); b.définirPosition(10, 10); tangara.attendre(500);`, 3000)
    expect(place(b)).toEqual([30, 30])
  })
  test('les erreurs s\'expliquent', () => {
    expect(erreur('b = new AEmporter(); b.surveiller(b, "mainDroite");').titre).toBe('surveiller attend un Personnage')
    expect(erreur('m = new Personnage("chat"); b = new AEmporter(); b.surveiller(m, "pied");').aide).toBe('Choisis "mainDroite" ou "mainGauche".')
  })
})
