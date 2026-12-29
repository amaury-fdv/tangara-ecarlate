import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { creerDossier, creerFichier, decoder, ecrireSession, ecrireSurement, encoder, enregistrerProgramme, explorerDossier, lireProgramme, lireSession, messagePourEleve, nomLibre, renommerProgramme, sessionVide, vraiChemin } from '../../src/principal/fichiers'
import { chercherReglages, REGLAGES, REGLAGES_DEPART, verifierReglages, ZOOMS, zoomVoisin } from '../../src/principal/reglages'

let dossier: string
beforeEach(async () => void (dossier = await fs.mkdtemp(join(tmpdir(), 'tangara-'))))
afterEach(() => fs.rm(dossier, { recursive: true, force: true }))

describe('anciens programmes', () => {
  const entete = (e: string) => `//<tangara version="1.0" encoding="${e}">//\r\n`
  test.each([
    ['UTF-8', Buffer.from(entete('UTF-8') + 'écran.effacer();\r\n')],
    ['ISO-8859-1', Buffer.from(entete('ISO-8859-1') + 'écran.effacer();\r\n', 'latin1')],
    ['MacRoman', Buffer.concat([Buffer.from(entete('MacRoman')), Buffer.from([0x8e]), Buffer.from('cran.effacer();\r')])],
    ['sans en-tête', Buffer.from('écran.effacer();\n')],
    ['sans en-tête, Windows', Buffer.from('écran.effacer();\n', 'latin1')],
    ['annonce fausse', Buffer.from(entete('UTF-8') + 'écran.effacer();\n', 'latin1')],
  ])('%s', (_, octets) => expect(decoder(octets)).toBe('écran.effacer();\n'))
  test('Unicode du Bloc-notes de Windows (UTF-16)', () => {
    const octets = Buffer.from('\ufeff//<tangara version="1.0" encoding="UTF-16">//\r\nécran.effacer();\r\n', 'utf16le')
    expect(decoder(octets)).toBe('écran.effacer();\n')
    expect(decoder(Buffer.from(octets).swap16())).toBe('écran.effacer();\n')
  })
  test('aller-retour', () => {
    for (const texte of ['', 'a', '\n\n', '// 🐦 été\n']) expect(decoder(encoder(texte))).toBe(texte)
  })
})

describe('enregistrement', () => {
  test('ne laisse aucun fichier provisoire, même avec beaucoup d\'écritures en même temps', async () => {
    const chemin = join(dossier, 'jeu.tgr')
    await Promise.all(Array.from({ length: 50 }, (_, n) => enregistrerProgramme(chemin, `n = ${n};`, false)))
    expect(await lireProgramme(chemin)).toBe('n = 49;')
    expect(await fs.readdir(dossier)).toEqual(['jeu.tgr'])
  })
  test('les fins de ligne du fichier restent les mêmes', async () => {
    const chemin = join(dossier, 'jeu.tgr')
    const enregistrer = async (avant: string | Buffer) => {
      await fs.writeFile(chemin, avant)
      await enregistrerProgramme(chemin, 'a;\nb;\n', false)
      return (await fs.readFile(chemin, 'utf8')).replace(/^.*?\n/s, '')
    }
    expect(await enregistrer('//<tangara version="1.0" encoding="UTF-8">//\r\na;\r\n')).toBe('a;\r\nb;\r\n')
    expect(await enregistrer(Buffer.from('\ufeffa;\r\nc;', 'utf16le'))).toBe('a;\r\nb;\r\n')
    expect(await enregistrer('a;\nc;\n')).toBe('a;\nb;\n')
    expect(await enregistrer('')).toBe('a;\nb;\n')
    // Une ligne collée d'ailleurs ne change pas tout le fichier.
    expect(await enregistrer('a;\nb;\nc;\r\n')).toBe('a;\nb;\n')
  })
  // Sous Windows, les droits d'un dossier ne se règlent pas avec chmod.
  test.skipIf(process.platform === 'win32')('un échec garde l\'ancien contenu', async () => {
    const chemin = join(dossier, 'jeu.tgr')
    await enregistrerProgramme(chemin, 'ancien', false)
    await fs.chmod(dossier, 0o500)
    await expect(enregistrerProgramme(chemin, 'nouveau', false)).rejects.toThrow()
    await fs.chmod(dossier, 0o700)
    expect(await lireProgramme(chemin)).toBe('ancien')
  })
  test('créer n\'écrase jamais un programme existant', async () => {
    const chemin = join(dossier, 'jeu.tgr')
    await fs.writeFile(chemin, 'le mien')
    const [a, b] = await Promise.all([enregistrerProgramme(chemin, 'a', true), enregistrerProgramme(chemin, 'b', true)])
    expect(await fs.readFile(chemin, 'utf8')).toBe('le mien')
    expect(new Set([a.nom, b.nom])).toEqual(new Set(['jeu-2.tgr', 'jeu-3.tgr']))
    expect((await fs.readdir(dossier)).sort()).toEqual(['jeu-2.tgr', 'jeu-3.tgr', 'jeu.tgr'])
  })
  test('renommer refuse les noms dangereux ou déjà pris', async () => {
    const chemin = join(dossier, 'jeu.tgr')
    await enregistrerProgramme(chemin, 'x', true)
    await enregistrerProgramme(join(dossier, 'autre.tgr'), 'y', true)
    for (const nom of ['../jeu', 'a/b', 'CON', '', '.cache', 'autre', 'AUTRE.tgr', 'a?']) await expect(renommerProgramme(chemin, nom, true), nom).rejects.toThrow()
    expect((await renommerProgramme(chemin, 'été 2027', true)).nom).toBe('été 2027.tgr')
    expect(await lireProgramme(join(dossier, 'été 2027.tgr'))).toBe('x')
  })
  test('refuse les fichiers qui ne sont pas des programmes', async () => {
    await expect(lireProgramme('/etc/hosts')).rejects.toThrow('programme Tangara')
    await expect(enregistrerProgramme(join(dossier, 'x.txt'), '', true)).rejects.toThrow('programme Tangara')
  })
  test('nom libre en tenant compte des onglets pas encore enregistrés', async () => {
    expect(await nomLibre(dossier, 'sans-titre.tgr', [join(dossier, 'Sans-titre.tgr')])).toBe(join(dossier, 'sans-titre-2.tgr'))
  })
})

describe('explorateur', () => {
  test('montre les dossiers et les programmes, dans l\'ordre, sans le reste', async () => {
    for (const d of ['Exercices 10', 'Exercices 2/Fini', '.cache', 'node_modules/x']) await fs.mkdir(join(dossier, d), { recursive: true })
    for (const f of ['jeu.tgr', 'Énigme.tgr', 'photo.png', '.jeu.tgr.12.tmp', 'Exercices 2/a.TGR', 'Exercices 2/Fini/b.tgr']) await fs.writeFile(join(dossier, f), '')
    await fs.symlink(dossier, join(dossier, 'boucle'), 'junction')
    const racine = await explorerDossier(dossier, [])
    expect(racine.dossiers.map((d) => d.nom)).toEqual(['Exercices 2', 'Exercices 10'])
    expect(racine.fichiers.map((f) => f.nom)).toEqual(['Énigme.tgr', 'jeu.tgr', 'photo.png'])
    expect(racine.dossiers[0]).toMatchObject({ lu: true, fichiers: [{ nom: 'a.TGR', dossier: join(dossier, 'Exercices 2') }], dossiers: [{ nom: 'Fini', fichiers: [{ nom: 'b.tgr' }] }] })
  })
  test('un très grand dossier : seuls les dossiers dépliés sont lus', async () => {
    for (const d of ['a', 'b/c']) await fs.mkdir(join(dossier, d), { recursive: true })
    const racine = await explorerDossier(dossier, [join(dossier, 'b')], 0)
    expect(racine.dossiers.map((d) => [d.nom, d.lu, d.dossiers.length])).toEqual([['a', false, 0], ['b', true, 1]])
  })
  test('un dossier absent est vide', async () => expect(await explorerDossier(join(dossier, 'absent'), [])).toMatchObject({ dossiers: [], fichiers: [] }))
  test('créer refuse les doublons et les noms impossibles sous Windows', async () => {
    expect((await creerFichier(join(dossier, 'pas encore là'), 'jeu')).nom).toBe('jeu.tgr')
    await creerDossier(dossier, 'Jeux')
    await creerFichier(dossier, 'balle.tgr')
    for (const nom of ['BALLE', 'a:b', 'nul', 'x.', '..', '']) await expect(creerFichier(dossier, nom), nom).rejects.toThrow()
    for (const nom of ['jeux', 'a/b', '..']) await expect(creerDossier(dossier, nom), nom).rejects.toThrow()
    expect(await lireProgramme(join(dossier, 'balle.tgr'))).toBe('')
  })
})

test('une session abîmée ne bloque pas le démarrage', async () => {
  const chemin = join(dossier, 'session.json')
  for (const contenu of ['', '{', 'null', '[]', '{"reglages":3,"ouverts":[null,{"chemin":"/etc/passwd"}],"recents":[1]}', '{"reglages":{"taille":9999}}']) {
    await ecrireSurement(chemin, Buffer.from(contenu))
    expect(await lireSession(chemin), contenu).toEqual(sessionVide())
  }
  expect(await lireSession(join(dossier, 'absent.json'))).toEqual(sessionVide())
})

test('réglages : les mots courants les trouvent', () => {
  const cles = (texte: string) => [...chercherReglages(texte)!].map((r) => r.cle)
  for (const [mot, cle] of [
    ['enregistrer', 'enregistrer'], ['Enregistre', 'enregistrer'], ['sauvegarde', 'enregistrer'], ['indenter', 'retraitAuto'], ['tabulation', 'retrait'], ['agrandir', 'taille'], ['zoom', 'taille'], ['zoom', 'zoom'], ['agrandir', 'zoom'], ['colorer', 'theme'],
    ['couleur', 'theme'], ['silence', 'volume'], ['correction', 'fautes'], ['ouvrir', 'rouvrir'], ['heure', 'heures'], ['numéro', 'numeros'], ['compléter', 'aide'], ['demarrer', 'depart'],
  ] as const) expect(cles(mot), mot).toContain(cle)
  expect(chercherReglages('  ')).toBeNull()
  expect(cles('kangourou')).toEqual([])
})

test('le zoom avance d\'un cran, et s\'arrête aux deux bouts', () => {
  expect([zoomVoisin(100, 1), zoomVoisin(100, -1), zoomVoisin(ZOOMS.at(-1)!, 1), zoomVoisin(ZOOMS[0]!, -1)]).toEqual([110, 90, 150, 70])
  expect(ZOOMS).toContain(REGLAGES_DEPART.zoom)
  expect(verifierReglages({ zoom: 0 }).zoom).toBe(100)
})

test('réglages : une valeur abîmée reprend sa valeur d\'origine, les autres restent', () => {
  expect(verifierReglages({ taille: 24, retrait: 5, theme: 'clair', volume: -1, depart: 'jamais', repli: 'oui', numeros: false })).toEqual({ ...REGLAGES_DEPART, taille: 24, theme: 'clair', numeros: false })
  // Les sessions d'avant n'avaient qu'un réglage pour toute l'aide.
  expect(verifierReglages({ aide: false })).toEqual({ ...REGLAGES_DEPART, aide: false, explications: false, fautes: false })
  expect(REGLAGES.map((r) => r.cle).sort()).toEqual(Object.keys(REGLAGES_DEPART).sort())
})

test('un même fichier a toujours le même chemin', async () => {
  const vrai = join(dossier, 'Jeu Été.tgr')
  await fs.writeFile(vrai, '')
  expect(await vraiChemin(vrai.replace('Jeu', './/Jeu'))).toBe(vrai)
  // Seulement là où les majuscules ne comptent pas : Windows et macOS, en général.
  const minuscules = vrai.replace('Jeu', 'jeu')
  if (await fs.access(minuscules).then(() => true, () => false)) expect(await vraiChemin(minuscules)).toBe(vrai)
  expect(await vraiChemin(join(dossier, 'absent.tgr'))).toBe(join(dossier, 'absent.tgr'))
})

test('un fichier tenu par un autre logiciel ne passe pas pour un manque de droits', async () => {
  const chemin = join(dossier, 'jeu.tgr')
  await fs.writeFile(chemin, 'avant')
  const remplacer = vi.spyOn(fs, 'rename').mockRejectedValue(Object.assign(new Error(), { code: 'EPERM' }))
  try {
    expect(messagePourEleve(await ecrireSurement(chemin, Buffer.from('après')).catch((e) => e))).toContain('ouvert dans un autre logiciel')
    await fs.chmod(chemin, 0o444)
    expect(messagePourEleve(await ecrireSurement(chemin, Buffer.from('après')).catch((e) => e))).toContain('pas le droit')
  } finally {
    remplacer.mockRestore()
    await fs.chmod(chemin, 0o644)
  }
  expect(await fs.readdir(dossier)).toEqual(['jeu.tgr'])
})

test('le mode choisi est oublié après 60 jours sans servir, et rien d\'autre', async () => {
  const chemin = join(dossier, 'session.json')
  const jour = 24 * 3600 * 1000
  const session = { ...sessionVide(), disposition: { mode: 'avance', cote: 300, ecran: null, range: true }, recents: ['/p/a.tgr'] }
  await ecrireSession(chemin, session, 1000 * jour)
  expect(await lireSession(chemin, 1060 * jour)).toEqual(session)
  // Une horloge déréglée ne fait rien oublier.
  expect((await lireSession(chemin, 10 * jour)).disposition.mode).toBe('avance')
  expect(await lireSession(chemin, 1061 * jour)).toEqual({ ...session, disposition: { ...session.disposition, mode: 'simplifie' } })
  await fs.writeFile(chemin, JSON.stringify(session))
  expect((await lireSession(chemin)).disposition.mode).toBe('avance')
  await fs.writeFile(chemin, '{"disposition":{"mode":"autre"}}')
  expect((await lireSession(chemin)).disposition.mode).toBe('simplifie')
})
