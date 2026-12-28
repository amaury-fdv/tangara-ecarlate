import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { decoder, ecrireSurement, encoder, enregistrerProgramme, lireProgramme, lireSession, listerProgrammes, nomLibre, renommerProgramme, sessionVide } from '../../src/principal/fichiers'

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
  test('un échec garde l\'ancien contenu', async () => {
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
    expect((await listerProgrammes(dossier)).map((f) => f.nom)).toEqual(['jeu.tgr', 'jeu-2.tgr', 'jeu-3.tgr'].sort((x, y) => x.localeCompare(y, 'fr', { numeric: true, sensitivity: 'base' })))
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

test('une session abîmée ne bloque pas le démarrage', async () => {
  const chemin = join(dossier, 'session.json')
  for (const contenu of ['', '{', 'null', '[]', '{"reglages":3,"ouverts":[null,{"chemin":"/etc/passwd"}],"recents":[1]}', '{"reglages":{"taille":9999}}']) {
    await ecrireSurement(chemin, Buffer.from(contenu))
    expect(await lireSession(chemin), contenu).toEqual(sessionVide())
  }
  expect(await lireSession(join(dossier, 'absent.json'))).toEqual(sessionVide())
})
