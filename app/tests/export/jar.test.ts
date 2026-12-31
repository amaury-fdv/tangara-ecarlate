import { execFile, execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { crc32, deflateSync } from 'node:zlib'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { jarSansProgramme } from '../../construire-export.mjs'
import { empreinteJava } from '../../src/export/empreinte'
import { Moteur } from '../../src/moteur/moteur'
import type { Annonce } from '../../src/moteur/protocole'
import { arbresPourJar } from '../../src/principal/arbres'
import { imagesPourJar } from '../../src/principal/images'
import { contenuDuJar } from '../../src/principal/jar'
import { videosEnEntrees } from '../../src/principal/videos'
import { programmesPourJar } from '../../src/principal/programmes'
import { sonsPourJar } from '../../src/principal/sons'
import { ecrireWav, lireWav } from '../../src/principal/wav'

const ici = import.meta.dirname
const IMAGES = join(ici, '../../src/ressources/images')
/** Où s'arrête une étoile qui tombe sur une autre, 65 pixels plus à gauche. */
const HAUTEUR_SUR_ETOILE = 185
const lancer = promisify(execFile)
const javaPresent = (() => {
  try {
    execFileSync('java', ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})()

const dossier = mkdtempSync(join(tmpdir(), 'tangara-jar-'))
afterAll(() => rmSync(dossier, { recursive: true, force: true }))
let lecteur: Buffer
beforeAll(async () => void (lecteur = await jarSansProgramme()), 60_000)

/** Deux secondes : une rouge, puis une bleue, avec un son. Ces petites images .png se lisent comme des photos. */
const film = () => {
  const images = [...Array<string>(15).fill('ff0000'), ...Array<string>(15).fill('0000ff')].map((c) => pngUni(c))
  return { nom: 'video.mov', largeur: 320, hauteur: 240, duree: 2000, imagesParSeconde: 15, tailles: images.map((i) => i.length), images: Buffer.concat(images), son: new Uint8Array(ecrireWav({ frequence: 44_100, canaux: 1, mesures: new Int16Array(88_200) })) }
}
/** Une image de 32 sur 24, d'une seule couleur. */
const pngUni = (couleur: string) => {
  const morceau = (nom: string, contenu: Buffer) => {
    const corps = Buffer.concat([Buffer.from(nom, 'latin1'), contenu])
    const [taille, controle] = [Buffer.alloc(4), Buffer.alloc(4)]
    taille.writeUInt32BE(contenu.length)
    controle.writeUInt32BE(crc32(corps))
    return Buffer.concat([taille, corps, controle])
  }
  const entete = Buffer.from([0, 0, 0, 32, 0, 0, 0, 24, 8, 2, 0, 0, 0])
  const ligne = Buffer.from('00' + couleur.repeat(32), 'hex')
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), morceau('IHDR', entete), morceau('IDAT', deflateSync(Buffer.concat(Array<Buffer>(24).fill(ligne)))), morceau('IEND', Buffer.alloc(0))])
}

const exporter = async (nom: string, programme: string, images = dossier) => {
  const chemin = join(dossier, `${nom}.jar`)
  const { textes, entrees } = await programmesPourJar(dossier, programme)
  // Seule la page de Tangara sait préparer une vidéo : ici, elle est faite d'images unies. Voir aussi projecteur.spec.ts.
  if (/Projecteur/.test(programme)) entrees.push(...videosEnEntrees([film()], ['longue.mp4']))
  writeFileSync(chemin, contenuDuJar(lecteur, nom, programme, [...entrees, ...(await imagesPourJar(images, textes)), ...(await sonsPourJar(dossier, textes)), ...(await arbresPourJar(dossier, textes))]))
  return chemin
}

test('lecteur.jar correspond aux sources Java (sinon : node compiler-java.mjs)', () => {
  expect(readFileSync(join(ici, '../../src/export/lecteur.txt'), 'utf8').trim()).toBe(empreinteJava(join(ici, '../../src/export/java/tangara')))
})

describe.skipIf(!javaPresent)('avec Java', () => {
  test('le .jar et Tangara donnent les mêmes résultats', async () => {
    const programmes: string[] = JSON.parse(readFileSync(join(ici, 'programmes.json'), 'utf8'))
    const passer = new Function(`${readFileSync(join(ici, 'passer.js'), 'utf8')}; return passer`)()
    const jar = await exporter('comparer', '')
    const parts = Math.min(4, availableParallelism())
    await Promise.all(
      Array.from({ length: parts }, async (_, k) => {
        const liste = programmes.filter((_, i) => i % parts === k)
        const [entree, sortie] = [join(dossier, `${k}.json`), join(dossier, `${k}.txt`)]
        writeFileSync(entree, JSON.stringify(liste))
        await lancer('java', ['-cp', jar, join(ici, 'Comparer.java'), join(ici, 'passer.js'), entree, sortie])
        const attendu: string[] = passer((h: () => number, a: (x: Annonce) => void) => new Moteur(h, a), liste)
        const obtenu = readFileSync(sortie, 'utf8').split('\n')
        expect(obtenu).toHaveLength(liste.length)
        attendu.forEach((ligne, i) => expect(JSON.parse(obtenu[i]!)).toEqual(JSON.parse(ligne)))
      }),
    )
  }, 120_000)

  /** Le son de la démo, à côté des autres. */
  beforeAll(() => copyFileSync(join(ici, '../../src/ressources/sons/miaou.wav'), join(dossier, 'miaou.wav')))
  const ouvrir = (nom: string, programme: string, x: number, y: number, ...gestes: string[]) => ouvrirAvec([], nom, programme, x, y, ...gestes)
  const ouvrirAvec = async (options: string[], nom: string, programme: string, x: number, y: number, ...gestes: string[]) => {
    const image = process.env.TANGARA_CAPTURES ? join(process.env.TANGARA_CAPTURES, `jar-${nom}.png`) : join(dossier, `${nom}.png`)
    const { stdout, stderr } = await lancer('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dapple.awt.UIElement=true', '-Dtangara.essai=true', ...options, '-cp', await exporter(nom, programme, IMAGES), join(ici, 'Cliquer.java'), String(x), String(y), image, ...gestes])
    if (stderr) console.error(stderr)
    return stdout
  }

  test('la vraie fenêtre montre le programme et répond aux clics', async () => {
    const programme = 'Bouton b = new Bouton("Dire bonjour"); b.définirPosition(200, 100); b.ajouterCommande("tangara.écrire(\\"Élève, bonjour\\")"); Personnage p = new Personnage("chat"); p.définirPosition(100, 200);'
    const stdout = await ouvrir('mon été', programme, 220, 115)
    expect(stdout).toContain('TITRE mon été')
    expect(stdout).toContain('MESSAGES Élève, bonjour')
  }, 60_000)

  test('la fenêtre prend la taille du Cadre, et ne montre que lui', async () => {
    const programme = 'c = new Cadre(); c.définirPosition(100, 150); c.définirLargeur(400); c.définirHauteur(200); petit = new Cadre(); b = new Bouton("Dedans"); b.définirPosition(120, 170); b.ajouterCommande("tangara.écrire(\\"dedans\\")"); d = new Bouton("Dehors"); d.définirPosition(0, 0); p = new Personnage("fille"); p.définirPosition(300, 120);'
    const stdout = await ouvrir('cadre', programme, 40, 30)
    const [largeur, hauteur] = /TAILLE (\d+) (\d+)/.exec(stdout)!.slice(1).map(Number) as [number, number]
    expect(largeur / hauteur).toBeCloseTo(2, 1)
    expect(stdout).toContain('MESSAGES dedans')
  }, 60_000)

  test('clavier, case à remplir, question et figures', async () => {
    const programme = 'r = new Rectangle(20, 20, 120, 80); r.définirCouleur("orange"); c = new Cercle(300, 240, 60); c.définirCouleur("rouge"); t = new Triangle(420, 60, 380, 160, 500, 160); t.définirCouleur("vert"); k = new CommandesClavier(); k.ajouterCommande("droite", "tangara.écrire(\\"droite\\")"); k.ajouterCommandeRepos("é", "tangara.écrire(\\"é relâché\\")"); z = new ZoneSaisie(); z.définirPosition(60, 380); z.ajouterCommande("q.poser()"); q = new Question("Tu es sûr ?"); q.ajouterCommandeOui("tangara.écrire(z.récupérerTexte())"); m = new Minuteur(); m.répéter(false); m.définirDélai(500); m.ajouterCommande("tangara.écrire(\\"minuteur\\")"); m.démarrer();'
    const stdout = await ouvrir('gestes', programme, 600, 20, 'touche:droite', 'touche:é', 'case:Léa', 'reponse:Oui')
    expect(stdout).toContain('MESSAGES minuteur|droite|é relâché|Léa')
  }, 60_000)

  test('images, feuille de dessin, et dessin enregistré puis retrouvé', async () => {
    const programme = 'f = new Image("foret"); f.définirPosition(10, 10); c = new Image("chateau.png"); c.définirPosition(200, 180); c.encadrer(true); c.couleurTransparente("blanc"); e = new Image("etoile.gif"); e.définirTransparence(50); e.définirPosition(20, 300); b = new Bouton("Garder"); b.définirImage("etoile.gif"); b.définirPosition(350, 10); b.ajouterCommande("d.enregistrerDessin(\\"mon dessin.png\\"); g = new Image(\\"mon dessin.png\\"); g.définirPosition(450, 360); tangara.écrire(g.récupérerLargeur())"); d = new Dessin(); d.définirPosition(450, 180); d.définirLargeur(150); d.définirHauteur(150); d.définirCouleur("rouge"); d.définirMode("cercle");'
    // Le programme ne change d'outil qu'entre deux traits : ici, avec le clavier.
    const complet = `${programme} k = new CommandesClavier(); k.ajouterCommande("r", "d.définirMode(\\"remplir\\"); d.définirCouleur(\\"jaune\\")");`
    const stdout = await ouvrir('images', complet, 5, 475, 'trait:460,190 560,290', 'touche:r', 'trait:500,240 500,240', 'clic:400,60')
    expect(stdout).toContain('MESSAGES 150')
    // Lancé à nouveau, il retrouve son dessin.
    expect(await ouvrir('retrouve', 'g = new Image("mon dessin.png"); tangara.écrire(g.récupérerHauteur());', 5, 5)).toContain('MESSAGES 150')
  }, 60_000)

  test('écouter un son, enregistrer sa voix, la garder et la retrouver', async () => {
    writeFileSync(join(dossier, 'Ma note.wav'), ecrireWav({ frequence: 22_050, canaux: 1, mesures: Int16Array.from({ length: 44_100 }, (_, n) => 8000 * Math.sin(n / 8)) }))
    // Muet : ce test ne doit pas faire de bruit.
    const programme = 'm = new Son("ma note"); m.rendreMuet(true); m.écouter(); voix = new Son(); voix.enregistrer(); b = new Bouton("Finir"); b.définirPosition(200, 100); b.ajouterCommande("voix.sauvegarderSon("ma voix"); voix.rendreMuet(true); voix.écouter(); tangara.écrire("gardé")");'
    const stdout = await ouvrir('sons', programme, 220, 115)
    expect(stdout).toContain('MESSAGES gardé')
    const { frequence, mesures } = lireWav(readFileSync(join(dossier, 'ma voix.wav')))!
    expect(mesures.length / frequence).toBeGreaterThan(1)
    expect(Math.max(...mesures.subarray(0, 44_100))).toBeGreaterThan(7000)
    // Sans haut-parleur, le programme marche quand même, mais rien ne se compte.
    if (!process.env.CI) expect(stdout).toContain('SONS 2')
    rmSync(join(dossier, 'Ma note.wav'))
    // L'avance prise par un son est le retard avec lequel on entend un changement de volume.
    expect(Number(/AVANCE (\d+)/.exec(stdout)![1])).toBeLessThan(200)
    // Le fichier voyage maintenant à côté du .jar, et le micro ouvert se voit.
    expect(await ouvrir('micro', 'v = new Son("ma voix.wav"); v.supprimerAvant(100); tangara.écrire("retrouvé"); w = new Son(); w.enregistrer();', 5, 5)).toContain('MESSAGES retrouvé')
  }, 60_000)

  test('fermer le micro d\'un clic, ou en le débranchant, garde ce qu\'il a entendu', async () => {
    const programme = 'v = new Son(); v.enregistrer(); k = new CommandesClavier(); k.ajouterCommande("a", "v.sauvegarderSon(\\"clic\\"); tangara.écrire(\\"gardé\\")");'
    expect(await ouvrir('micro-clic', programme, 5, 5, 'micro:', 'touche:a')).toContain('MESSAGES gardé')
    expect(lireWav(readFileSync(join(dossier, 'clic.wav')))!.mesures.length).toBeGreaterThan(44_100)
    rmSync(join(dossier, 'clic.wav'))
    expect(await ouvrir('micro-perdu', programme, 5, 5, 'debrancher:', 'touche:a')).toContain('MESSAGES Le micro ne répond plus. Ce qui a été enregistré avant est gardé.|gardé')
    rmSync(join(dossier, 'clic.wav'))
  }, 60_000)

  test('photo, pixel et bouton de fichier', async () => {
    const options = join(dossier, 'choix'), choisie = join(options, 'lune $$ $&.png')
    mkdirSync(options, { recursive: true })
    copyFileSync(join(IMAGES, 'soleil.png'), choisie)
    const programme = `r = new Cercle(140, 200, 70); r.définirCouleur("rouge"); z = new ZoneSaisie(); z.définirPosition(60, 40); z.définirTexte("Léa"); d = new BoutonCouleur("jaune"); d.définirPosition(60, 80); p = new Photo(40, 20, 200, 270); d.supprimer(); r.définirCouleur("vert"); c = new Image(p.récupérerImage()); c.définirPosition(360, 20);
      x = new Pixel(p, 100, 180); tangara.écrire(x.récupérerCouleur() + p.contientCouleur("vert")); t = new Image(); t.définirPosition(300, 330); b = new BoutonFichier("Choisir"); b.définirPosition(40, 380); b.ajouterCommande("t.chargerImage(\\"%\\"); tangara.écrire(t.récupérerLargeur())");
      f = new Dessin(); f.définirPosition(450, 330); f.définirLargeur(60); f.définirHauteur(60); k = new CommandesClavier(); k.ajouterCommande("e", "b.enregistrer(); b.supprimerCommandes(); b.ajouterCommande(\\"f.enregistrerDessin(\\"%\\")\\")");`
    const stdout = await ouvrirAvec([`-Dtangara.fichier=${choisie}`], 'photo', programme, 60, 395, 'touche:e', 'clic:60,395')
    expect(stdout).toContain('MESSAGES rougefalse|100')
    // L'image choisie est maintenant celle du dessin : sa largeur est écrite au début du fichier.
    expect(readFileSync(choisie).readUInt32BE(16)).toBe(60)
  }, 60_000)

  test('le bord d\'une ZoneSaisie est aussi net dans une photo qu\'à l\'écran', async () => {
    // Le bord dessiné par Java, comme sous Windows : celui du Mac est une image, que ce défaut ne touche pas.
    const { stdout } = await lancer('java', ['-Dapple.awt.UIElement=true', '-Dswing.defaultlaf=javax.swing.plaf.metal.MetalLookAndFeel', '-cp', await exporter('bord', '', IMAGES), join(ici, 'Bord.java')])
    expect(stdout.trim()).toBe('DIFFERENTS 0')
  }, 60_000)

  test('un arbre voyage dans le .jar, et le programme peut en enregistrer un autre à côté', async () => {
    // Dans un dossier voisin : le .jar ne le trouve pas à côté de lui, seulement dedans.
    mkdirSync(join(dossier, 'Arbres'))
    writeFileSync(join(dossier, 'Arbres/Été.nod'), '{"tangara":"arbre","sorte":"NoeudTexte","noeuds":[{"contenu":"Où ?","fils":[1]},{"contenu":"Ici","fils":[]}]}')
    const programme = 'a = new NoeudTexte(); a.chargerFichier("été"); b = a.récupérerFils(1); tangara.écrire(a.récupérerContenu() + b.récupérerContenu()); b.enregistrerFichier("suite"); c = new NoeudTexte(); c.chargerFichier("suite.nod"); tangara.écrire(c.récupérerContenu()); c.chargerFichier("rien");'
    const stdout = await ouvrir('arbre', programme, 5, 5)
    expect(stdout).toContain('MESSAGES Où ?Ici|Ici|Ligne 1 : il n\'y a pas d\'arbre "rien.nod" dans ton dossier. Arbres trouvés : Arbres/Été.nod.')
  }, 60_000)

  test('un projet rangé dans des dossiers : autre programme, image, et dessin enregistré', async () => {
    mkdirSync(join(dossier, 'Niveaux/Dessins'), { recursive: true })
    writeFileSync(join(dossier, 'Niveaux/un.tgr'), 'd = new Dessin(); d.enregistrerDessin("Mes images/moi"); i = new Image("Mes images\\\\moi.png"); tangara.écrire(i.récupérerLargeur() > 0); tangara.chargerProgramme("deux");')
    writeFileSync(join(dossier, 'Niveaux/deux.tgr'), 'tangara.écrire("deux " + nom);')
    const stdout = await ouvrir('projet', 'nom = "Zoé"; tangara.chargerProgramme("niveaux/un.tgr"); tangara.écrire("fin");', 5, 5)
    expect(stdout).toContain('MESSAGES true|deux Zoé|fin')
    expect(existsSync(join(dossier, 'Niveaux/Mes images/moi.png'))).toBe(true)
  }, 60_000)

  test('tangara.quitter ferme le programme exporté', async () => {
    // Sans quitter, la fenêtre resterait ouverte et le test dépasserait son temps.
    await lancer('java', ['-Dapple.awt.UIElement=true', '-jar', await exporter('quitter', 'tangara.attendre(200); tangara.quitter();')])
  }, 60_000)

  test('une Fenêtre s\'ouvre avec son programme, ses clics, ses touches et ses questions, puis se ferme', async () => {
    // Son image ne vient que si le texte de cet autre programme est lu à l'export.
    writeFileSync(join(dossier, 'Été.tgr'), 'fond = new Image("foret"); b = new Bouton("Dedans"); b.définirPosition(200, 100); b.ajouterCommande("q.poser()"); q = new Question("Encore ?"); q.ajouterCommandeOui("tangara.écrire(\\"oui\\")"); k = new CommandesClavier(); k.ajouterCommande("a", "tangara.écrire(\\"touche\\")"); tangara.écrire(fond.récupérerLargeur());')
    const programme = 'p = new Personnage("chat"); f = new Fenêtre("été"); g = new Fenêtre(); g.exécuterCommande("c = new Cadre()"); g.exécuterCommande("tangara.définirTitre(\\"Petite\\")"); h = new Bouton("Fermer"); h.définirPosition(300, 100); h.ajouterCommande("g.supprimer()");'
    const image = join(process.env.TANGARA_CAPTURES ?? dossier, 'jar-fenetre.png')
    const stdout = await ouvrir('fenetres', programme, 5, 475, 'fenetres:1', 'touche:a', 'clic:310,110', 'fenetres:2', `photo:${image}`, 'dans:Été:touche:a', 'dans:Été:clic:210,110', 'reponse:Oui', 'fermer:Été', 'fenetres:3', 'touche:a')
    const [, a, b, c] = [0, 1, 2, 3].map((n) => new RegExp(`FENETRES ${n}(.*)`).exec(stdout)?.[1]?.trim())
    const tailles = Object.fromEntries(a!.split(' ').map((t) => t.split('='))) as Record<string, string>
    const [large, petite] = [tailles['Été'], tailles.Petite].map((t) => Number(t!.split('x')[0]))
    expect(large! / petite!).toBeCloseTo(640 / 300, 1)
    expect(b).toMatch(/^Été=\d+x\d+$/)
    expect(c).toBe('')
    const [largeurImage, ...suite] = /MESSAGES (.*)/.exec(stdout)![1]!.split('|')
    expect(Number(largeurImage)).toBeGreaterThan(100)
    expect(suite).toEqual(['touche', 'oui'])
  }, 60_000)
  test('un projecteur montre sa vidéo, avec son bruit, et l\'objet Photo la voit', async () => {
    const voir = 'p = new Photo(0, 0, 300, 200); x = new Pixel(p, 150, 100); y = new Pixel(p, 5, 100); tangara.écrire(x.récupérerCouleur() + y.récupérerCouleur());'
    const programme = `f = new Projecteur("video"); f.démarrer(); tangara.attendre(300); ${voir} tangara.attendre(1200); ${voir} f.arrêter(); f.définirVitesse(-1); f.démarrer(); tangara.attendre(1000); ${voir} f.boucler(true); f.définirVitesse(1); g = new Projecteur(); g.chargerVidéo("longue");`
    const stdout = await ouvrir('projecteur', programme, 5, 475, 'touche:a', 'touche:a', 'touche:a', 'touche:a')
    const [un, deux, trois, quatre] = /MESSAGES (.*)/.exec(stdout)![1]!.split('|')
    expect([un, deux, trois]).toEqual(['rougenoir', 'bleunoir', 'rougenoir'])
    expect(quatre).toContain('la vidéo "longue" est trop longue pour un programme exporté')
    expect(Number(/SONS (\d+)/.exec(stdout)![1])).toBeGreaterThanOrEqual(2)
  }, 60_000)
  test('un long message se lit en entier, et un message répété ne s\'écrit qu\'une fois', async () => {
    const programme = 'for (i = 0; i < 23; i++) { tangara.écrire("La plus grande vitesse est 100."); } s = new Son("ce son porte un nom vraiment très long, bien plus long que la largeur de la petite fenêtre, et il continue encore un peu.wav");'
    expect(await ouvrir('long', programme, 5, 5)).toMatch(/MESSAGES La plus grande vitesse est 100\. {2}\(23 fois\)\|/)
  }, 60_000)

  test('un son relancé très vite se joue à chaque fois', async () => {
    const programme = 'm = new Son("miaou.wav"); m.rendreMuet(true); for (i = 0; i < 30; i++) { m.arrêter(); m.écouter(); tangara.attendre(40); } tangara.écrire("fini");'
    const stdout = await ouvrir('rapide', programme, 5, 5)
    expect(stdout).toContain('MESSAGES fini')
    if (process.env.CI) return
    expect(Number(/SONS (\d+)/.exec(stdout)![1])).toBeGreaterThan(25)
    // Le haut-parleur reste ouvert d'un son à l'autre : l'ouvrir prendrait plus de temps que n'en dure le bruit.
    expect(Number(/OUVERTS (\d+)/.exec(stdout)![1])).toBeLessThan(5)
  }, 60_000)

  test('la fenêtre d\'une erreur ne retarde pas les messages suivants', async () => {
    const programme = 'b = new Bouton("Essai"); b.définirPosition(200, 100); b.ajouterCommande("x = rien;"); b.ajouterCommande("tangara.écrire(\\"suite\\")"); b.ajouterCommande("tangara.attendre(300); tangara.écrire(\\"fin\\")");'
    expect(await ouvrir('ordre', programme, 220, 115)).toMatch(/MESSAGES .*rien.*\|suite\|fin/)
  }, 60_000)

  test('un tableau, et ses lignes qui défilent avec la molette', async () => {
    const programme = `t = new AffichageTableau(2, 12); t.définirPosition(40, 40); t.définirTitreColonne(1, "Prénom"); t.définirTitreColonne(2, "Points"); for (int i = 1; i <= 12; i++) { t.définirTexte(i, 1, "Élève " + i); t.définirTexte(i, 2, i * 3); } t.définirHauteur(150);
      g = new AffichageTableau(2, 2); g.définirPosition(300, 40); g.définirTailleTexte(30); g.définirCouleur("bleu"); g.définirCouleurGrille("rouge"); g.définirTexte(1, 1, "un texte trop long pour sa case"); g.définirLargeur(300); tangara.écrire(t.récupérerLargeur());`
    expect(await ouvrir('tableau', programme, 5, 475, 'molette:60,100,4')).toMatch(/MESSAGES \d+/)
  }, 60_000)

  test('une voiture suit la route, et une balle suit la main', async () => {
    const programme = `r = new Chemin("route.png"); r.définirPosition(40, 70); r.couleurTransparente("blanc"); s = new Chemin("sentier.png"); s.définirPosition(260, 20); v = new Suiveur("voiture.png"); v.définirChemin(r); v.définirPositionCentre(60, 240);
      t = new TémoinCroisement(); v.siCroisement("v.arrêter(); tangara.écrire(t.récupérerNomCheminRencontré())", t); v.monterToujours();
      milo = new Personnage("garçon"); milo.définirPosition(20, 200); b = new AEmporter("balle.png"); b.définirPosition(300, 330); b.surveiller(milo, "mainGauche"); b.définirMessage("pris"); milo.avancer(200); milo.leverBrasGauche(90);`
    const messages = /MESSAGES (.*)/.exec(await ouvrir('suiveur', programme, 5, 475, 'touche:a', 'touche:a', 'touche:a'))![1]!.split('|')
    expect(messages.sort()).toEqual(['pris', 's'])
  }, 60_000)

  test('variateur, liste de couleurs, forme d\'un son et courbe', async () => {
    const programme = `v = new Variateur(); v.définirPosition(20, 20); v.définirOrigine(20, 20); v.afficherOrigine(true); for (i = 0; i <= 100; i += 50) { v.ajouterEtat(i, "curseur-" + i + ".png"); v.ajouterCommande(i, "tangara.écrire(" + i + ")"); }
      b = new BoutonCouleur("rouge"); b.définirPosition(20, 80); r = new Rectangle(20, 140, 170, 60); b.ajouterCommande("r.définirCouleur("%"); tangara.écrire("%")");
      m = new Son("miaou.wav"); a = new AffichageSon(m); a.définirPosition(20, 330); for (i = 0; i < 16; i++) a.zoomer();
      c = new Courbe(); c.définirPosition(300, 20); c.définirLargeur(320); c.définirHauteur(280); c.définirStyle("lignes et points"); for (x = -5; x <= 5; x++) { if (x == 0) c.définirCouleur("bleu"); c.ajouterPoint(x, x * x - 10); }
      k = new CommandesClavier(); k.ajouterCommande("a", "tangara.écrire(a.récupérerPositionCurseur()); m.écouterDepuis(400)");`
    const messages = /MESSAGES (.*)/.exec(await ouvrir('reglages', programme, 95, 40, 'trait:95,40 300,60', 'couleur:orange', 'trait:210,380 211,380', 'touche:a'))![1]!.split('|')
    expect(messages.slice(0, 3)).toEqual(['50', '100', 'orange'])
    // 191 points sur 381 par seconde.
    expect(Number(messages[3])).toBeGreaterThan(490)
    expect(Number(messages[3])).toBeLessThan(510)
  }, 60_000)

  test('objets qui bougent, tombent sur une image à trous et suivent la souris', async () => {
    const programme = `sol = new Bloc("etoile.gif"); sol.définirPosition(100, 250); sol.afficherMasque(true); p = new Promeneur("etoile.gif"); p.définirPosition(165, 20); p.ajouterBloc(sol); p.peutTomber(true);
      s = new Animation("soleil.png"); s.définirPosition(400, 100); s.suivreSouris(true); s.définirEllipseCollision(50, 50, 90, 60); s.afficherZoneCollision(true); t = new Témoin(); s.siClic("tangara.écrire("clic " + t.récupérerCoordonnéeX())", t); s.siArrêtClic("tangara.écrire(s.récupérerCoordonnéeX() + " " + p.récupérerCoordonnéeY())"); s.siArrêtClic("q.poser()"); q = new Question("Tu continues le jeu avec cette étoile, ou tu préfères t'arrêter là ?"); q.ajouterCommandeNon("tangara.écrire("non")");`
    const captures = process.env.TANGARA_CAPTURES ?? dossier
    const stdout = await ouvrir('bouge', programme, 600, 20, 'trait:450,150 480,170 500,180', `photo:${join(captures, 'jar-question.png')}`, 'reponse:Non')
    // Le promeneur s'arrête à la même hauteur que dans Tangara : voir animation.spec.ts.
    expect(stdout).toContain(`MESSAGES clic 450|450 ${HAUTEUR_SUR_ETOILE}|non`)
  }, 60_000)
})
