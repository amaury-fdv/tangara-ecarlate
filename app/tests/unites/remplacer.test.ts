import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { programmeDemande } from '../../src/principal/fichiers'
import { choisirOuEcrire, systemeDemande } from '../../src/principal/remplacer'

let dossier: string
beforeEach(async () => {
  dossier = await fs.mkdtemp(join(tmpdir(), 'tangara-'))
  await fs.writeFile(join(dossier, 'jeu.tgr'), 'précieux')
})
afterEach(() => fs.rm(dossier, { recursive: true, force: true }))

describe('ne jamais remplacer un fichier sans que l\'élève l\'accepte', () => {
  /** L'élève donne ces noms l'un après l'autre, et répond ainsi aux questions de Tangara. */
  const choisir = async (noms: string[], { systeme = false, reponses = [] as boolean[] } = {}) => {
    const departs: string[] = []
    const questions: string[] = []
    const chemin = await choisirOuEcrire(join(dossier, 'depart.tgr'), '.tgr', {
      choisir: async (depart) => { departs.push(depart); const nom = noms.shift(); return nom ? join(dossier, nom) : '' },
      confirmer: async (nom) => { questions.push(nom); return reponses.shift()! },
      systemeDemande: async () => systeme,
    })
    return { nom: chemin && chemin.slice(dossier.length + 1), questions, departs: departs.map((d) => d.slice(dossier.length + 1)) }
  }
  test('un nom libre : aucune question', async () => expect(await choisir(['neuf'])).toMatchObject({ nom: 'neuf.tgr', questions: [] }))
  test('annuler', async () => expect(await choisir([])).toMatchObject({ nom: null, questions: [] }))
  test('le système a déjà demandé : pas deux fois', async () => expect(await choisir(['jeu.tgr'], { systeme: true })).toMatchObject({ nom: 'jeu.tgr', questions: [] }))
  test('le système n\'a rien demandé', async () => expect(await choisir(['jeu.tgr'], { reponses: [true] })).toMatchObject({ nom: 'jeu.tgr', questions: ['jeu.tgr'] }))
  test('le système a demandé pour « jeu », pas pour « jeu.tgr »', async () => expect(await choisir(['jeu'], { systeme: true, reponses: [true] })).toMatchObject({ nom: 'jeu.tgr', questions: ['jeu.tgr'] }))
  test('refuser : la fenêtre revient au même endroit', async () => {
    expect(await choisir(['jeu.tgr', 'jeu2.tgr'], { reponses: [false] })).toEqual({ nom: 'jeu2.tgr', questions: ['jeu.tgr'], departs: ['depart.tgr', 'jeu.tgr'] })
    expect(await choisir(['jeu.tgr'], { reponses: [false] })).toMatchObject({ nom: null })
  })
})

describe('savoir si le système demande', () => {
  const linux = (...sorties: string[]) => systemeDemande('linux', async () => sorties.shift() ?? '')
  test('Windows et macOS', async () => {
    expect(await systemeDemande('win32')).toBe(true)
    expect(await systemeDemande('darwin')).toBe(true)
  })
  test('Linux', async () => {
    expect(await linux('(<uint32 4>,)\n')).toBe(true)
    expect(await linux('', 'method return time=1.2 sender=:1.5\n   variant       uint32 4\n')).toBe(true)
    // Trop ancien : Electron prend sa propre fenêtre, qui ne demande rien.
    expect(await linux('(<uint32 2>,)')).toBe(false)
    expect(await linux()).toBe(false)
  })
  test('une commande absente ne bloque rien', async () => expect(await systemeDemande('linux')).toBeTypeOf('boolean'))
})

test.skipIf(process.platform === 'win32')('le programme demandé au lancement', () => {
  const demande = (...valeurs: string[]) => programmeDemande(['/opt/tangara', ...valeurs], '/home/lea')
  expect(demande('--flag', '/home/lea/jeu.tgr')).toBe('/home/lea/jeu.tgr')
  expect(demande('file:///home/lea/Mon%20%C3%A9t%C3%A9.tgr')).toBe('/home/lea/Mon été.tgr')
  expect(demande('jeu.tgr')).toBe('/home/lea/jeu.tgr')
  expect(demande('file://ailleurs/jeu.tgr', 'note.txt')).toBeUndefined()
})
