import { describe, expect, test } from 'vitest'
import { ajouter, compter, creerEntree, suivreLigne, vieillir, type Entree } from '../../src/interface/journal'
import { Banc } from './aide'

const journal = (source: string, ms = 1000) => new Banc().lancer(source, ms).journal
const avertissements = (source: string, ms = 1000) => journal(source, ms).filter((m) => m.genre === 'avertissement')

describe('ce que la console reçoit', () => {
  test('un message connaît sa ligne, même écrit par une fonction', () => {
    const lignes = journal('tangara.écrire("a");\nvoid dire() {\n  tangara.écrire("b");\n}\ndire();\ntangara.écrire("c");')
    expect(lignes.filter((m) => m.genre === 'message').map((m) => [m.texte, m.ligne])).toEqual([['a', 1], ['b', 3], ['c', 6]])
  })

  test('la durée du programme est donnée quand elle se remarque', () => {
    expect(journal('tangara.écrire("a");').at(-1)!.texte).toBe('Programme terminé.')
    expect(journal('tangara.attendre(1200);', 2000).at(-1)!.texte).toMatch(/^Programme terminé en 1,[23] s\.$/)
  })

  test('une erreur montre sa ligne sans le retrait, et l\'endroit exact', () => {
    const e = journal('p = new Personnage("chat");\nif (true) {\n    p.avancr(3);\n}').find((m) => m.genre === 'erreur')!
    expect(e).toMatchObject({ ligne: 3, dans: 'programme', aide: e.erreur!.aide })
    const { texte, debut, fin } = e.erreur!.extrait
    expect([texte, texte.slice(debut, fin)]).toEqual(['p.avancr(3);', 'avancr'])
  })

  test('une très longue ligne est coupée autour de la faute', () => {
    const { extrait } = journal(`tangara.écrire("${'a'.repeat(3000)}" + inconnu);`).find((m) => m.genre === 'erreur')!.erreur!
    expect(extrait.texte.length).toBeLessThanOrEqual(160)
    expect(extrait.texte.slice(extrait.debut, extrait.fin)).toBe('inconnu')
  })

  test('une erreur dans un évènement montre la ligne où la commande est écrite', () => {
    const b = new Banc().lancer('p = new Personnage("chat");\nm = new Minuteur();\nm.définirDélai(100);\nm.ajouterCommande("p.avancr(3)");\nm.démarrer();', 500)
    expect(b.journal.filter((m) => m.genre === 'erreur')).toMatchObject([{ ligne: 4, dans: null, erreur: { extrait: { texte: 'p.avancr(3)' } } }])
    // La faute est dans la fonction, pas dans la commande.
    const f = new Banc().lancer('p = new Personnage("chat");\nvoid aller() {\n  p.avancr(3);\n}\nm = new Minuteur();\nm.définirDélai(100);\nm.ajouterCommande("aller()");\nm.démarrer();', 500)
    expect(f.journal.filter((m) => m.genre === 'erreur')).toMatchObject([{ ligne: 3, dans: 'programme', erreur: { extrait: { texte: 'p.avancr(3);' } } }])
  })

  test('une commande essayée donne sa valeur', () => {
    const b = new Banc().lancer('p = new Rectangle(0, 0, 12, 10); String nom = "Léa";', 100)
    const essayer = (source: string) => {
      const avant = b.journal.length
      b.demander({ genre: 'commande', source, numero: 1, images: 0 }).passer(100)
      return b.journal.slice(avant).map((m) => `${m.genre} ${m.texte}`)
    }
    expect(essayer('p.récupérerLargeur()')).toEqual(['reponse 13'])
    expect(essayer('3 + 4')).toEqual(['reponse 7'])
    expect(essayer('nom')).toEqual(['reponse Léa'])
    expect(essayer('x = 5')).toEqual([])
    expect(essayer('p.avancer(10)')).toEqual([])
    expect(essayer('3 +')[0]).toMatch(/^erreur /)
  })
})

describe('avertissements', () => {
  test('un objet qui sort de l\'écran, une fois', () => {
    const a = avertissements('p = new Personnage("chat");\np.définirPosition(100, 100);\np.avancer(900);\ntangara.attendre(500);\np.définirPosition(0, 0);\np.avancer(900);')
    expect(a).toMatchObject([{ texte: 'p est sorti de l\'écran.', ligne: 3, aide: expect.stringContaining('1000, 100') }])
    expect(avertissements('p = new Personnage("chat"); p.définirPosition(639, 100);')).toEqual([])
  })

  test('pas pour une animation qui avance seule', () => {
    expect(avertissements('e = new Animation("étoile"); e.avancer(2000);', 9000)).toEqual([])
  })

  test('un nom donné à un autre objet, mais pas dans une boucle', () => {
    expect(avertissements('p = new Personnage("chat");\np = new Personnage("fille");')).toMatchObject([{ texte: expect.stringContaining('p existait déjà'), ligne: 2 }])
    expect(avertissements('Personnage p = new Personnage("chat");\nPersonnage p = new Personnage("fille");')).toHaveLength(1)
    expect(avertissements('for (int i = 0; i < 5; i++) { r = new Rectangle(i, i, 10, 10); }')).toEqual([])
    expect(avertissements('m = new Minuteur(); m = new Minuteur(); x = 1; x = new Bouton("a");')).toEqual([])
    expect(avertissements('l = new Liste(); l.ajouter(new Bouton("a")); b = l.récupérer(1); b = new Bouton("b");')).toEqual([])
    expect(avertissements('b = new Bouton("a"); b.supprimer(); b = new Bouton("b");')).toEqual([])
  })
})

describe('journal', () => {
  const entree = (id: number, texte: string, reste: Partial<Entree> = {}) => creerEntree(id, { genre: 'message', texte }, reste)

  test('les lignes identiques qui se suivent sont comptées', () => {
    const j = ajouter(ajouter([], [entree(1, 'a'), entree(2, 'a'), entree(3, 'b')]), [entree(4, 'b'), entree(5, 'a'), entree(6, 'a', { ligne: 3 })])
    expect(j.map((e) => [e.id, e.texte, e.fois])).toEqual([[1, 'a', 2], [3, 'b', 2], [5, 'a', 1], [6, 'a', 1]])
    const c = (id: number) => creerEntree(id, { genre: 'commande', texte: 'x()', essai: id })
    expect(ajouter([c(1)], [c(2)])).toHaveLength(2)
  })

  test('garde les dernières lignes', () => {
    expect(ajouter([], Array.from({ length: 500 }, (_, n) => entree(n, `${n}`))).map((e) => e.id)).toEqual(Array.from({ length: 300 }, (_, n) => n + 200))
    expect(ajouter([], Array.from({ length: 100 }, (_, n) => entree(n, `${n}`.padEnd(5000))))).toHaveLength(40)
  })

  test('une erreur vieillit quand son fichier change', () => {
    const j = [creerEntree(1, { genre: 'erreur', texte: 'x' }, { chemin: 'a', fois: 2 }), creerEntree(2, { genre: 'erreur', texte: 'x' }, { chemin: 'b' })]
    expect([compter(j, 'erreur'), compter(vieillir(j, 'a'), 'erreur')]).toEqual([3, 1])
    expect(vieillir(j, 'c')).toBe(j)
  })
})

test('une ligne se retrouve quand le programme change autour d\'elle', () => {
  const avant = 'a\nb\nc\nb'
  expect(suivreLigne(avant, 'x\na\nb\nc\nb', 2)).toBe(3)
  expect(suivreLigne(avant, 'a\nb\nc\nb\nx', 2)).toBe(2)
  expect(suivreLigne(avant, 'x\na\nb\nc\ny', 3)).toBe(4)
  // Changée, effacée, ou impossible à reconnaître parmi d'autres.
  expect(suivreLigne(avant, 'a\nb\nC\nb', 3)).toBeNull()
  expect(suivreLigne(avant, 'a\nb\nb', 3)).toBeNull()
  expect(suivreLigne(avant, 'x\na\nb\nc\nb\nx', 2)).toBeNull()
  expect(suivreLigne(avant, avant, 9)).toBeNull()
})
