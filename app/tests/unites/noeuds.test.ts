import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, test } from 'vitest'
import { arbresPourJar, ecrireArbre, lireArbre } from '../../src/principal/arbres'
import { Banc, ecrit, erreur } from './aide'

const ARBRE = 'a = new NoeudTexte("Il vole ?"); a.ajouterFils(new NoeudTexte("Un tangara")); a.ajouterFils(new NoeudTexte("Un chat"));'

describe('arbres', () => {
  test('les fils se comptent à partir de 1', () => {
    expect(ecrit(`${ARBRE} b = a.récupérerFils(2); tangara.écrire(b.récupérerContenu() + a.récupérerNombreFils());`)).toEqual(['Un chat2'])
    expect(erreur(`${ARBRE} a.récupérerFils(3);`)).toMatchObject({ titre: 'il n\'y a pas de fils 3', aide: 'Les fils vont de 1 à 2.' })
    expect(erreur(`${ARBRE} a.ajouterFils("un chien");`).titre).toBe('le fils doit être un NoeudTexte')
    expect(erreur('n = new NoeudTableau("a");').titre).toBe('un NoeudTableau contient un objet Tableau')
  })
  test('un arbre enregistré se retrouve, même s\'il tourne en rond', () => {
    const b = new Banc().lancer(`${ARBRE} b = a.récupérerFils(1); b.ajouterFils(a); a.enregistrerFichier("animal"); a.définirContenu("autre"); c = new NoeudTexte(); c.chargerFichier("animal.nod"); d = c.récupérerFils(1).récupérerFils(1); tangara.écrire(c.récupérerContenu() + (c == d));`, 1000)
    expect([b.erreurs, b.messages, [...b.arbres.keys()]]).toEqual([[], ['Il vole ?true'], ['animal.nod']])
  })
  test('les nombres gardent leur genre', () => {
    expect(ecrit('t = new Tableau(3); t.définirValeur(1, 2.5); t.définirValeur(2, 1.0 / 0); n = new NoeudTableau(t); n.enregistrerFichier("t"); m = new NoeudTableau(); m.chargerFichier("t"); u = m.récupérerContenu(); tangara.écrire(u.récupérerValeur(1) + " " + u.récupérerValeur(2) + " " + u.récupérerValeur(3));')).toEqual(['2.5 Infinity 0.0'])
  })
  test('demande avant de remplacer l\'arbre d\'un autre programme, mais pas le sien', () => {
    const essayer = (reponse: number) => {
      const b = new Banc()
      b.arbres.set('animal.nod', 'ancien')
      b.reponse = reponse
      return b.lancer(`${ARBRE} a.enregistrerFichier("animal"); tangara.écrire("suite"); a.enregistrerFichier("animal"); tangara.écrire("fin");`, 500)
    }
    const oui = essayer(0)
    expect([oui.dialogues, oui.messages]).toEqual([['L\'arbre animal.nod existe déjà. Le remplacer ?'], ['suite', 'fin']])
    expect(oui.arbres.get('animal.nod')).toContain('Il vole ?')
    // Un refus ne vaut que pour cette fois : la question revient.
    const non = essayer(1)
    expect([non.dialogues.length, non.messages, non.arbres.get('animal.nod')]).toEqual([2, ['suite', 'fin'], 'ancien'])
  })
  test('après « Garder », un arbre relu n\'est jamais remplacé sans question', () => {
    const b = new Banc()
    b.arbres.set('animal.nod', '{"tangara":"arbre","sorte":"NoeudTexte","noeuds":[{"contenu":"ancien","fils":[]}]}')
    b.reponse = 1
    b.lancer(`${ARBRE} a.enregistrerFichier("animal"); c = new NoeudTexte(); c.chargerFichier("animal.nod"); a.enregistrerFichier("animal"); c.chargerFichier("animal"); a.enregistrerFichier("animal"); tangara.écrire(c.récupérerContenu());`, 1000)
    expect([b.dialogues.length, b.messages, b.arbres.size]).toEqual([3, ['ancien'], 1])
    expect(b.arbres.get('animal.nod')).toContain('ancien')
    // Une nouvelle exécution repart de zéro : ce qu'elle a lu, elle peut l'enregistrer.
    b.lancer('c = new NoeudTexte(); c.chargerFichier("animal"); c.définirContenu("neuf"); c.enregistrerFichier("animal");', 1000)
    expect([b.dialogues.length, b.arbres.get('animal.nod')!.includes('neuf')]).toEqual([3, true])
  })
  test('un fichier absent, abîmé ou d\'un autre genre est expliqué, et l\'arbre reste comme il était', () => {
    const charger = (contenu: string | null, nom = 'x') => {
      const b = new Banc()
      if (contenu !== null) b.arbres.set('x.nod', contenu)
      return b.lancer(`a = new NoeudTexte("moi"); a.chargerFichier("${nom}");`, 500).demander({ genre: 'commande', source: 'tangara.écrire(a.récupérerContenu())', numero: 9 }).passer(100)
    }
    expect(charger(null).erreurs[0]!.titre).toBe('il n\'y a pas d\'arbre "x.nod" dans ton dossier')
    expect(charger(null, 'x.txt').erreurs[0]!.titre).toBe('"x.txt" n\'est pas un arbre')
    for (const faux of ['', '{}', 'null', '[]', '{"tangara":"arbre","sorte":"NoeudTexte","noeuds":[{"contenu":"a","fils":[4]}]}', '{"tangara":"arbre","sorte":"NoeudTexte","noeuds":[null]}', '{"tangara":"arbre","sorte":"NoeudTexte","noeuds":[{"contenu":3,"fils":[]}]}']) {
      const b = charger(faux)
      expect([b.erreurs[0]?.titre, b.messages.at(-1)], faux).toEqual(['l\'arbre "x.nod" est abîmé', 'moi'])
    }
    expect(charger('{"tangara":"arbre","sorte":"NoeudTableau","noeuds":[{"contenu":null,"fils":[]}]}').erreurs[0]!.aide).toBe('Un NoeudTexte ne peut pas le lire.')
  })
})

describe('fichiers .nod', () => {
  const dossier = mkdtempSync(join(tmpdir(), 'tangara-arbres-'))
  afterAll(() => rm(dossier, { recursive: true }))
  test('écrire, ne pas remplacer sans demander, et relire', async () => {
    expect((await ecrireArbre(dossier, 'Été.nod', 'un', false)).existe).toBe(false)
    expect((await ecrireArbre(dossier, 'Été.nod', 'deux', false)).existe).toBe(true)
    expect((await lireArbre(dossier, 'été.nod')).contenu).toBe('un')
    expect((await lireArbre(dossier, 'C:\\Ailleurs\\été.nod')).contenu).toBe('un')
    expect((await lireArbre('/nulle/part', join(dossier, 'Été.nod'))).contenu).toBe('un')
    expect(await lireArbre(dossier, 'autre.nod')).toMatchObject({ contenu: null, noms: ['Été.nod'] })
    for (const nom of ['../x.nod', 'x.tgr', '.x.nod']) await expect(ecrireArbre(dossier, nom, '', true)).rejects.toThrow('ne convient pas')
  })
  test('un arbre de l\'ancien Tangara est reconnu, et tous vont dans le .jar', async () => {
    writeFileSync(join(dossier, 'vieux.nod'), Buffer.from('aced000573', 'hex'))
    expect(await lireArbre(dossier, 'vieux.nod')).toMatchObject({ contenu: null, ancien: true })
    const [liste, ...fichiers] = await arbresPourJar(dossier, 'a.chargerFichier("vieux");')
    expect(JSON.parse(liste!.contenu.toString()).map((f: { nom: string }) => f.nom)).toEqual(['vieux.nod', 'Été.nod'])
    expect(fichiers[1]!.contenu).toEqual(readFileSync(join(dossier, 'Été.nod')))
  })
})
