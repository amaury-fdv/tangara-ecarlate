import { describe, expect, test } from 'vitest'
import { essai, ficheParNom, FICHES } from '../../src/aide/fiches'
import textes from '../../src/aide/fiches.json'
import { Demo } from '../../src/interface/demo'
import type { Annonce, Demande } from '../../src/moteur/protocole'
import { FOURNIS, OBJETS } from '../../src/objets'
import { lireCouleur } from '../../src/objets/couleurs'
import { Banc, erreur } from './aide'

describe('fiches de documentation', () => {
  test('chaque objet a sa fiche, et chaque lien mène quelque part', () => {
    expect(FICHES.filter((f) => f.sorte !== 'guide').map((f) => f.nom).sort()).toEqual([...OBJETS.map((o) => o.classe.nom), ...FOURNIS.map((f) => f.nom)].sort())
    for (const f of FICHES) expect((f.voirAussi ?? []).filter((nom) => !ficheParNom(nom) || nom === f.nom)).toEqual([])
  })
  test('aucune fiche ne parle d\'un objet que Tangara n\'a pas encore', () => {
    const absents = Object.keys(textes.fiches).filter((nom) => !ficheParNom(nom))
    for (const f of FICHES) {
      const mots = new Set(JSON.stringify([f.resume, f.intro, f.exemple, f.creer, f.sections, f.aSavoir, f.inserer]).replaceAll('Son image', '').split(/[^\p{L}\d]+/u))
      expect(absents.filter((nom) => mots.has(nom)), f.nom).toEqual([])
    }
  })
  test('les couleurs du guide sont celles de Tangara', () => {
    for (const nom of textes.couleurs) expect(lireCouleur(nom)).toMatch(/^#/)
    expect(() => lireCouleur('violet')).toThrow()
  })
  test.each(FICHES)('$nom : la démo et ses commandes marchent', (f) => {
    for (const c of f.creer ?? []) expect(new Banc().lancer(c.code).erreurs).toEqual([])
    if (f.inserer) expect(new Banc().lancer(f.inserer).erreurs).toEqual([])
    if (!f.exemple) return
    const lancer = () => new Banc().lancer(f.exemple!.code, 20_000)
    const banc = lancer()
    expect(banc.erreurs).toEqual([])
    expect(banc.etat).toBe('repos')
    expect(banc.scene.every((d) => d.x >= 0 && d.y >= 0 && d.x + d.largeur <= 640 && d.y + d.hauteur <= 480), JSON.stringify(banc.scene)).toBe(true)
    // Chaque commande seule, juste après la démo.
    for (const c of f.sections!.flatMap((s) => s.commandes)) {
      const source = essai(c)
      if (source) expect(lancer().demander({ genre: 'commande', source, numero: 0 }).passer(3000).fins.map((fin) => fin.erreur), source).toEqual([null])
    }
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
