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
  /** Ce que l'exemple utilise, et que l'élève doit créer lui-même. */
  const avant: [RegExp, string][] = [
    [/\bmur\b/, 'mur = new Animation("chateau.png"); mur.définirPosition(400, 300);'],
    [/\bsol\b(?!\.png)/, 'sol = new Bloc("sol.png");'],
    [/\btémoin\)/, 'témoin = new Témoin();'],
    [/\broute\)/, 'route = new Chemin("route.png");'],
    [/\bsentier\)/, 'sentier = new Chemin("sentier.png");'],
    [/\boui\)/, 'oui = new NoeudTexte();'],
    [/\bsuite\)/, 'suite = new NoeudTableau();'],
    [/\bnotes\)/, 'notes = new Tableau(2);'],
    [/\bphoto,/, 'photo = new Photo(0, 0, 200, 150);'],
    [/\bmilo\b/, 'milo = new Personnage("garçon");'],
    [/\bmiaou\)/, 'miaou = new Son("miaou.wav");'],
    [/\bobjet\b/, 'objet = new Personnage("chien");'],
    [/\((liste|autres)\)/, '$1 = new Liste();'],
    [/\btextes\)/, 'textes = new Liste(); textes.ajouter("Tom");'],
  ]
  const preparer = (exemple: string) => avant.flatMap(([mot, code]) => (mot.test(exemple) ? [code.replace('$1', mot.exec(exemple)![1]!)] : [])).join(' ')
  const premier: Record<string, string> = {
    'Animation.afficherImage': 'o.ajouterImage("soleil.png", "jour");', 'Animation.supprimerImage': 'o.ajouterImage("soleil.png", "jour");',
    'Promeneur.afficherImage': 'o.ajouterImage("soleil.png", "jour");', 'Promeneur.supprimerImage': 'o.ajouterImage("soleil.png", "jour");',
    'Suiveur.afficherImage': 'o.ajouterImage("soleil.png", "jour");', 'Suiveur.supprimerImage': 'o.ajouterImage("soleil.png", "jour");',
    'NoeudTexte.récupérerFils': 'o.ajouterFils(new NoeudTexte());', 'NoeudTableau.récupérerFils': 'o.ajouterFils(new NoeudTableau());', 'NoeudTexte.chargerFichier': 'o.enregistrerFichier("arbre");', 'NoeudTableau.chargerFichier': 'o.enregistrerFichier("arbre");',
    'Variateur.définirEtat': 'o.ajouterEtat(50, "curseur-50.png");', 'Variateur.supprimerEtat': 'o.ajouterEtat(50, "curseur-50.png");',
    'Variateur.ajouterCommande': 'o.ajouterEtat(50, "curseur-50.png");', 'Variateur.supprimerCommandes': 'o.ajouterEtat(50, "curseur-50.png");',
    'Courbe.récupérerCoordonnéeX': 'o.ajouterPoint(1, 2);', 'Courbe.récupérerCoordonnéeY': 'o.ajouterPoint(1, 2);',
    'Liste.modifier': 'o.ajouter(new Hasard()); o.ajouter(new Hasard());', 'Liste.retirer': 'o.ajouter(objet);', 'Liste.récupérer': 'o.ajouter(new Hasard());', 'Liste.récupérerObjetSuivant': 'o.ajouter(new Hasard());',
  }
  const cas = [
    ...OBJETS.flatMap(({ classe }) => [
      ...classe.constructeurs.map((c) => [`${classe.nom} : ${c.exemple}`, `${preparer(c.exemple)} ${c.exemple};`]),
      ...classe.commandes.map((c) => [`${classe.nom}.${c.nom}`, `${preparer(`${c.exemple} ${classe.constructeurs[0]!.exemple}`)} o = ${classe.constructeurs[0]!.exemple}; ${premier[`${classe.nom}.${c.nom}`] ?? ''} o.${c.exemple};`]),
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
