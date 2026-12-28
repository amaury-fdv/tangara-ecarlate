import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { IMAGES_DEMO } from '../../src/aide/images'
import { decrireChoix } from '../../src/principal/choix'
import { Banc, ecrit, erreur } from './aide'

const ROUGE = 0xff0000
/** Un carré rouge de 10 sur 10, dans un écran blanc. */
const carre = (x: number, y: number) => (x < 10 && y < 10 ? ROUGE : 0xffffff)
const banc = (code: string) => {
  const b = new Banc()
  b.pellicule = carre
  return b.lancer(code, 1000)
}

describe('photo et pixel', () => {
  test('la photo cherche une couleur, et le pixel la lit', () => {
    const b = banc('p = new Photo(5, 6, 20, 30); tangara.écrire(p.contientCouleur("rouge")); tangara.écrire(p.contientCouleur("vert")); a = new Pixel(p, 9, 9); b = new Pixel(p, 10, 9); tangara.écrire(a.récupérerCouleur() + b.récupérerCouleur());')
    expect(b.erreurs).toEqual([])
    expect(b.messages).toEqual(['true', 'false', 'rougeblanc'])
    expect(b.photos.map((p) => p.zone)).toEqual([{ x: 5, y: 6, largeur: 20, hauteur: 30 }])
  })
  test('elle photographie ce qui est à l\'écran à cet instant', () => {
    const b = banc('r = new Cercle(100, 100, 50); r.définirCouleur("rouge"); p = new Photo(0, 0, 200, 200); r.définirCouleur("vert"); p.capturer(0, 0, 10, 10);')
    expect(b.photos.map((p) => JSON.stringify(p.scene).includes('#ff0000'))).toEqual([true, false])
  })
  test('elle se montre dans une image, et ne se garde qu\'une fois', () => {
    const b = banc('p = new Photo(0, 0, 20, 30); i = new Image(p.récupérerImage()); j = new Animation(p.récupérerImage()); tangara.écrire(i.récupérerHauteur());')
    expect([b.erreurs, b.messages, b.gardees.length]).toEqual([[], ['30'], 1])
  })
  test('les erreurs disent quoi faire', () => {
    expect(erreur('p = new Photo(); p.contientCouleur("rouge");').titre).toBe('cette photo est vide')
    expect(erreur('p = new Photo(0, 0, 20, 20); x = new Pixel(p, 20, 0);').titre).toBe('le point 20, 0 n\'est pas dans la photo')
    expect(erreur('p = new Photo(0, 0, 9000, 20);').titre).toBe('une photo ne peut pas mesurer 9000 sur 20')
    expect(erreur('x = new Pixel("photo", 1, 1);').titre).toBe('un pixel se lit dans un objet Photo')
  })
  test('une photo ratée ne bloque pas le programme', () => {
    const b = new Banc()
    b.pellicule = null
    b.lancer('p = new Photo(0, 0, 20, 20); tangara.écrire("suite");', 1000)
    expect([b.messages.at(-1), b.etat]).toEqual(['suite', 'repos'])
  })
  test('un pixel garde ses propres valeurs', () => {
    expect(ecrit('x = new Pixel(); x.définirCouleur("rouge"); x.définirCoordonnées(3, 4); tangara.écrire(x.récupérerCouleur() + x.récupérerCoordonnéeX() + x.récupérerCoordonnéeY());')).toEqual(['rouge34'])
  })
})

describe('bouton de fichier', () => {
  const soleil = IMAGES_DEMO.find((i) => i.nom === 'soleil.png')!
  const cliquer = (b: Banc) => b.demander({ genre: 'clic', objet: b.scene.find((d) => d.genre === 'bouton')!.id }).passer(500)
  const code = (commande: string, suite = '') => `t = new Image(); f = new Dessin(); b = new BoutonFichier("Choisir"); b.définirPosition(0, 0); b.ajouterCommande("${commande}"); ${suite}`
  test('la commande reçoit le nom du fichier', () => {
    const b = new Banc()
    b.fichier = { nom: 'C:/Mes "images"/lune.png', image: { ...soleil, nom: 'C:/Mes "images"/lune.png' }, son: null, existants: [] }
    cliquer(b.lancer(code('t.chargerImage("%"); tangara.écrire("%" + t.récupérerLargeur())'), 500))
    expect([b.erreurs, b.messages, b.choix]).toEqual([[], ['C:/Mes "images"/lune.png100'], [false]])
  })
  test('un nom avec des « $ » ou un « % » arrive entier', () => {
    for (const nom of ["prix $$ d'été.png", "$& $1 $` 100 %.png"]) {
      const b = new Banc()
      b.fichier = { nom, image: { ...soleil, nom }, son: null, existants: [] }
      cliquer(b.lancer(code('t.chargerImage("%"); tangara.écrire("%" + t.récupérerLargeur())'), 500))
      expect([b.erreurs, b.messages]).toEqual([[], [`${nom}100`]])
    }
  })
  test('annuler ne lance rien, et on peut recommencer', () => {
    const b = new Banc().lancer(code('tangara.écrire("%")', 'b.enregistrer();'), 500)
    cliquer(cliquer(b))
    expect([b.messages, b.choix]).toEqual([[], [true, true]])
  })
  test('décrire le fichier choisi : son nom depuis le programme, ou son chemin entier', async () => {
    const dossier = mkdtempSync(join(tmpdir(), 'tangara-choix-'))
    try {
      for (const nom of ['lune.png', 'Lune.PNG.bak', 'autre.txt']) writeFileSync(join(dossier, nom), 'x')
      expect(await decrireChoix(join(dossier, 'autre.txt'), dossier)).toEqual({ nom: 'autre.txt', image: null, son: null, existants: [] })
      expect((await decrireChoix(join(dossier, 'lune'), join(dossier, 'ailleurs'))).nom).toBe(join(dossier, 'lune').replaceAll('\\', '/'))
      expect((await decrireChoix(join(dossier, 'lune'), dossier)).existants).toEqual(['lune.png'].concat('Lune.PNG.bak').sort())
    } finally {
      rmSync(dossier, { recursive: true, force: true })
    }
  })
})
