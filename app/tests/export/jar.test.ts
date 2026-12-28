import { execFile, execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { availableParallelism, tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { jarSansProgramme } from '../../construire-export.mjs'
import { empreinteJava } from '../../src/export/empreinte'
import { Moteur } from '../../src/moteur/moteur'
import type { Annonce } from '../../src/moteur/protocole'
import { contenuDuJar } from '../../src/principal/jar'

const ici = import.meta.dirname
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

const exporter = (nom: string, programme: string) => {
  const chemin = join(dossier, `${nom}.jar`)
  writeFileSync(chemin, contenuDuJar(lecteur, nom, programme))
  return chemin
}

test('lecteur.jar correspond aux sources Java (sinon : node compiler-java.mjs)', () => {
  expect(readFileSync(join(ici, '../../src/export/lecteur.txt'), 'utf8').trim()).toBe(empreinteJava(join(ici, '../../src/export/java/tangara')))
})

describe.skipIf(!javaPresent)('avec Java', () => {
  test('le .jar et Tangara donnent les mêmes résultats', async () => {
    const programmes: string[] = JSON.parse(readFileSync(join(ici, 'programmes.json'), 'utf8'))
    const passer = new Function(`${readFileSync(join(ici, 'passer.js'), 'utf8')}; return passer`)()
    const jar = exporter('comparer', '')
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

  const ouvrir = async (nom: string, programme: string, x: number, y: number, ...gestes: string[]) => {
    const image = process.env.TANGARA_CAPTURES ? join(process.env.TANGARA_CAPTURES, `jar-${nom}.png`) : join(dossier, `${nom}.png`)
    const { stdout } = await lancer('java', ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dapple.awt.UIElement=true', '-cp', exporter(nom, programme), join(ici, 'Cliquer.java'), String(x), String(y), image, ...gestes])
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
})
