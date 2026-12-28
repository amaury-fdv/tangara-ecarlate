import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import { lireAutreProgramme, programmesPourJar, sansCommentaires } from '../../src/principal/programmes'
import { Banc, ecrit, erreur } from './aide'

const banc = (programmes: Record<string, string> = {}) => {
  const b = new Banc()
  for (const [nom, code] of Object.entries(programmes)) b.programmes.set(nom, code)
  return b
}
const noms = (b: Banc, n = 0) => b.fenetres[n]?.scene.map((d) => d.nom)

describe('Fenêtre', () => {
  test('a son propre écran, et le programme attend que le sien soit fini', () => {
    const b = banc({ 'a.tgr': 'rex = new Personnage("chien"); tangara.attendre(300); tangara.écrire("a"); écran.effacer(); t = new Texte("A");' })
    b.lancer('p = new Personnage("chat"); f = new Fenêtre("a.tgr"); tangara.écrire("fin"); q = new Texte("b");', 100)
    expect([noms(b), b.scene.map((d) => d.nom), b.messages, b.etat]).toEqual([['rex'], ['p'], [], 'encours'])
    b.passer(1000)
    expect([noms(b), b.scene.map((d) => d.nom), b.messages, b.etat]).toEqual([['t'], ['p', 'q'], ['a', 'fin'], 'repos'])
    expect(b.fenetres[0]).toMatchObject({ titre: 'a', x: 0, y: 0, largeur: 640, hauteur: 480, clavier: false })
  })
  test('ses boutons, ses minuteurs et ses touches agissent chez elle', () => {
    const b = banc({ 'a.tgr': 'b = new Bouton("Clic"); b.ajouterCommande("c = new Texte(\\"clic\\")"); m = new Minuteur(); m.définirDélai(200); m.répéter(false); m.ajouterCommande("d = new Texte(\\"minuteur\\")"); m.démarrer(); k = new CommandesClavier(); k.ajouterCommande("a", "e = new Texte(\\"touche\\")"); tangara.définirTitre("Jeu"); cadre = new Cadre(); cadre.définirPosition(20, 30); tangara.écrire(écran.récupérerLargeur());' })
    b.lancer('tangara.définirTitre("Moi"); f = new Fenêtre("a.tgr");', 1000)
    b.demander({ genre: 'clic', objet: b.fenetres[0]!.scene.find((d) => d.nom === 'b')!.id }).passer(100)
    b.demander({ genre: 'touche', touche: 'a', appuyee: true }).demander({ genre: 'touche', touche: 'a', appuyee: false }).passer(100)
    expect(noms(b)!.sort()).toEqual(['b', 'c', 'cadre', 'd'])
    b.demander({ genre: 'touche', touche: 'a', appuyee: true, fenetre: b.fenetres[0]!.id }).demander({ genre: 'touche', touche: 'a', appuyee: false, fenetre: b.fenetres[0]!.id }).passer(100)
    expect(noms(b)).toContain('e')
    expect([b.scene, b.messages]).toEqual([[], ['640']])
    expect(b.fenetres[0]).toMatchObject({ titre: 'Jeu', x: 20, y: 30, largeur: 300, hauteur: 100, clavier: true })
  })
  test('se ferme avec sa croix : tout s\'arrête dedans, le reste continue', () => {
    const b = banc({ 'a.tgr': 's = new Son("miaou.wav"); s.écouter(); while (true) { tangara.attendre(100); tangara.écrire("a"); }' })
    b.lancer('f = new Fenêtre("a.tgr"); tangara.écrire("fin"); f.exécuterCommande("x = new Texte(\\"b\\")"); f.montrer(); f.supprimer(); tangara.écrire("bien");', 250)
    expect([b.messages, b.sons.length]).toEqual([['a', 'a'], 1])
    b.demander({ genre: 'fermerFenetre', fenetre: b.fenetres[0]!.id }).passer(1000)
    expect([b.messages, b.fenetres, b.sons, b.erreurs, b.etat]).toEqual([['a', 'a', 'fin', 'bien'], [], [], [], 'repos'])
    expect(b.journal.filter((m) => m.genre === 'avertissement').map((m) => m.texte)).toEqual(['La fenêtre f est fermée.'])
  })
  test('une question posée dans une fenêtre qui se ferme ne bloque personne', () => {
    const b = banc()
    b.reponse = null
    b.lancer('f = new Fenêtre(); f.exécuterCommande("i = new Information(\\"Lis\\"); i.montrer();"); tangara.écrire("fin");', 300)
    expect([b.dialogues, b.messages]).toEqual([['Lis'], []])
    b.demander({ genre: 'fermerFenetre', fenetre: b.fenetres[0]!.id }).passer(300)
    expect([b.messages, b.etat]).toEqual([['fin'], 'repos'])
  })
  test('un programme peut fermer sa propre fenêtre', () => {
    const b = banc({ 'a.tgr': 'f.supprimer(); tangara.écrire("jamais");' })
    b.lancer('f = new Fenêtre(); f.chargerProgramme("a.tgr"); tangara.écrire("fin");', 500)
    expect([b.messages, b.fenetres, b.erreurs]).toEqual([['fin'], [], []])
  })
  test('le même nom la ramène devant, sans relancer son programme', () => {
    const b = banc({ 'a.tgr': 'tangara.écrire("a");', 'b.tgr': 'tangara.écrire("b");' })
    b.lancer('f = new Fenêtre("a.tgr"); g = new Fenêtre("b.tgr"); b = new Bouton("Ouvrir"); b.ajouterCommande("f = new Fenêtre(\\"a.tgr\\")");', 500)
    expect([b.messages, b.fenetres.map((f) => f.titre)]).toEqual([['a', 'b'], ['a', 'b']])
    b.demander({ genre: 'clic', objet: b.scene[0]!.id }).passer(300)
    expect([b.messages, b.fenetres.map((f) => f.titre)]).toEqual([['a', 'b'], ['b', 'a']])
    b.demander({ genre: 'fenetreDevant', fenetre: b.fenetres[0]!.id }).demander({ genre: 'commande', numero: 2, source: 'f = new Fenêtre("b.tgr")' }).passer(300)
    expect(b.journal.at(-1)!.texte).toBe('La fenêtre f est déjà ouverte : b.tgr n\'est pas lancé.')
    // Une fois fermée, elle se rouvre et son programme repart.
    b.demander({ genre: 'fermerFenetre', fenetre: b.fenetres.find((f) => f.titre === 'a')!.id }).demander({ genre: 'clic', objet: b.scene[0]!.id }).passer(300)
    expect([b.messages, b.fenetres.map((f) => f.titre)]).toEqual([['a', 'b', 'a'], ['b', 'a']])
  })
  test('les erreurs disent dans quel programme elles sont', () => {
    const b = banc({ 'faux.tgr': 'x = 1;\nx.avancer(3);', 'casse.tgr': 'x = 1\ny = 2;' })
    b.lancer('f = new Fenêtre("faux.tgr"); f.chargerProgramme("casse.tgr"); f.exécuterCommande("zut.avancer(1)"); tangara.écrire("fin");', 500)
    expect(b.messages.map((m) => m.slice(0, 32))).toEqual(['Dans faux.tgr, ligne 2 : un nomb', 'Dans casse.tgr, ligne 1 : il man', 'Dans la commande zut.avancer(1) ', 'fin'])
    expect(b.erreurs).toEqual([])
  })
  test('un programme absent ne laisse pas de fenêtre vide', () => {
    expect(erreur('f = new Fenêtre("deux-ami.tgr");')).toMatchObject({ titre: 'il n\'y a pas de programme "deux-ami.tgr" dans ton dossier', aide: 'Tu voulais peut-être écrire "deux-amis.tgr".', ligne: 1 })
    expect(erreur('f = new Fenêtre("chat.png");').titre).toBe('chat.png n\'est pas un programme')
    const b = banc().lancer('f = new Fenêtre("rien");', 100)
    expect(b.fenetres).toEqual([])
  })
  test('un programme qui s\'ouvre lui-même s\'arrête, et recommencer ferme tout', () => {
    const b = banc({ 'moi.tgr': 'f = new Fenêtre("moi.tgr");' }).lancer('f = new Fenêtre("moi.tgr");', 1000)
    expect([b.fenetres.length, b.messages.length]).toEqual([10, 1])
    expect(b.messages[0]).toContain('il y a trop de fenêtres ouvertes')
    b.lancer('tangara.écrire(1);', 100)
    expect(b.fenetres).toEqual([])
    expect(ecrit('f = new Fenêtre(); g = new Fenêtre(); tangara.initialiser(); tangara.écrire("ok");')).toEqual(['ok'])
  })
})

test('programmes du dossier, pour une Fenêtre et pour le .jar', async () => {
  const dossier = await fs.mkdtemp(join(tmpdir(), 'tangara-programmes-'))
  try {
    await fs.mkdir(join(dossier, 'Jeux'))
    await fs.writeFile(join(dossier, 'Été.tgr'), '//<tangara version="1.0" encoding="UTF-8">//\r\nf = new Fenêtre("b");\r\n')
    await fs.writeFile(join(dossier, 'Jeux/b.tgr'), 'i = new Image("lune.png");')
    await fs.writeFile(join(dossier, 'secret.tgr'), 'x = 1;')
    const lu = await lireAutreProgramme(dossier, 'été')
    expect([lu.nom, lu.contenu, lu.noms.length]).toEqual(['Été.tgr', 'f = new Fenêtre("b");\n', 3])
    expect((await lireAutreProgramme(dossier, 'zut')).contenu).toBeNull()
    const pris = async (code: string) => {
      const { textes, entrees } = await programmesPourJar(dossier, code)
      return [JSON.parse(entrees[0]!.contenu.toString()).map((e: { nom: string }) => e.nom).sort(), textes.includes('lune.png')]
    }
    // Celui qu'un autre lance vient aussi, mais pas le reste du dossier.
    expect(await pris('f = new Fenêtre("Été.tgr");')).toEqual([['Jeux/b.tgr', 'Été.tgr'], true])
    expect(await pris('b.ajouterCommande("f = new Fenêtre(\\"secret.tgr\\")");')).toEqual([['secret.tgr'], false])
    expect(await pris('f = new Fenêtre();')).toEqual([[], false])
    expect((await pris('f.chargerProgramme("niveau" + n);'))[0]).toHaveLength(3)
  } finally {
    await fs.rm(dossier, { recursive: true, force: true })
  }
})

test('l\'export ne tient pas compte de ce qui est écrit en commentaire', () => {
  const garde = sansCommentaires('s = new Son("http://a.wav"); // new Son("bruit.wav")\n/* pluie.wav */ b.ajouterCommande("s.chargerSon("vent//x.wav")");')
  for (const nom of ['http://a.wav', 'vent//x.wav']) expect(garde).toContain(nom)
  for (const nom of ['bruit', 'pluie']) expect(garde).not.toContain(nom)
  // Un programme mal écrit garde tout.
  expect(sansCommentaires('/* pluie.wav')).toBe('/* pluie.wav')
})
