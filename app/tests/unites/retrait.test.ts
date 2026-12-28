import { describe, expect, test } from 'vitest'
import { FICHES } from '../../src/aide/fiches'
import { EXEMPLES } from '../../src/interface/exemples'
import { remettreEnRetrait } from '../../src/langage/retrait'

const former = (source: string, largeur = 4) => remettreEnRetrait(source, largeur).reduceRight((s, r) => s.slice(0, r.debut) + r.texte + s.slice(r.fin), source)
/** Écrit bien présenté : doit revenir à l'identique, qu'on efface les retraits ou qu'on en mette partout. */
const garde = (source: string) => {
  expect(former(source)).toBe(source)
  expect(former(source.replace(/^ +/gm, ''))).toBe(source)
  expect(former(source.replace(/^ */gm, '\t  '))).toBe(source)
}

describe('remettre en retrait', () => {
  test('blocs, fonctions, boucles et conditions', () => {
    garde('void saluer(String nom) {\n    if (nom == "a") {\n        tangara.écrire("b");\n    } else if (nom == "c") {\n        x = 1;\n    } else {\n        x = 2;\n    }\n}\nsaluer("a");')
    garde('do {\n    i++;\n} while (i < 3);\ni = 0;')
    garde('while (true)\n{\n    i++;\n}\nvoid f()\n{\n    x = 1;\n}\ny = 1;')
  })
  test('sans accolades', () => {
    garde('if (a)\n    x = 1;\nelse\n    x = 2;\ny = 1;')
    garde('for (int i = 0; i < 3; i++)\n    for (int j = 0; j < 3; j++)\n        x = i;\ny = 1;')
    garde('if (a)\n    if (b)\n        x = 1;\n    else\n        x = 2;\nelse\n    x = 3;\ny = 1;')
    garde('if (a)\n    if (b) {\n        x = 1;\n    }\ny = 1;')
  })
  test('switch', () => garde('switch (n) {\n    case 1:\n        a();\n        break;\n    case 2: case 3:\n        x = n > 1 ? 1 : 2;\n        break;\n    default:\n        if (n > 5) {\n            b();\n        }\n}\ny = 1;'))
  test('longues commandes, parenthèses et tableaux', () => {
    garde('x = 1 +\n    2 +\n    3;\nf(\n    1,\n    2\n);\nint[] t = {\n    1, 2,\n    3\n};\nif (a &&\n    b) {\n    x = 1;\n}\ny = 1;')
    garde('l.ajouter(f(\n    1\n));\ny = 1;')
  })
  test('les textes et les commentaires ne comptent pas', () => {
    garde('b.ajouterCommande("if (a) { tangara.écrire("aïe {") }");\nx = 1; // {\n/* { */ y = 2;\nz = 3;')
    garde('if (a) {\n    // dedans\n    /*\n     * un dessin\n     *    ici\n     */\n    x = 1;\n    // fin\n}')
  })
  test('les lignes vides, les fins de ligne et le reste ne bougent pas', () => {
    expect(former('if (a) {\r\n\r\n  \r\nx  =  1 ;  \r\n}\r\n')).toBe('if (a) {\r\n\r\n  \r\n    x  =  1 ;  \r\n}\r\n')
    expect(former('')).toBe('')
    expect(former('if (a) {\nx = 1;\n}', 2)).toBe('if (a) {\n  x = 1;\n}')
  })
  test('un point-virgule oublié ne décale pas la suite', () => garde('a = 1\nf(2)\nif (b) {\n    c = "x"\n    d = 1 +\n        2\n}\ne = 3;'))
  test('programme pas fini, ou accolade en trop', () => {
    expect(former('while (true) {\nif (a) {\nx = 1;')).toBe('while (true) {\n    if (a) {\n        x = 1;')
    expect(former('}\nx = 1;\n}\n  y = 2;')).toBe('}\nx = 1;\n}\ny = 2;')
    expect(() => former('x = "abc\ny = 1;')).toThrow()
  })
  test('les exemples et les démos de Tangara sont déjà bien présentés', () => {
    for (const { contenu } of Object.values(EXEMPLES)) expect(former(contenu)).toBe(contenu)
    for (const { exemple } of FICHES) if (exemple) expect(former(exemple.code)).toBe(exemple.code)
  })
  test('un long programme est présenté tout de suite', () => {
    const debut = performance.now()
    former('if (a) {\nx = 1;\n}\n'.repeat(5000))
    expect(performance.now() - debut).toBeLessThan(1500)
  })
})
