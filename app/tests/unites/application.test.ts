import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { Application, BIENVENUE } from '../../src/interface/application'
import { sessionVide } from '../../src/principal/fichiers'
import type { Demarrage, Fichier, Pont, Reponse, Session } from '../../src/principal/pont'
import type { Annonce, Demande } from '../../src/moteur/protocole'

/** Faux ordinateur : un disque en mémoire, qu'on peut mettre en panne. */
class FauxPont {
  disque = new Map<string, string>()
  session: Session = sessionVide()
  panne = false
  demarrage: Partial<Demarrage> = {}
  fermeture: (() => Promise<void>) | null = null
  plein: boolean[] = []
  fiche = (chemin: string) => ({ chemin, nom: chemin.split('/').at(-1)! })
  demarrer = async (): Promise<Demarrage> => ({
    session: this.session, demande: null, mac: false, apresPanne: false,
    fichiers: this.session.ouverts.flatMap((o) => {
      const contenu = o.brouillon ?? this.disque.get(o.chemin)
      return contenu === undefined ? [] : [{ ...this.fiche(o.chemin), contenu, surDisque: o.surDisque, modifie: o.brouillon !== null }]
    }),
    ...this.demarrage,
  })
  lister = async () => [...this.disque.keys()].map(this.fiche)
  proposer = async (nom: string, pris: string[]) => {
    for (let n = 1; ; n++) {
      const chemin = `/p/${nom.replace('.tgr', '')}${n === 1 ? '' : `-${n}`}.tgr`
      if (!this.disque.has(chemin) && !pris.includes(chemin)) return this.fiche(chemin)
    }
  }
  choisir = async () => null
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
  pleinEcran = (actif: boolean) => void this.plein.push(actif)
  quitter = () => undefined
  surPleinEcran = () => undefined
  surFichier = () => undefined
  surFermeture = (suite: () => Promise<void>) => void (this.fermeture = suite)
}

let pont: FauxPont
let demandes: Demande[]
let annoncer: (a: Annonce) => void
const lancer = async () => {
  demandes = []
  const app = new Application(pont as unknown as Pont, (recevoir) => {
    annoncer = recevoir
    return { demander: (d) => void demandes.push(d), arreter: () => void demandes.push({ genre: 'arreter' }) }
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

describe('exécution', () => {
  const image = (programme: number, reste: Partial<Extract<Annonce, { genre: 'image' }>> = {}): Annonce => ({ genre: 'image', programme, etat: 'repos', messages: [], ligne: null, scene: null, ...reste })
  test('les images d\'un ancien programme sont ignorées', async () => {
    const app = await lancer()
    await app.nouveau('x = 1;')
    app.executer()
    const numero = (demandes.at(-1) as Extract<Demande, { genre: 'executer' }>).numero
    annoncer(image(numero - 1, { messages: [{ genre: 'message', texte: 'vieux' }] }))
    expect(app.etat.messages).toEqual([])
    expect(app.etat.marche).toBe('encours')
    annoncer({ genre: 'finProgramme', numero, erreur: null })
    annoncer(image(numero, { messages: [{ genre: 'info', texte: 'Programme terminé.' }] }))
    expect(app.etat).toMatchObject({ marche: 'repos', dit: 'Programme terminé', messages: [{ texte: 'Programme terminé.' }] })
  })
  test('une erreur suit son programme quand il change de nom', async () => {
    const app = await lancer()
    await app.nouveau('x = ;')
    await vi.advanceTimersByTimeAsync(1000)
    app.executer()
    const numero = (demandes.at(-1) as Extract<Demande, { genre: 'executer' }>).numero
    annoncer({ genre: 'finProgramme', numero, erreur: { titre: 't', aide: 'a', ligne: 1, debut: 0, fin: 1, correctif: null } })
    const fini = app.renommer(app.etat.actif!, 'jeu')
    await vi.advanceTimersByTimeAsync(50)
    await fini
    expect(app.etat.erreur!.chemin).toBe('/p/jeu.tgr')
    expect([...pont.disque.keys()]).toEqual(['/p/jeu.tgr'])
  })
  test('plein écran', async () => {
    const app = await lancer()
    app.passerEnPlein('ecran')
    expect(app.etat.plein).toBe('code')
    app.passerEnPlein(null)
    expect(pont.plein).toEqual([true, false])
  })
})
