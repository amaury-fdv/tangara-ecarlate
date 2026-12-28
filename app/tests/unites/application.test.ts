import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Application, BIENVENUE } from '../../src/interface/application'
import { sessionVide } from '../../src/principal/fichiers'
import type { Demarrage, Dossier, Exploration, Fichier, Pont, Reponse, Session } from '../../src/principal/pont'
import type { Annonce, Demande } from '../../src/moteur/protocole'

/** Faux ordinateur : un disque en mémoire, qu'on peut mettre en panne. */
class FauxPont {
  disque = new Map<string, string>()
  session: Session = { ...sessionVide(), disposition: { ...sessionVide().disposition, mode: 'avance' } }
  panne = false
  demarrage: Partial<Demarrage> = {}
  fermeture: (() => Promise<void>) | null = null
  plein: boolean[] = []
  racine = '/p'
  dossiers = new Set<string>()
  fiche = (chemin: string) => ({ chemin, nom: chemin.split('/').at(-1)!, dossier: chemin.slice(0, chemin.lastIndexOf('/')) })
  demarrer = async (): Promise<Demarrage> => ({
    session: this.session, demande: null, mac: false, dossierPerdu: false, apresPanne: false,
    fichiers: this.session.ouverts.flatMap((o) => {
      const contenu = o.brouillon ?? this.disque.get(o.chemin)
      return contenu === undefined ? [] : [{ ...this.fiche(o.chemin), contenu, surDisque: o.surDisque, modifie: o.brouillon !== null }]
    }),
    ...this.demarrage,
  })
  private lireDossier = (chemin: string): Dossier => ({
    ...this.fiche(chemin), lu: true,
    dossiers: [...this.dossiers].filter((d) => this.fiche(d).dossier === chemin).map(this.lireDossier),
    fichiers: [...this.disque.keys()].map(this.fiche).filter((f) => f.dossier === chemin),
  })
  explorer = async (): Promise<Exploration> => ({ racine: this.lireDossier(this.racine), probleme: null })
  choisirDossier = async () => {
    this.racine = '/autre'
    return true
  }
  creerDossier = async (dans: string, nom: string) => {
    this.dossiers.add(`${dans}/${nom}`)
    return { ok: true as const, valeur: this.fiche(`${dans}/${nom}`) }
  }
  creerFichier = async (dans: string, nom: string) => {
    const chemin = `${dans}/${nom}.tgr`
    if (this.disque.has(chemin)) return { ok: false as const, message: 'existe déjà' }
    this.disque.set(chemin, '')
    return { ok: true as const, valeur: this.fiche(chemin) }
  }
  proposer = async (dans: string, nom: string, pris: string[]) => {
    for (let n = 1; ; n++) {
      const chemin = `${dans}/${nom.replace('.tgr', '')}${n === 1 ? '' : `-${n}`}.tgr`
      if (!this.disque.has(chemin) && !pris.includes(chemin)) return this.fiche(chemin)
    }
  }
  lire = async (chemin: string): Promise<Reponse<Fichier>> => {
    const contenu = this.disque.get(chemin)
    return contenu === undefined ? { ok: false, message: 'absent' } : { ok: true, valeur: { ...this.fiche(chemin), contenu } }
  }
  enregistrer = async (chemin: string, contenu: string, creer: boolean) => {
    await new Promise((s) => setTimeout(s, 5))
    if (this.panne) return { ok: false as const, message: 'Plus de place.' }
    const cible = creer && this.disque.has(chemin) ? chemin.replace('.tgr', '-2.tgr') : chemin
    this.disque.set(cible, contenu)
    return { ok: true as const, valeur: this.fiche(cible) }
  }
  enregistrerSous = async () => null
  images = async (dossier: string) => [{ nom: 'a.png', source: `${dossier}/a.png`, largeur: 2, hauteur: 2 }]
  sons = async (dossier: string) => [{ nom: 'a.wav', source: `${dossier}/a.wav`, duree: 500 }]
  exportes: string[] = []
  nomDuJar = ''
  choisirJar = async (nom: string) => { this.nomDuJar = `${nom}.jar`; return { ok: true as const, valeur: null } }
  videosDemandees = async () => []
  exporter = async (contenu: string) => { this.exportes.push(contenu); return { ok: true as const, valeur: { chemin: `/${this.nomDuJar}`, nom: this.nomDuJar, dossier: '/', laisses: this.laisses } } }
  laisses: string[] = []
  renommer = async (chemin: string, nom: string, surDisque: boolean) => {
    const cible = `/p/${nom}.tgr`
    if (surDisque) {
      this.disque.set(cible, this.disque.get(chemin)!)
      this.disque.delete(chemin)
    }
    return { ok: true as const, valeur: this.fiche(cible) }
  }
  montrerDossier = async () => undefined
  garderSession = async (session: Session) => void (this.session = structuredClone(session))
  pret = () => undefined
  pleinEcran = (actif: boolean) => void this.plein.push(actif)
  quitter = () => undefined
  surPleinEcran = () => undefined
  surFichier = () => undefined
  surFermeture = (suite: () => Promise<void>) => void (this.fermeture = suite)
}

let pont: FauxPont
let demandes: Demande[]
let annoncer: (a: Annonce) => void
let perdre: (seul: boolean) => void
const lancer = async () => {
  demandes = []
  const app = new Application(pont as unknown as Pont, (recevoir, perdu) => {
    annoncer = recevoir
    perdre = perdu
    return { demander: (d) => void demandes.push(d), arreter: () => void demandes.push({ genre: 'arreter' }), fermer: () => undefined }
  })
  await app.demarrer()
  return app
}
beforeEach(() => {
  vi.useFakeTimers()
  pont = new FauxPont()
})
afterEach(() => vi.useRealTimers())

describe('enregistrement automatique', () => {
  test('un nouveau programme vide ne crée pas de fichier, le premier mot oui', async () => {
    const app = await lancer()
    expect(app.etat.actif).toBe(BIENVENUE)
    await app.nouveau()
    await vi.advanceTimersByTimeAsync(5000)
    expect(pont.disque.size).toBe(0)
    app.modifie(app.etat.actif!, 'int x = 1;')
    await vi.advanceTimersByTimeAsync(1000)
    expect([...pont.disque]).toEqual([['/p/sans-titre.tgr', 'int x = 1;']])
    expect(app.programmeActif!.enregistrement).toBe('enregistre')
  })
  test('écrire sans s\'arrêter n\'empêche pas d\'enregistrer', async () => {
    const app = await lancer()
    await app.nouveau()
    for (let n = 0; n < 40; n++) {
      app.modifie(app.etat.actif!, 'a'.repeat(n + 1))
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(pont.disque.get('/p/sans-titre.tgr')!.length).toBeGreaterThan(25)
  })
  test('disque plein : le texte est gardé à part, puis écrit quand le disque revient', async () => {
    let app = await lancer()
    await app.nouveau()
    pont.panne = true
    app.modifie(app.etat.actif!, 'précieux')
    await vi.advanceTimersByTimeAsync(1000)
    expect(app.programmeActif!.enregistrement).toBe('echec')
    const fermeture = app.fermer(app.etat.actif!)
    await vi.advanceTimersByTimeAsync(50)
    await fermeture
    expect(app.programmeActif!.contenu).toBe('précieux')
    expect(pont.session.ouverts[0]!.brouillon).toBe('précieux')
    pont.panne = false
    pont.session.reglages.rouvrir = false
    app = await lancer()
    expect(app.programmeActif!.contenu).toBe('précieux')
    await vi.advanceTimersByTimeAsync(1000)
    expect(pont.disque.get('/p/sans-titre.tgr')).toBe('précieux')
  })
  test('disque de retour : l\'enregistrement repart tout seul', async () => {
    const app = await lancer()
    await app.nouveau()
    pont.panne = true
    app.modifie(app.etat.actif!, 'x')
    await vi.advanceTimersByTimeAsync(1000)
    pont.panne = false
    await vi.advanceTimersByTimeAsync(6000)
    expect(pont.disque.get('/p/sans-titre.tgr')).toBe('x')
  })
  test('fermer Tangara juste après une frappe ne perd rien', async () => {
    const app = await lancer()
    await app.nouveau()
    app.modifie(app.etat.actif!, 'dernier mot')
    const fini = pont.fermeture!()
    await vi.advanceTimersByTimeAsync(50)
    await fini
    expect(pont.disque.get('/p/sans-titre.tgr')).toBe('dernier mot')
  })
  test('écrire pendant l\'enregistrement ne perd pas les dernières lettres', async () => {
    const app = await lancer()
    await app.nouveau()
    const chemin = app.etat.actif!
    app.modifie(chemin, 'a')
    void app.enregistrer(chemin)
    await vi.advanceTimersByTimeAsync(2)
    app.modifie(chemin, 'ab')
    await vi.advanceTimersByTimeAsync(2000)
    expect(pont.disque.get(chemin)).toBe('ab')
    expect(app.programmeActif!.enregistrement).toBe('enregistre')
  })
  test('nom pris entre-temps, et frappe pendant la création', async () => {
    const app = await lancer()
    await app.nouveau()
    pont.disque.set('/p/sans-titre.tgr', 'à quelqu\'un d\'autre')
    app.modifie('/p/sans-titre.tgr', 'à moi')
    void app.enregistrer('/p/sans-titre.tgr')
    await vi.advanceTimersByTimeAsync(2)
    app.modifie('/p/sans-titre.tgr', 'à moi aussi')
    await vi.advanceTimersByTimeAsync(3000)
    expect(pont.disque.get('/p/sans-titre.tgr')).toBe('à quelqu\'un d\'autre')
    expect(pont.disque.get('/p/sans-titre-2.tgr')).toBe('à moi aussi')
    expect(app.etat.onglets).toEqual([BIENVENUE, '/p/sans-titre-2.tgr'])
  })
})

describe('démarrage', () => {
  test('rouvre le dernier programme, sauf si le réglage est coupé', async () => {
    pont.disque.set('/p/a.tgr', 'a')
    let app = await lancer()
    await app.ouvrir('/p/a.tgr')
    await vi.advanceTimersByTimeAsync(500)
    app = await lancer()
    expect(app.etat.actif).toBe('/p/a.tgr')
    expect(app.etat.reprise).toBe('/p/a.tgr')
    app.regler({ rouvrir: false })
    await vi.advanceTimersByTimeAsync(500)
    app = await lancer()
    expect(app.etat.onglets).toEqual([BIENVENUE])
  })
  test('un fichier modifié ailleurs est repris, sans écraser ce que l\'élève écrit', async () => {
    pont.disque.set('/p/a.tgr', 'a')
    const app = await lancer()
    await app.ouvrir('/p/a.tgr')
    pont.disque.set('/p/a.tgr', 'b')
    await app.revenir()
    expect(app.programmeActif!.contenu).toBe('b')
    app.modifie('/p/a.tgr', 'moi')
    pont.disque.set('/p/a.tgr', 'c')
    await app.revenir()
    expect(app.programmeActif!.contenu).toBe('moi')
  })
})

describe('explorateur', () => {
  test('créer un dossier puis un fichier dedans, sans doublon', async () => {
    const app = await lancer()
    await app.nommer('dossier')
    expect(app.etat.saisie).toEqual({ genre: 'dossier', dans: '/p' })
    await app.creer('Jeux')
    expect(app.etat).toMatchObject({ saisie: null, cible: '/p/Jeux' })
    await app.nommer('fichier')
    expect(app.estDeplie('/p/Jeux')).toBe(true)
    // Entrée puis la perte du clavier : une seule création.
    await Promise.all([app.creer('balle'), app.creer('balle')])
    expect([...pont.disque.keys()]).toEqual(['/p/Jeux/balle.tgr'])
    expect(app.etat.actif).toBe('/p/Jeux/balle.tgr')
    await app.nommer('fichier')
    expect(await app.creer('balle')).toBe('existe déjà')
    expect(app.etat.saisie).not.toBeNull()
    expect(await app.creer('  ')).toBeNull()
    expect(app.etat.saisie).toBeNull()
  })
  test('un nouveau programme va dans le dossier du programme affiché', async () => {
    pont.dossiers.add('/p/Jeux')
    pont.disque.set('/p/Jeux/a.tgr', 'a')
    const app = await lancer()
    await app.ouvrir('/p/Jeux/a.tgr')
    expect(app.estDeplie('/p/Jeux')).toBe(true)
    await app.nouveau()
    expect(app.etat.actif).toBe('/p/Jeux/sans-titre.tgr')
    app.toutReplier()
    expect([app.estDeplie('/p'), app.estDeplie('/p/Jeux')]).toEqual([true, false])
  })
  test('ouvrir un autre dossier enregistre et range les onglets', async () => {
    const app = await lancer()
    await app.nouveau()
    app.modifie(app.etat.actif!, 'pas perdu')
    const fini = app.ouvrirDossier()
    await vi.advanceTimersByTimeAsync(100)
    await fini
    expect(pont.disque.get('/p/sans-titre.tgr')).toBe('pas perdu')
    expect(app.etat).toMatchObject({ onglets: [BIENVENUE], actif: BIENVENUE, racine: { chemin: '/autre' } })
    await vi.advanceTimersByTimeAsync(500)
    expect(pont.session.dossier).toBe('/autre')
  })
  test('ouvrir un autre dossier ne ferme pas un programme impossible à enregistrer', async () => {
    const app = await lancer()
    await app.nouveau()
    pont.panne = true
    app.modifie(app.etat.actif!, 'précieux')
    const fini = app.ouvrirDossier()
    await vi.advanceTimersByTimeAsync(100)
    await fini
    expect(app.etat.programmes['/p/sans-titre.tgr']!.contenu).toBe('précieux')
    expect(app.etat.onglets).toContain('/p/sans-titre.tgr')
  })
})

describe('exécution', () => {
  const image = (programme: number, reste: Partial<Extract<Annonce, { genre: 'image' }>> = {}): Annonce => ({ genre: 'image', programme, placement: 0, etat: 'repos', messages: [], ligne: null, titre: null, dialogue: null, clavier: false, scene: null, sons: null, ...reste })
  test('les images d\'un ancien programme sont ignorées', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    app.executer()
    const numero = (demandes.at(-1) as Extract<Demande, { genre: 'executer' }>).numero
    annoncer(image(numero - 1, { messages: [{ genre: 'message', texte: 'vieux' }] }))
    expect(app.etat.console.map((e) => e.texte)).toEqual(['Exécution de sans-titre.tgr'])
    expect(app.etat.marche).toBe('encours')
    annoncer({ genre: 'finProgramme', numero, erreur: null })
    annoncer(image(numero, { messages: [{ genre: 'info', texte: 'Programme terminé.' }] }))
    expect(app.etat).toMatchObject({ marche: 'repos', dit: 'Programme terminé', bas: 'console', console: [{ genre: 'info' }, { genre: 'info', texte: 'Programme terminé.' }] })
  })
  test('une erreur suit son programme quand il change de nom', async () => {
    const app = await lancer()
    await app.nouveau('x = ;')
    await vi.advanceTimersByTimeAsync(1000)
    app.executer()
    const numero = (demandes.at(-1) as Extract<Demande, { genre: 'executer' }>).numero
    annoncer({ genre: 'finProgramme', numero, erreur: { titre: 't', aide: 'a', ligne: 1, debut: 0, fin: 1, correctif: null, objet: null, extrait: { texte: '', debut: 0, fin: 0 } } })
    const fini = app.renommer(app.etat.actif!, 'jeu')
    await vi.advanceTimersByTimeAsync(50)
    await fini
    expect(app.etat.erreur!.chemin).toBe('/p/jeu.tgr')
    expect([...pont.disque.keys()]).toEqual(['/p/jeu.tgr'])
  })
  test('le mode simplifié montre un programme, et garde tout ce qui tourne', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    app.executer()
    await vi.advanceTimersByTimeAsync(10)
    app.ouvrirFiche('Personnage')
    const avant = demandes.length
    await app.changerMode('simplifie')
    expect(app.programmeActif!.contenu).toBe('x = 1;')
    expect(app.etat).toMatchObject({ mode: 'simplifie', plein: true, marche: 'encours' })
    // Échap quitte le plein écran, pas le mode.
    app.passerEnPlein(false)
    expect(app.etat.mode).toBe('simplifie')
    await app.changerMode('avance')
    expect(demandes).toHaveLength(avant)
    expect(pont.plein).toEqual([true, false])
  })
  test('sans programme, le mode simplifié attend la première commande', async () => {
    const app = await lancer()
    await app.changerMode('simplifie')
    expect(app.programmeActif).toBeNull()
    await Promise.all([app.essayer('a = 1'), app.essayer('b = 2')])
    expect(app.programmeActif!.nom).toBe('sans-titre.tgr')
    expect(app.etat).toMatchObject({ mode: 'simplifie', commandes: [{ texte: 'a = 1' }, { texte: 'b = 2' }] })
    expect(demandes.filter((d) => d.genre === 'commande')).toHaveLength(2)
  })
  test('ce que le mode simplifié ne montre pas ouvre le mode avancé', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    for (const partir of [() => app.montrerAide(), () => app.ouvrirFiche('Texte'), () => app.nouveau('y = 2;'), () => app.nommer('dossier')]) {
      await app.changerMode('simplifie')
      await partir()
      expect(app.etat).toMatchObject({ mode: 'avance', plein: false })
    }
  })
  test('Tangara rouvre dans le même mode, avec les mêmes largeurs', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    app.reglerColonne('cote', 300)
    app.reglerColonne('ecran', 500)
    app.rangerEcran(true)
    await app.changerMode('simplifie')
    await vi.advanceTimersByTimeAsync(2000)
    const suite = await lancer()
    expect(suite.etat).toMatchObject({ mode: 'simplifie', largeurCote: 300, largeurEcran: 500, ecranRange: true })
    expect(suite.etat).toMatchObject({ plein: true, reprise: null })
  })
  test('une question rouvre l\'écran rangé', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    app.executer()
    app.rangerEcran(true)
    const programme = demandes.findLast((d) => d.genre === 'executer')!.numero
    const image: Annonce = { genre: 'image', programme, placement: 0, etat: 'encours', messages: [], ligne: 1, titre: null, dialogue: null, clavier: false, scene: null, sons: null }
    annoncer(image)
    expect(app.etat.ecranRange).toBe(true)
    annoncer({ ...image, dialogue: { id: 1, texte: '?', boutons: ['Oui'] } })
    expect(app.etat.ecranRange).toBe(false)
  })
})

test('un programme qui s\'arrête de lui-même dit pourquoi', async () => {
  const app = await lancer()
  await app.nouveau('x = 1;')
  app.executer()
  perdre(false)
  expect(app.etat.console).toHaveLength(1)
  app.executer()
  perdre(true)
  expect(app.etat.console.at(-1)).toMatchObject({ genre: 'erreur', texte: expect.stringContaining('trop de mémoire') })
  expect(app.etat).toMatchObject({ marche: 'repos', bas: 'console' })
})

describe('mode construction', () => {
  const texte = { genre: 'texte' as const, id: 1, nom: 't', classe: 'Texte', x: 10, y: 20, largeur: 50, hauteur: 30, texte: 'a', tailleTexte: 20, couleur: '#000000', largeurTexte: 100, rogne: false, main: false }
  const image = (placement: number, x: number, ligne: number | null = null): Annonce => ({ genre: 'image', programme: 0, placement, etat: 'pause', messages: [], ligne, titre: null, dialogue: null, clavier: false, sons: null, scene: [{ ...texte, x }] })
  const enConstruction = async (source: string) => {
    const app = await lancer()
    await app.nouveau(source)
    app.editeur = { modifier: (chemin, m) => app.modifie(chemin, [...m].reverse().reduce((s, x) => s.slice(0, x.debut) + x.texte + s.slice(x.fin), app.programmeActif!.contenu)), remplacer: () => undefined, retenir: () => undefined, viser: () => undefined, montrerLigne: () => undefined, nePlusViser: () => undefined }
    app.executer()
    const numero = demandes.findLast((d) => d.genre === 'executer')!.numero
    const recevoir = (a: Annonce) => annoncer(a.genre === 'image' ? { ...a, programme: numero } : a)
    recevoir(image(0, 10, 3))
    app.construire()
    expect(app.etat.construction).toBe(false)
    await app.changerMode('simplifie')
    app.construire()
    return { app, recevoir, numero }
  }
  const place = (x: number) => ({ x, y: 20, largeur: 50, hauteur: 30 })

  test('une image en retard ne fait pas reculer l\'objet', async () => {
    const { app, recevoir } = await enConstruction('t = new Texte("a");')
    app.placer(1, place(100))
    const premier = demandes.findLast((d) => d.genre === 'placer')!.numero
    app.placer(1, place(110), true)
    recevoir(image(premier, 100))
    expect(app.etat.scene[0]!.x).toBe(110)
    recevoir(image(premier + 5, 111))
    expect(app.etat.scene[0]!.x).toBe(111)
  })
  test('les flèches ne remplissent pas l\'historique', async () => {
    const { app } = await enConstruction('')
    for (let x = 11; x < 20; x++) app.placer(1, place(x), true)
    expect(app.etat.commandes.map((c) => c.texte)).toEqual(['t.définirPosition(19, 20);'])
  })
  test('écrire dans le programme en pause décale la ligne et l\'erreur qui suivent', async () => {
    const source = 't = new Texte("a");\n// rien\ntangara.attendre(100);\nt.avancé(3);'
    const { app, recevoir, numero } = await enConstruction(source)
    app.placer(1, place(100))
    app.mettreDansLeProgramme()
    expect(app.etat.ligne).toBe(4)
    recevoir(image(9999, 100, 3))
    expect(app.etat.ligne).toBe(4)
    app.quitterConstruction()
    const debut = source.indexOf('avancé')
    const erreur = { titre: '', aide: '', ligne: 4, debut, fin: debut + 6, correctif: { debut, fin: debut + 6, texte: 'avancer' }, objet: null, extrait: { texte: '', debut: 0, fin: 0 } }
    recevoir({ genre: 'finProgramme', numero, erreur })
    recevoir({ ...image(9999, 100), messages: [{ genre: 'erreur', texte: '', ligne: 4, dans: 'programme', erreur }] } as Annonce)
    expect(app.etat.console.at(-1)).toMatchObject({ ligne: 5, passee: false })
    await app.corriger(app.etat.console.at(-1)!)
    expect(app.etat.console.at(-1)!.passee).toBe(true)
    expect(app.programmeActif!.contenu).toBe('t = new Texte("a");\nt.définirPosition(100, 20);\n// rien\ntangara.attendre(100);\nt.avancer(3);')
  })
  test('« Annuler » rend la correction proposée', async () => {
    const { app } = await enConstruction('t.avancé(3);')
    app.quitterConstruction()
    const chemin = app.programmeActif!.chemin
    const programme = demandes.findLast((d) => d.genre === 'executer')!.numero
    const erreur = { titre: '', aide: '', ligne: 1, debut: 2, fin: 8, correctif: { debut: 2, fin: 8, texte: 'avancer' }, objet: null, extrait: { texte: '', debut: 0, fin: 0 } }
    annoncer({ genre: 'image', programme, placement: 0, etat: 'repos', messages: [{ genre: 'erreur', texte: '', ligne: 1, dans: 'programme', erreur }], ligne: null, titre: null, dialogue: null, clavier: false, scene: null, sons: null } as unknown as Annonce)
    const peut = () => app.peutCorriger(app.etat.console.at(-1)!)
    expect(peut()).toBe(true)
    app.modifie(chemin, 't.avancer(3);')
    expect(peut()).toBe(false)
    app.modifie(chemin, 't.avancé(3);')
    expect(peut()).toBe(true)
    // Écrire au-dessus ne l'enlève pas : elle suit sa ligne.
    app.modifie(chemin, '// un\n// deux\nt.avancé(3);')
    expect([peut(), app.ligneDe(app.etat.console.at(-1)!)]).toEqual([true, 3])
    await app.corriger(app.etat.console.at(-1)!)
    expect(app.programmeActif!.contenu).toBe('// un\n// deux\nt.avancer(3);')
    expect(peut()).toBe(false)
  })
  test('Exécuter rouvre l\'écran rangé, en mode avancé', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    app.rangerEcran(true)
    app.executer()
    expect(app.etat.ecranRange).toBe(false)
  })
  test('nouveau fichier en mode simplifié : on y reste, avec un écran vide', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    const premier = app.programmeActif!.chemin
    await app.changerMode('simplifie')
    await app.nouveau()
    expect([app.etat.mode, app.programmeActif, app.etat.bas]).toEqual(['simplifie', null, 'commandes'])
    await app.essayer('y = 2')
    expect([app.etat.mode, app.programmeActif!.chemin === premier, app.programmeActif!.contenu]).toEqual(['simplifie', false, ''])
    expect(app.etat.programmes[premier]!.contenu).toBe('x = 1;')
  })
  test('« Vers le programme » n\'est proposé que pour ce qu\'un programme accepte', async () => {
    const app = await lancer()
    await app.nouveau('')
    for (const [commande, utile] of [['2 + 3 * 4', false], ['t = new Texte("a")', true]] as const) {
      app.essayer(commande)
      const { numero } = demandes.findLast((d) => d.genre === 'commande')!
      annoncer({ genre: 'finCommande', numero, erreur: null })
      expect(app.etat.commandes.find((c) => c.id === numero)!.reussie, commande).toBe(utile)
    }
  })
  test('passer en mode avancé relance le programme, et rend sa taille au panneau du bas', async () => {
    const { app } = await enConstruction('')
    expect(app.etat).toMatchObject({ construction: true, tailleBas: 'replie' })
    await app.changerMode('avance')
    expect(app.etat).toMatchObject({ construction: false, tailleBas: 'normal' })
    expect(demandes.findLast((d) => d.genre !== 'images')).toEqual({ genre: 'construire', actif: false })
  })
})

describe('documentation', () => {
  /** L'enregistrement attend le disque : il faut faire avancer l'horloge simulée. */
  const finir = async (suite: Promise<unknown>) => {
    await vi.advanceTimersByTimeAsync(1000)
    await suite
  }
  test('lire une fiche ne dérange pas le programme qui tourne', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    const chemin = app.etat.actif!
    app.executer()
    const avant = demandes.length
    app.ouvrirFiche('Personnage')
    expect(app.programmeActif).toBeNull()
    await app.ouvrir(chemin)
    expect(demandes.length).toBe(avant)
    expect(app.etat.marche).toBe('encours')

    // Fermer le programme pendant qu'on lit la fiche vide bien l'écran.
    app.ouvrirFiche('Texte')
    await finir(app.fermer(chemin))
    expect(demandes.at(-1)).toMatchObject({ genre: 'executer', source: '' })
  })
  test('un autre programme a toujours un écran vide', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    const premier = app.etat.actif!
    app.ouvrirFiche('Personnage')
    await app.nouveau('y = 1;')
    const second = app.etat.actif!
    const compter = () => demandes.filter((d) => d.genre === 'executer').length
    const n = compter()
    await finir(app.fermer(second))
    await app.ouvrir(premier)
    expect(compter()).toBeGreaterThan(n)
  })
  test('une fiche ouverte ne casse pas la session', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    app.ouvrirFiche('Personnage')
    await finir(app.toutEnregistrer())
    expect(pont.session.ouverts).toHaveLength(1)
    expect((await lancer()).programmeActif?.contenu).toBe('x = 1;')
  })
})

test('exporter demande un cadre, et peut l\'écrire', async () => {
  const app = await lancer()
  await app.nouveau('x = 1;')
  app.editeur = { modifier: (chemin, m) => app.modifie(chemin, m.reduce((s, x) => s.slice(0, x.debut) + x.texte + s.slice(x.fin), app.programmeActif!.contenu)), remplacer: () => undefined, retenir: () => undefined, viser: () => undefined, montrerLigne: () => undefined, nePlusViser: () => undefined }
  await app.exporter()
  expect([app.etat.cadreManquant, pont.exportes]).toEqual([true, []])
  await app.exporterAvecCadre()
  expect(app.etat.cadreManquant).toBe(false)
  expect(app.etat.avis).not.toContain('Attention')
  pont.laisses = ['long.wav']
  await app.exporter()
  expect(app.etat.avis).toContain('il n\'a pas long.wav : au-delà de 100 Mo')
  expect(pont.exportes.slice(0, 1)).toEqual(['cadre = new Cadre();\ncadre.définirLargeur(640);\ncadre.définirHauteur(480);\n\nx = 1;'])
})
