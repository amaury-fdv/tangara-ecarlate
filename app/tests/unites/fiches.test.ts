import { describe, expect, test } from 'vitest'
import { ficheParNom, FICHES } from '../../src/aide/fiches'
import { Demo } from '../../src/interface/demo'
import type { Annonce, Demande } from '../../src/moteur/protocole'
import { OBJETS } from '../../src/objets'
import { Banc, erreur } from './aide'

describe('fiches de documentation', () => {
  test('chaque objet a sa fiche, et chaque lien mène quelque part', () => {
    expect(FICHES.filter((f) => f.genre === 'objet').map((f) => f.nom).sort()).toEqual(OBJETS.map((o) => o.classe.nom).sort())
    for (const f of FICHES) expect(f.voir.filter((nom) => !ficheParNom(nom) || nom === f.nom)).toEqual([])
  })
  test.each(FICHES)('$nom : la démo et ses commandes marchent', (f) => {
    const banc = new Banc().lancer(f.code, 20_000)
    expect(banc.erreurs).toEqual([])
    expect(banc.etat).toBe('repos')
    expect(banc.scene.every((d) => d.x >= 0 && d.y >= 0 && d.x + d.largeur <= 640 && d.y + d.hauteur <= 480), JSON.stringify(banc.scene)).toBe(true)
    f.commandes.forEach(([source], numero) => banc.demander({ genre: 'commande', source, numero }).passer(3000))
    expect(banc.fins.map((fin) => fin.erreur)).toEqual(f.commandes.map(() => null))
  })
  test('une commande mal écrite donne l\'objet concerné', () => {
    expect(erreur('p = new Personnage("chat"); p.avence(3);').objet).toBe('Personnage')
    expect(erreur('p = new Texte("a"); p.descendre();').objet).toBe('Texte')
    expect(erreur('x = y;').objet).toBeNull()
  })
})

describe('démo d\'une fiche', () => {
  const creer = (code = 'p = new Personnage("chat");') => {
    const demandes: Demande[] = []
    let recevoir!: (a: Annonce) => void
    const codes: string[] = []
    const demo = new Demo(code, (r) => { recevoir = r; return { demander: (d) => void demandes.push(d), arreter: () => void demandes.push({ genre: 'arreter' }), fermer: () => undefined } }, (c) => codes.push(c))
    return { demo, demandes, codes, recevoir: (a: Annonce) => recevoir(a) }
  }
  test('une commande essayée attend que la démo soit prête', () => {
    const { demo, demandes, recevoir } = creer()
    demo.essayer('p.avancer(1);')
    expect(demandes.map((d) => d.genre)).toEqual(['executer'])
    recevoir({ genre: 'finProgramme', numero: 1, erreur: null })
    expect(demandes.at(-1)).toMatchObject({ genre: 'commande', source: 'p.avancer(1);' })
    demo.essayer('p.avancer(2);')
    expect(demandes.map((d) => d.genre)).toEqual(['executer', 'commande', 'commande'])
  })
  test('changer le code arrête la démo, et relance avant l\'essai suivant', () => {
    const { demo, demandes, codes } = creer()
    demo.lancer()
    demo.ecrire('x = 1;')
    expect(codes).toEqual(['x = 1;'])
    demo.essayer('p.avancer(1);')
    expect(demandes.map((d) => d.genre)).toEqual(['executer', 'arreter', 'executer'])
  })
})
