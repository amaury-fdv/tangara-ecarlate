import { describe, expect, test } from 'vitest'
import { ecrit, erreur } from './aide'

const val = (expression: string) => ecrit(`tangara.écrire(${expression});`)[0]

describe('calculs comme en Java', () => {
  test.each([
    ['7 / 2', '3'], ['-7 / 2', '-3'], ['-7 % 3', '-1'], ['7 / 2.0', '3.5'], ['1 + 2 * 3', '7'], ['(1 + 2) * 3', '9'],
    ['2147483647 + 1', '-2147483648'], ['"a" + 1 + 2', 'a12'], ['1 + 2 + "a"', '3a'], ['4.0', '4.0'], ['0.1 + 0.2', '0.30000000000000004'],
    ['3 > 2 && 2 > 5', 'false'], ['!(3 == 4)', 'true'], ['3 > 2 ? "oui" : "non"', 'oui'], ['(int) 3.9', '3'], ['Math.max(3, 8)', '8'],
    ['Math.sqrt(16)', '4.0'], ['Integer.parseInt("12") + 1', '13'], ['"bonjour".length()', '7'], ['"abc".charAt(1)', 'b'], ['1.0 / 0', 'Infinity'],
    ['"abc".substring(1)', 'bc'], ['"a".equals("a")', 'true'], ['null', 'null'], ['1 << 4', '16'], ['7 & 3', '3'],
    ['0.1f', '0.1'], ['1.0f / 3', '0.33333334'], ['0.1f + 0.2', '0.30000000149011613'], ['0.1f == 0.1', 'false'], ['(double) 0.1f', '0.10000000149011612'], ['(float) 1e10', '1.0E10'], ['16777217f', '1.6777216E7'],
    ['true ? 1 : 2.0', '1.0'], ['false ? 1.5 : 2', '2.0'], ['true ? 1 : 2', '1'], ['true ? "a" : 2.0', 'a'],
    ['9007199254740993L == 9007199254740992L', 'false'], ['5L == 5', 'true'], ['5L == 5.0', 'true'],
    ['0xFFFFFFFF', '-1'], ['0xFFFFFFFFL', '4294967295'], ['0x7FFF_FFFF', '2147483647'], ['1_000 + 1', '1001'], ['1_0.2_5', '10.25'],
    ['"numéro #" + 3 + "."', 'numéro #3.'], ['"#" + 3 + "!"', '#3!'], ['"n = #" + 3 + "."', 'n = #3.'], ['"#" + 3 + "#" + "."', '#3#.'], ['"Il dit #"oui#", puis #"non#"."', 'Il dit "oui", puis "non".'],
  ])('%s = %s', (e, r) => expect(val(e)).toBe(r))
})

test('un float garde sa précision dans une variable', () => {
  expect(ecrit('float f = 0.1f; f += 0.2; tangara.écrire(f); float g = 1; g /= 3; tangara.écrire(g); tangara.écrire(-g);')).toEqual(['0.3', '0.33333334', '-0.33333334'])
})

test('un tableau qui se contient lui-même s\'affiche, et une erreur de mémoire montre sa ligne', () => {
  expect(ecrit('Object[] a = new Object[100];\nfor (int i = 0; i < 100; i++) a[i] = a;\ntangara.écrire(a);')[0]!.length).toBeLessThan(20_000)
  expect(ecrit('int[][] t = {{1, 2}, {3}}; tangara.écrire(t);')).toEqual(['{{1, 2}, {3}}'])
})

describe('instructions', () => {
  test('boucles, conditions et sauts', () => {
    expect(ecrit('for (int i = 0; i < 5; i++) { if (i == 1) continue; if (i == 4) break; tangara.écrire(i); }')).toEqual(['0', '2', '3'])
    expect(ecrit('int i = 3; while (i > 0) { tangara.écrire(i); i--; }')).toEqual(['3', '2', '1'])
    expect(ecrit('int i = 0; do { i += 2; } while (i < 5); tangara.écrire(i);')).toEqual(['6'])
    expect(ecrit('int[] t = {1, 2, 3}; int s = 0; for (int x : t) s += x; tangara.écrire(s);')).toEqual(['6'])
    expect(ecrit('int x = 2; switch (x) { case 1: tangara.écrire("un"); break; case 2: tangara.écrire("deux"); case 3: tangara.écrire("trois"); break; default: tangara.écrire("autre"); }')).toEqual(['deux', 'trois'])
  })
  test('tableaux', () => {
    expect(ecrit('int[] t = new int[3]; t[1] = 5; t[1]++; tangara.écrire(t[1] + t.length);')).toEqual(['9'])
    expect(ecrit('String[][] t = new String[2][2]; t[0][1] = "x"; tangara.écrire(t[0][1]);')).toEqual(['x'])
  })
  test('fonctions et récursivité', () => {
    expect(ecrit('int fact(int n) { if (n <= 1) return 1; return n * fact(n - 1); } tangara.écrire(fact(10));')).toEqual(['3628800'])
    expect(ecrit('dire("a"); void dire(String s) { tangara.écrire(s); }')).toEqual(['a'])
  })
  test('avec ou sans accents, avec ou sans type', () => {
    expect(ecrit('été = 3; tangara.ecrire(été); tangara.écrire(ete);')).toEqual(['3', '3'])
  })
  test('commentaires', () => {
    expect(ecrit('// un\n/* deux\n */ tangara.écrire(1); // fin')).toEqual(['1'])
  })
})

describe('erreurs claires', () => {
  const fixe = (source: string) => {
    const e = erreur(source)
    if (!e.correctif) throw new Error(`pas de correctif : ${e.titre}`)
    return source.slice(0, e.correctif.debut) + e.correctif.texte + source.slice(e.correctif.fin)
  }
  test('commande mal écrite', () => {
    const source = 'Personnage chat = new Personnage("chat");\nchat.avencer(100);'
    expect(erreur(source).ligne).toBe(2)
    expect(erreur(source).aide).toContain('avancer')
    expect(fixe(source)).toContain('chat.avancer(100);')
  })
  test('point-virgule oublié', () => {
    const source = 'int x = 3\ntangara.écrire(x);'
    expect(erreur(source).ligne).toBe(1)
    expect(ecrit(fixe(source))).toEqual(['3'])
  })
  test('mot-clé français', () => {
    expect(ecrit(fixe('si (true) { tangara.écrire(1); }'))).toEqual(['1'])
  })
  test('variable inconnue et majuscule', () => {
    expect(ecrit(fixe('int age = 3; tangara.écrire(agee);'))).toEqual(['3'])
    expect(erreur('new Personage();').aide).toContain('Personnage')
  })
  test.each([
    ['int x = 1 / 0;', 1], ['int[] t = new int[2];\nt[2] = 1;', 2], ['if (x = 3) { }', 1], ['tangara.écrire("abc);', 1], ['{ tangara.écrire(1);', 1],
    ['String s = null;\ns.length();', 2], ['int f(int n) { return f(n); }\nf(1);', 1], ['class A { }', 1], ['tangara = 3;', 1], ['int x = "a";', 1],
    ['chat.avancer(1);', 1], ['tangara.attendre("a");', 1], ['new Personnage("dragon");', 1], ['int[] t = new int[999999999];', 1], [')', 1], ['@', 1],
  ])('%s', (source, ligne) => {
    const e = erreur(source)
    expect(e.ligne).toBe(ligne)
    expect(e.titre).not.toContain('pas su exécuter')
    expect(e.aide.length).toBeGreaterThan(5)
  })
  test('rien ne s\'exécute s\'il y a une faute plus loin', () => {
    expect(() => ecrit('tangara.écrire(1);\nint = ;')).toThrow('ligne 2')
  })
  test('aucun texte au hasard ne fait planter Tangara', () => {
    const morceaux = ['int', 'x', '=', '3', ';', '(', ')', '{', '}', '"', '"a"', 'if', 'for', 'new', 'Personnage', '.', ',', '[', ']', '+', '++', 'tangara', 'écrire', 'return', 'case', 'switch', '\n', "'", '1.5', '&&', '?', ':', 'String', 'else', 'do', '//', 'null']
    let graine = 7
    const hasard = (n: number) => (graine = (graine * 48271) % 2147483647) % n
    for (let i = 0; i < 4000; i++) {
      const source = Array.from({ length: 1 + hasard(14) }, () => morceaux[hasard(morceaux.length)]).join(' ')
      try { ecrit(source) } catch (e) { expect((e as Error).message, source).not.toContain('pas su exécuter') }
    }
  })
})
