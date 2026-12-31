import { promises as fs, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { IMAGES_DEMO } from '../../src/aide/images'
import { nomDeVariable } from '../../src/interface/application'
import { chercherImage } from '../../src/objets/images'
import type { Monde } from '../../src/objets/monde'
import { enregistrerImage, imagesDuDossier, imagesPourJar, mesurerImage, photoEntiere } from '../../src/principal/images'
import { Banc, erreur } from './aide'

const fournie = (nom: string) => join(import.meta.dirname, '../../src/ressources/images', nom)

describe('objet Image', () => {
  test('prend la taille de l\'image, trouve le nom sans sa fin, sans majuscules, ou avec un vieux chemin', () => {
    for (const nom of ['chateau.png', 'chateau', 'CHATEAU.PNG', 'C:\\\\\\\\Eleves\\\\\\\\chateau.png', 'Images/chateau.png']) {
      expect(new Banc().lancer(`i = new Image("${nom}");`).scene[0], nom).toMatchObject({ genre: 'image', largeur: 240, hauteur: 230, fichier: { nom: 'chateau.png' } })
    }
  })
  test('une image absente est expliquée, et ne laisse rien à l\'écran', () => {
    expect(erreur('i = new Image("chatau.png");')).toMatchObject({ titre: 'il n\'y a pas d\'image "chatau.png" dans ton dossier', aide: 'Tu voulais peut-être écrire "chateau.png".' })
    expect(erreur('i = new Image("a.webp");').aide).toContain('.png')
    expect(new Banc().lancer('i = new Image("rien");').scene).toEqual([])
    const vide = new Banc().demander({ genre: 'images', numero: 0, images: [] }).lancer('i = new Image("a.png");')
    expect(vide.erreurs[0]!.aide).toContain('même dossier')
  })
  test('le programme attend la liste des images de son dossier', () => {
    const b = new Banc()
    b.demander({ genre: 'executer', source: 'i = new Image("neuve"); tangara.écrire(i.récupérerLargeur());', numero: 5, images: 5 }).passer(500)
    expect([b.messages, b.etat]).toEqual([[], 'encours'])
    b.demander({ genre: 'images', numero: 5, images: [{ nom: 'neuve.png', source: 's', largeur: 12, hauteur: 3 }] })
    // Une réponse en retard ne remplace pas la plus récente.
    b.demander({ genre: 'images', numero: 4, images: [] }).passer(50)
    expect([b.messages, b.etat]).toEqual([['12'], 'repos'])
  })
})

describe('objet Dessin', () => {
  const feuille = (code: string) => {
    const b = new Banc().lancer(`d = new Dessin(); ${code}`)
    const objet = b.scene[0]!.id
    const tracer = (points: string) => b.demander({ genre: 'tracer', objet, points }).passer(20)
    const commande = (source: string) => b.demander({ genre: 'commande', source, numero: 1 }).passer(200)
    const gestes = () => (b.scene[0] as { gestes: string[] }).gestes
    return { b, tracer, commande, gestes }
  }
  test('garde les gestes avec leur outil et leur couleur, et refuse le reste', () => {
    const { tracer, commande, gestes } = feuille('d.définirCouleur("rouge");')
    tracer('1,2 3,4')
    commande('d.définirMode("cercle")')
    tracer('-5,0 9,9')
    for (const faux of ['', '1', '1,2 ', 'a,b', '1,2|image']) tracer(faux)
    expect(gestes()).toEqual(['crayon|#ff0000|1,2 3,4', 'cercle|#ff0000|-5,0 9,9'])
  })
  test('annuler cinq actions, pas plus, puis les remettre', () => {
    const { b, tracer, commande, gestes } = feuille('')
    for (let n = 0; n < 7; n++) tracer(`${n},0`)
    for (let n = 0; n < 6; n++) commande('d.annulerAction()')
    expect(gestes()).toEqual(['crayon|#000000|0,0', 'crayon|#000000|1,0'])
    expect(b.messages).toEqual(['Il n\'y a plus d\'action à annuler.'])
    commande('d.rétablirAction()')
    expect(gestes()).toHaveLength(3)
    tracer('9,9')
    commande('d.rétablirAction()')
    expect(gestes()).toHaveLength(4)
  })
  test('effacer s\'annule, et les gestes cachés pour toujours sont oubliés', () => {
    const { tracer, commande, gestes } = feuille('')
    tracer('1,1')
    commande('d.effacer()')
    commande('d.annulerAction()')
    expect(gestes()).toEqual(['crayon|#000000|1,1'])
    for (let n = 0; n < 50; n++) commande('d.effacer()')
    expect(gestes().length).toBeLessThan(8)
  })
  test('enregistrer attend, demande avant de remplacer, et l\'image sert aussitôt', () => {
    const b = new Banc().lancer('d = new Dessin(); d.enregistrerDessin("a"); i = new Image("a.png"); d.enregistrerDessin("a.png"); tangara.écrire("fini");', 200)
    expect(b.ecrits.map((e) => e.nom)).toEqual(['a.png', 'a.png'])
    expect(b.dialogues).toEqual(['L\'image a.png existe déjà. La remplacer ?'])
    expect(b.messages).toEqual(['fini'])
    const non = new Banc()
    non.reponse = 1
    expect(non.lancer('d = new Dessin(); d.enregistrerDessin("chateau.png"); tangara.écrire("fini");', 200).ecrits).toEqual([])
    expect(non.messages).toEqual(['fini'])
    expect(erreur('d = new Dessin(); d.enregistrerDessin("a:b.png");').titre).toContain('ne peut pas être un nom')
    expect(erreur('d = new Dessin(); d.enregistrerDessin("a.gif");').aide).toContain('.png')
  })
})

test('un bouton grandit pour montrer son image', () => {
  expect(new Banc().lancer('b = new Bouton(""); b.définirImage("etoile.gif");').scene[0]).toMatchObject({ largeur: 118, hauteur: 118, image: { nom: 'etoile.gif' } })
})

describe('fichiers d\'images', () => {
  let dossier: string
  beforeEach(async () => void (dossier = await fs.mkdtemp(join(tmpdir(), 'tangara-'))))
  afterEach(() => fs.rm(dossier, { recursive: true, force: true }))

  test('les tailles des images des démos sont justes', () => {
    for (const { nom, largeur, hauteur, source } of IMAGES_DEMO) {
      expect(mesurerImage(readFileSync(fournie(nom))), nom).toMatchObject({ largeur, hauteur })
      expect(source).toBeTruthy()
    }
  })
  test('photo de téléphone tournée, BMP, et fichiers abîmés', () => {
    const photo = readFileSync(fournie('foret.jpg'))
    const exif = Buffer.from('ffe1002245786966000049492a0008000000010012010300010000000600000000000000', 'hex')
    expect(mesurerImage(Buffer.concat([photo.subarray(0, 2), exif, photo.subarray(2)]))).toEqual({ largeur: 240, hauteur: 320, orientation: 6 })
    const bmp = Buffer.alloc(30)
    bmp.write('BM')
    bmp.writeInt32LE(7, 18)
    bmp.writeInt32LE(-9, 22)
    expect(mesurerImage(bmp)).toMatchObject({ largeur: 7, hauteur: 9 })
    for (const faux of [Buffer.alloc(0), Buffer.from('bonjour'), photo.subarray(0, 30), Buffer.from('ffd8ffe00000', 'hex')]) expect(mesurerImage(faux)).toBeNull()
  })
  test('une image fausse ou coupée est nommée comme telle, aussi dans le .jar', async () => {
    const entiere = readFileSync(fournie('soleil.png'))
    await fs.writeFile(join(dossier, 'faux.png'), 'texte')
    await fs.writeFile(join(dossier, 'vide.png'), '')
    await fs.writeFile(join(dossier, 'coupee.png'), entiere.subarray(0, entiere.length / 2))
    await fs.writeFile(join(dossier, 'bonne.png'), Buffer.concat([entiere, Buffer.from('suite')]))
    const images = await imagesDuDossier(dossier)
    expect(images.filter((i) => i.abimee).map((i) => i.nom).sort()).toEqual(['coupee.png', 'faux.png', 'vide.png'])
    const [liste, ...fichiers] = await imagesPourJar(dossier, 'i = new Image("faux");')
    expect(fichiers).toHaveLength(1)
    expect(JSON.parse(liste!.contenu.toString()).filter((i: { abimee?: true }) => i.abimee)).toHaveLength(3)
    const monde = { images, imagesEnPlus: new Map() } as unknown as Monde
    expect(() => chercherImage(monde, 'coupee')).toThrow('l\'image "coupee.png" est abîmée')
  })
  test('une photo coupée s\'affiche, et la console le dit', async () => {
    const entiere = readFileSync(fournie('foret.jpg'))
    // Une petite copie au début, des informations à la fin : elle est entière.
    const copie = Buffer.concat([Buffer.from('ffe1000affd8ffd90000', 'hex'), Buffer.alloc(2)])
    const bavarde = Buffer.concat([entiere.subarray(0, 2), copie, entiere.subarray(2), Buffer.alloc(5000, 7)])
    expect([entiere, bavarde, entiere.subarray(0, 4000), bavarde.subarray(0, 4000)].map(photoEntiere)).toEqual([true, true, false, false])
    await fs.writeFile(join(dossier, 'bavarde.jpg'), bavarde)
    await fs.writeFile(join(dossier, 'coupee.jpg'), entiere.subarray(0, entiere.length / 2))
    const images = await imagesDuDossier(dossier)
    expect(images.map((i) => [i.nom, i.coupee, i.abimee])).toEqual([['bavarde.jpg', undefined, undefined], ['coupee.jpg', true, undefined]])
    const [liste] = await imagesPourJar(dossier, '')
    expect(JSON.parse(liste!.contenu.toString()).map((i: { coupee?: true }) => i.coupee)).toEqual([undefined, true])
    const dits: string[] = []
    const monde = { images, imagesEnPlus: new Map(), avertir: (texte: string) => dits.push(texte) } as unknown as Monde
    expect(chercherImage(monde, 'coupee').largeur).toBe(320)
    expect(dits).toEqual(['Il manque la fin de l\'image "coupee.jpg".'])
  })
  test('le dossier du programme, et les dossiers qu\'il contient', async () => {
    await fs.mkdir(join(dossier, 'Images/Vieux'), { recursive: true })
    await fs.copyFile(fournie('etoile.gif'), join(dossier, 'étoile.GIF'))
    await fs.copyFile(fournie('soleil.png'), join(dossier, 'Images/soleil.png'))
    await fs.copyFile(fournie('soleil.png'), join(dossier, 'Images/Vieux/caché.png'))
    expect((await imagesDuDossier(dossier)).map((i) => i.nom.normalize())).toEqual(['étoile.GIF', 'Images/soleil.png', 'Images/Vieux/caché.png'])
    expect(await imagesDuDossier(join(dossier, 'absent'))).toEqual([])
    const [liste, ...images] = await imagesPourJar(dossier, 'i = new Image("SOLEIL");')
    expect(JSON.parse(liste!.contenu.toString()).map((i: { nom: string; source: string }) => [i.nom.normalize(), i.source])).toEqual([['Images/soleil.png', 'images/0.png'], ['étoile.GIF', 'images/1.gif'], ['Images/Vieux/caché.png', 'images/2.png']])
    expect(images).toHaveLength(3)
  })
  test('enregistrer une image vérifie son nom et son contenu', async () => {
    const adresse = `data:image/png;base64,${readFileSync(fournie('soleil.png')).toString('base64')}`
    expect(await enregistrerImage(dossier, 'a.png', adresse, true)).toMatchObject({ nom: 'a.png', largeur: 100 })
    const autre = `data:image/png;base64,${readFileSync(fournie('chateau.png')).toString('base64')}`
    expect(await enregistrerImage(dossier, 'a.png', autre, false)).toMatchObject({ largeur: 100 })
    for (const nom of ['../a.png', 'a.exe', '.a.png', 'a:b.png']) await expect(enregistrerImage(dossier, nom, adresse, true), nom).rejects.toThrow()
    await expect(enregistrerImage(dossier, 'b.png', 'data:,bonjour', true)).rejects.toThrow()
    expect(await fs.readdir(dossier)).toEqual(['a.png'])
  })
  test('nom proposé pour une image', () => {
    expect(['Mon château 2.png', '12.png', 'for.gif', 'Balle.jpg'].map((n) => nomDeVariable(n, ''))).toEqual(['monChâteau2', 'image', 'image', 'balle'])
    expect(nomDeVariable('balle.png', 'balle = new Image("balle.png"); balle2 = 1;')).toBe('balle3')
  })
})
