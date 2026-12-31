import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { situer, trouver } from '../../src/objets/noms'
import { arbresPourJar, ecrireArbre, lireArbre } from '../../src/principal/arbres'
import { lignesAvec } from '../../src/principal/chercher'
import { decoder, lieuPour, listerFichiers } from '../../src/principal/fichiers'
import { imagesPourJar } from '../../src/principal/images'
import { lireAutreProgramme, programmesPourJar } from '../../src/principal/programmes'
import { Banc, ecrit, erreur } from './aide'

/** Des projets de l'ancien Tangara, faits de plusieurs programmes, et rangés dans des dossiers. */

const banc = (programmes: Record<string, string>) => {
  const b = new Banc()
  for (const [nom, contenu] of Object.entries(programmes)) b.programmes.set(nom, contenu)
  return b
}

test('la première commande d\'un ancien fichier est sur la même ligne que l\'en-tête', () => {
  const lire = (texte: string) => decoder(Buffer.from(texte))
  expect(lire('//<tangara version="1" encoding="UTF-8">//tangara.initialiser();\r\nx = 1;')).toBe('tangara.initialiser();\nx = 1;')
  expect(lire('//<tangara version="1.0" encoding="UTF-8">//\r\nx = 1;')).toBe('x = 1;')
  expect(lire('//<tangara version="1.0" encoding="UTF-8">//\n\nx = 1;')).toBe('\nx = 1;')
})

describe('tangara.chargerProgramme', () => {
  test('lance l\'autre programme ici, puis continue avec ses variables et ses fonctions', () => {
    const b = banc({ 'outils.tgr': 'nom = "Zoé";\nsaluer(qui) { tangara.écrire("Bonjour " + qui); }\ntangara.attendre(300);\ntangara.écrire("prêt");' })
    b.lancer('tangara.écrire("début"); tangara.chargerProgramme("outils.tgr"); saluer(nom);', 1000)
    expect([b.messages, b.erreurs]).toEqual([['début', 'prêt', 'Bonjour Zoé'], []])
  })
  test('depuis un bouton, dans une fonction', () => {
    const b = banc({ 'jeu.tgr': 'tangara.initialiser();\np = new Personnage("chat");\ntangara.écrire("jeu");' })
    b.lancer('lancer(nom) { tangara.chargerProgramme(nom); }\nb = new Bouton("Jouer"); b.ajouterCommande("lancer("jeu.tgr")");')
    b.demander({ genre: 'clic', objet: b.scene[0]!.id }).passer(300)
    expect([b.messages, b.scene.map((d) => d.nom)]).toEqual([['jeu'], ['p']])
  })
  test('une erreur dans l\'autre programme n\'arrête pas celui-ci', () => {
    const b = banc({ 'faux.tgr': 'a = 1;\na.avancer(3);\ntangara.écrire("jamais");', 'casse.tgr': 'x = 1\ny = 2;' })
    b.lancer('tangara.chargerProgramme("faux.tgr"); tangara.chargerProgramme("casse.tgr"); tangara.écrire("fin");', 500)
    expect(b.messages.map((m) => m.slice(0, 27))).toEqual(['Dans faux.tgr, ligne 2 : un', 'Dans casse.tgr, ligne 1 : i', 'fin'])
  })
  test('un programme absent est expliqué', () => {
    expect(erreur('tangara.chargerProgramme("deux-ami");')).toMatchObject({ titre: 'il n\'y a pas de programme "deux-ami" dans ton dossier', aide: 'Tu voulais peut-être écrire "deux-amis.tgr".', ligne: 1 })
  })
  test('un programme qui se lance lui-même finit par s\'arrêter', () => {
    const b = banc({ 'moi.tgr': 'tangara.chargerProgramme("moi.tgr");' }).lancer('tangara.chargerProgramme("moi.tgr"); tangara.écrire("fin");', 1000)
    expect(b.messages).toHaveLength(2)
    expect(b.messages[0]).toContain('se lancent l\'un l\'autre')
    expect(b.messages[1]).toBe('fin')
  })
  test('ses fichiers et les programmes qu\'il lance sont cherchés dans son dossier d\'abord', () => {
    const demandes: string[] = []
    const b = banc({ 'jeux/un.tgr': 'i = new Image("fond.png"); j = new Image("images/lune.png"); tangara.chargerProgramme("deux.tgr");', 'jeux/deux.tgr': 'tangara.écrire("deux");' })
    const { get } = b.programmes
    b.programmes.get = (nom) => (demandes.push(nom), get.call(b.programmes, nom))
    const image = (nom: string, largeur: number) => ({ nom, source: nom, largeur, hauteur: 10 })
    b.demander({ genre: 'images', numero: 0, images: [image('fond.png', 1), image('images/lune.png', 2), image('jeux/fond.png', 3)] })
    b.lancer('tangara.chargerProgramme("jeux/un.tgr"); k = new Image("../fond.png");', 500)
    expect([b.messages, b.erreurs]).toEqual([['deux'], []])
    expect(demandes).toEqual(['jeux/un.tgr', 'jeux/deux.tgr'])
    expect(b.scene.map((d) => d.largeur)).toEqual([3, 2, 1])
    // Le programme suivant repart de son propre dossier.
    b.lancer('i = new Image("fond.png");')
    expect(b.scene.map((d) => d.largeur)).toEqual([1])
  })
})

describe('tangara.initialiser et tangara.quitter', () => {
  test('ce que le programme fait après initialiser reste', () => {
    const b = new Banc().lancer('tangara.initialiser();\nx = 1;\np = new Personnage("chat");\ntangara.écrire(x);\ndire();\ndire() { tangara.écrire("oui"); }', 300)
    expect([b.messages, b.scene.length, b.erreurs]).toEqual([['1', 'oui'], 1, []])
  })
  test('il enlève ce qui existait : objets, variables, minuteurs', () => {
    const b = new Banc().lancer('x = 1; p = new Personnage("chat"); m = new Minuteur(); m.ajouterCommande("tangara.écrire("tic")"); m.définirDélai(100); m.démarrer(); tangara.initialiser(); q = new Personnage("chien"); tangara.attendre(500); tangara.écrire(x);', 1000)
    expect(b.messages).toHaveLength(1)
    expect(b.erreurs[0]!.titre).toBe('x n\'existe pas')
    expect(b.scene.map((d) => d.nom)).toEqual(['q'])
  })
  test('une fonction qui initialise, écrite dans un autre programme, comme une base commune', () => {
    const b = banc({ 'base.tgr': 'commencer(titre) {\ntangara.initialiser();\ntangara.chargerProgramme("base.tgr");\ncadre = new Cadre();\ntangara.écrire(titre);\n}' })
    b.lancer('tangara.chargerProgramme("base.tgr");\ncommencer("Jeu");\njouer();\njouer() { tangara.écrire("on joue"); }', 500)
    expect([b.messages, b.erreurs]).toEqual([['Jeu', 'on joue'], []])
  })
  test('quitter arrête tout de suite', () => {
    const b = new Banc().lancer('tangara.écrire("a"); m = new Minuteur(); m.ajouterCommande("tangara.écrire("tic")"); m.démarrer(); tangara.quitter(); tangara.écrire("b");', 3000)
    expect([b.messages, b.etat]).toEqual([['a', 'Programme arrêté.'], 'repos'])
    expect(b.lancer('tangara.écrire("c");').messages.at(-1)).toBe('c')
  })
})

test('eval calcule ce qui est écrit dans un texte', () => {
  expect(ecrit('a = "12+30"; tangara.écrire(eval(a)); f(t) { z = eval(t); return z * 2; } tangara.écrire(f("4")); eval("k = 7; k++;"); tangara.écrire(k); tangara.écrire(eval("") == null);')).toEqual(['42', '8', '8', 'true'])
  expect(erreur('x = 1;\ny = eval("5+");')).toMatchObject({ ligne: 2 })
  expect(erreur('y = eval(5);').titre).toBe('eval attend un texte entre guillemets')
  // L'élève peut écrire sa propre fonction eval.
  expect(ecrit('eval(x) { return "à moi " + x; } tangara.écrire(eval("1"));')).toEqual(['à moi 1'])
})

test('les guillemets avec # se lisent comme dans l\'ancien Tangara, même juste avant un guillemet', () => {
  expect(ecrit('nom = "do"; tangara.écrire("jouer(son(#"" + nom + "#"))"); // et voilà')).toEqual(['jouer(son("do"))'])
  expect(ecrit('nom = "do"; tangara.écrire("charger(#"" + nom + "#")");')).toEqual(['charger("do")'])
  expect(ecrit('a = "1"; b = "a += #"+#""; tangara.écrire(b);')).toEqual(['a += "+"'])
  // Ici, le # est une lettre comme une autre.
  expect(ecrit('n = 3; tangara.écrire("numéro #" + n); tangara.écrire("#" + n + "#"); tangara.écrire("a#", "b".length() + "#");'.replace('"a#", "b".length() + "#"', '"a#" + "#"'))).toEqual(['numéro #3', '#3#', 'a##'])
})

test('les noms : dossiers, \\ de Windows, .. et chemins d\'un autre ordinateur', () => {
  expect([situer('', 'images\\chat.png'), situer('jeux', 'a.png'), situer('jeux', '../a.png'), situer('', '../a.png'), situer('jeux', './x/../a'), situer('jeux', 'C:\\Jeux\\a.png')]).toEqual(['images/chat.png', 'jeux/a.png', 'a.png', 'a.png', 'jeux/a', 'C:/Jeux/a.png'])
  const noms = ['chat.gif', 'images/chat.png', 'images/fond/ciel.png', 'vieux/ciel.png']
  const chercher = (nom: string) => trouver(noms, (n) => n, nom, ['png', 'gif'])
  expect(['images/chat', 'IMAGES\\Chat.PNG', 'chat', 'chat.gif', 'jeux/images/chat.png', 'C:/Eleve/vieux/ciel.png', 'ciel', 'absent'].map(chercher)).toEqual(['images/chat.png', 'images/chat.png', 'images/chat.png', 'chat.gif', 'images/chat.png', 'vieux/ciel.png', 'images/fond/ciel.png', undefined])
})

describe('un projet rangé dans des dossiers', () => {
  let projet: string
  const ecrire = async (nom: string, contenu: string | Buffer = '') => {
    await fs.mkdir(join(projet, nom, '..'), { recursive: true })
    await fs.writeFile(join(projet, nom), contenu)
  }
  beforeEach(async () => {
    projet = await fs.realpath(await fs.mkdtemp(join(tmpdir(), 'tangara-projet-')))
  })
  afterEach(() => fs.rm(projet, { recursive: true, force: true }))
  const noms = async (dossier: string, fin: string, racine?: string) => (await listerFichiers(join(projet, dossier), [fin], racine)).map((f) => f.nom)

  test('tous les dossiers comptent, le plus proche du programme d\'abord', async () => {
    for (const nom of ['z.tgr', 'jeux/un.tgr', 'jeux/niveaux/deux.tgr', 'a/b/c/d.tgr', '.cache/non.tgr', 'node_modules/non.tgr']) await ecrire(nom)
    expect(await noms('', '.tgr')).toEqual(['z.tgr', 'jeux/un.tgr', 'jeux/niveaux/deux.tgr', 'a/b/c/d.tgr'])
    expect(await noms('jeux', '.tgr', projet)).toEqual(['un.tgr', 'niveaux/deux.tgr', 'z.tgr', 'a/b/c/d.tgr'])
    // Une racine qui ne contient pas le programme ne change rien.
    expect(await noms('jeux', '.tgr', join(projet, 'a'))).toEqual(['un.tgr', 'niveaux/deux.tgr'])
  })
  test('un programme d\'un dossier lit et lance ceux du projet', async () => {
    await ecrire('jeux/un.tgr', 'tangara.chargerProgramme("base/outils"); tangara.chargerProgramme("../menu.tgr");')
    await ecrire('base/outils.tgr', 'tangara.chargerProgramme("plus.tgr");')
    await ecrire('base/plus.tgr', 'i = new Image("lune.png");')
    await ecrire('plus.tgr', 'x = 1;')
    await ecrire('menu.tgr', 'y = 1;')
    const lu = await lireAutreProgramme(join(projet, 'jeux'), 'base\\outils', projet)
    expect([lu.nom, lu.chemin, lu.contenu]).toEqual(['base/outils.tgr', join(projet, 'base/outils.tgr'), 'tangara.chargerProgramme("plus.tgr");'])
    const { textes, entrees } = await programmesPourJar(join(projet, 'jeux'), await fs.readFile(join(projet, 'jeux/un.tgr'), 'utf8'), projet)
    expect(JSON.parse(entrees[0]!.contenu.toString()).map((e: { nom: string }) => e.nom).sort()).toEqual(['base/outils.tgr', 'base/plus.tgr', 'menu.tgr'])
    expect(textes).toContain('lune.png')
  })
  test('écrire dans un dossier : celui du projet s\'il existe, sinon à côté du programme', async () => {
    await ecrire('jeux/un.tgr')
    await ecrire('images/a.png')
    const lieu = (nom: string) => lieuPour(join(projet, 'jeux'), nom, projet)
    expect(await lieu('dessin.png')).toEqual([join(projet, 'jeux'), 'dessin.png'])
    expect(await lieu('images\\dessin.png')).toEqual([join(projet, 'images/'), 'dessin.png'])
    expect(await lieu('neuf/dessin.png')).toEqual([join(projet, 'jeux/neuf/'), 'dessin.png'])
    expect((await ecrireArbre(...(await lieu('neuf/a.nod')), 'un', false)).existe).toBe(false)
    expect((await lireArbre(join(projet, 'jeux'), 'neuf/a.nod', projet)).contenu).toBe('un')
    expect(JSON.parse((await arbresPourJar(join(projet, 'jeux'), 'a.chargerFichier("a")', projet))[0]!.contenu.toString())).toEqual([{ nom: 'neuf/a.nod', source: 'arbres/0.nod' }])
  })
  test('le .jar ne prend, loin du programme, que ce qu\'il nomme', async () => {
    const image = await fs.readFile(join(import.meta.dirname, '../../src/ressources/images/soleil.png'))
    for (const nom of ['jeux/pion.png', 'images/carte1.png', 'autre/photo.png', 'autre/fond.png']) await ecrire(nom, image)
    const pris = async (code: string) => (JSON.parse((await imagesPourJar(join(projet, 'jeux'), code, projet))[0]!.contenu.toString()) as { nom: string }[]).map((i) => i.nom).sort()
    expect(await pris('')).toEqual(['pion.png'])
    expect(await pris('i = new Image("images/carte" + n + ".png"); f = new Image("fond");')).toEqual(['autre/fond.png', 'images/carte1.png', 'pion.png'])
  })
})

test('enregistrer dans un dossier du projet', () => {
  const b = new Banc().lancer('d = new Dessin(); d.enregistrerDessin("images\\\\moi"); i = new Image("images/moi.png");', 300)
  expect([b.ecrits.map((e) => e.nom), b.erreurs]).toEqual([['images/moi.png'], []])
  for (const nom of ['../moi.png', '/moi.png', 'a//moi.png', '.a/moi.png', 'C:/moi.png']) expect(erreur(`d = new Dessin(); d.enregistrerDessin("${nom}");`).titre, nom).toContain('ne peut pas être un nom')
})

test('chercher un mot : accents, majuscules, et place dans la ligne', () => {
  expect(lignesAvec('a = 1;\r\nminou.Écrire("a");\n\n  e\u0301crire;', 'ecrire')).toEqual([{ ligne: 2, debut: 6, fin: 12, texte: 'minou.Écrire("a");' }, { ligne: 4, debut: 0, fin: 0, texte: '  e\u0301crire;' }])
  expect(lignesAvec('a', '')).toEqual([])
  expect(lignesAvec('x\n'.repeat(5000), 'x')).toHaveLength(1000)
})
