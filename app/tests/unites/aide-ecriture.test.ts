import { describe, expect, test } from 'vitest'
import { analyser } from '../../src/langage'
import { expliquer, suggerer } from '../../src/aide/suggestions'
import { FOURNIS, OBJETS } from '../../src/objets'
import { Banc } from './aide'

const noms = (source: string) => suggerer(source.replace('|', ''), source.indexOf('|')).map((s) => s.nom)

describe('suggestions', () => {
  test('commandes de l\'objet, même si le reste du programme est incomplet', () => {
    expect(noms('Personnage chat = new Personnage("chat");\nint x = ;\nchat.|')).toContain('leverBrasGauche')
    expect(noms('été = new Texte("a");\nete.déf|')).toContain('définirTexte')
    expect(noms('écran.|')).toEqual(['effacer', 'récupérerLargeur', 'récupérerHauteur', 'ajusterTaille'])
    expect(noms('inconnu.|')).toEqual([])
  })
  test('rien dans un commentaire de plusieurs lignes, ni les noms qu\'il contient', () => {
    expect(noms('chat = new Personnage("chat");\n/* essai\nchat.|')).toEqual([])
    expect(noms('/* essai\nrobot = new Personnage("chat");\n*/\n|')).not.toContain('robot')
    expect(noms('/* essai */ chat = new Personnage("chat"); // "\nchat.|')).toContain('avancer')
    expect(noms('a = "/*";\nchat = new Personnage("chat");\nchat.|')).toContain('avancer')
  })
  test('objets après new, noms du programme ailleurs, rien dans un texte', () => {
    expect(noms('p = new |')).toEqual(OBJETS.map((o) => o.classe.nom))
    expect(noms('int âge = 3;\nvoid sauter() { }\n|')).toEqual(expect.arrayContaining(['âge', 'sauter', 'tangara', 'for', 'if']))
    expect(noms('tangara.écrire("p.|')).toEqual([])
    expect(noms('// tangara.|')).toEqual([])
  })
  test('ne double pas les parenthèses ni le point-virgule', () => {
    const s = 'tangara.écr(1);'
    expect(suggerer(s, 11)[0]!.insertion).toBe('écrire')
    expect(suggerer('tangara.', 8)[0]!.insertion).toBe('écrire(${1:"bonjour"});')
    expect(suggerer('x = écran.', 10)[1]!.insertion).toBe('récupérerLargeur()')
  })
  test('explication d\'un mot', () => {
    const s = 'c = new Personnage("chat"); c.avancer(10);'
    expect(expliquer(s, s.indexOf('avancer'), s.indexOf('avancer') + 7)!.titre).toBe('avancer(distance)')
  })
})

describe('chaque exemple de l\'aide fonctionne vraiment', () => {
  const cas = [
    ...OBJETS.flatMap(({ classe }) => [
      ...classe.constructeurs.map((c) => [`${classe.nom} : ${c.exemple}`, `${c.exemple};`]),
      ...classe.commandes.map((c) => [`${classe.nom}.${c.nom}`, `o = ${classe.constructeurs[0]!.exemple}; o.${c.exemple};`]),
    ]),
    ...FOURNIS.flatMap((f) => f.classe.commandes.map((c) => [`${f.nom}.${c.nom}`, `chat = new Personnage("chat"); ${f.nom}.${c.exemple};`])),
  ] as [string, string][]
  test.each(cas)('%s', (_, source) => {
    analyser(source)
    const b = new Banc().lancer(source, 3000)
    expect(b.erreurs).toEqual([])
    expect(b.etat).toBe('repos')
  })
})
