import { expect, test } from 'vitest'
import { Tableau } from '../../src/langage'
import { peser, VALEURS_MAX } from '../../src/langage/memoire'
import { Liste } from '../../src/objets/liste'
import type { Monde } from '../../src/objets/monde'
import { Banc, ecrit, erreur } from './aide'

const TROP = 'ce programme garde beaucoup trop de valeurs'

test.each([
  ['des tableaux dans un tableau', 'Object[] t = new Object[1000000]; int i = 0; while (true) { t[i] = new int[1000000]; i++; }'],
  ['des tableaux chaînés', 'Object[] t = null; while (true) { Object[] n = new Object[1000]; n[0] = t; t = n; }'],
  ['des objets Tableau', 'Object[] t = new Object[10000]; int i = 0; while (true) { t[i] = new Tableau(100000); i++; }'],
  ['de longs textes', 'Object[] t = new Object[10000]; String s = "a"; for (int k = 0; k < 19; k++) s = s + s; int i = 0; while (true) { t[i] = s + i; i++; }'],
  ['dans une fonction qui en appelle une autre', 'void f(int n) { int[] t = new int[1000000]; f(n + 1); } f(0);'],
])('un programme qui garde trop de choses s\'arrête avec un message : %s', (_, source) => {
  const debut = Date.now()
  expect(erreur(source).titre).toBe(TROP)
  expect(Date.now() - debut).toBeLessThan(10_000)
}, 30_000)

test('créer sans garder ne pose pas de problème', () => {
  expect(ecrit('for (int i = 0; i < 60; i++) { int[] t = new int[1000000]; t[0] = i; } tangara.écrire("fini");')).toEqual(['fini'])
  expect(ecrit('int[][] t = new int[1000][999]; tangara.écrire(t[999][998]);')).toEqual(['0'])
}, 30_000)

test('après cette erreur, un autre programme marche', () => {
  const b = new Banc().lancer('Object[] t = new Object[100]; int i = 0; while (true) { t[i] = new int[1000000]; i++; }', 500)
  expect(b.erreurs).toHaveLength(1)
  b.lancer('tangara.écrire(1);')
  expect(b.messages.at(-1)).toBe('1')
})

test('ce qui est rangé deux fois ne compte pas deux fois', () => {
  const type = { nom: 'Object', simple: false, dimensions: 0, debut: 0, fin: 0 }
  const petit = new Tableau(type, [1, 2, 3])
  const long = 'a'.repeat(8000)
  expect(peser([petit])).toBe(5)
  expect(peser([petit, petit, new Tableau(type, [petit])])).toBe(8)
  expect(peser([long, 'court'])).toBe(1000)
  expect(peser([long, long, 'court'])).toBeCloseTo(1000 + 1000 / 30)
  // Beaucoup de textes moyens : 4 millions de ceux-ci faisaient tomber la page en panne.
  const moyen = 'œ'.repeat(960)
  expect(peser(Array.from({ length: 100_000 }, () => moyen)) * 40).toBeGreaterThan(VALEURS_MAX)
  expect(peser(Array.from({ length: 1000 }, (_, n) => moyen + n))).toBeGreaterThan(120_000)
  const [a, b] = [new Liste({} as Monde), new Liste({} as Monde)]
  a.ajouter(b)
  b.ajouter(a)
  expect(peser([a])).toBe(22)
})
