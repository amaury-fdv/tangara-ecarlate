import { mkdir, mkdtemp, readFile, rm, writeFile, truncate } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { SONS_DEMO } from '../../src/aide/sons'
import { lireSon } from '../../src/principal/fichiers'
import { enregistrerSon, sonsDuDossier, sonsPourJar } from '../../src/principal/sons'
import { couperWav, ecrireWav, lireWav, mesurerWav } from '../../src/principal/wav'
import { Banc, erreur } from './aide'

const MIAOU = join(import.meta.dirname, '../../src/ressources/sons/miaou.wav')

describe('objet Son', () => {
  const commande = (b: Banc, source: string, ms = 50) => b.demander({ genre: 'commande', source, numero: 1 }).passer(ms)

  test('écouter recommence, pause garde la place, arrêter l\'oublie', () => {
    const b = new Banc().lancer('s = new Son("miaou"); s.écouter();')
    expect(b.sons).toMatchObject([{ numero: 1, depuis: 0, fin: 849, volume: 1 }])
    commande(b, 's.écouter()')
    expect(b.sons).toMatchObject([{ numero: 2, depuis: 0 }])
    b.passer(150)
    commande(b, 's.pause()')
    expect(b.sons).toEqual([])
    b.passer(5000)
    commande(b, 's.pause()')
    expect(b.sons).toHaveLength(1)
    expect(b.sons[0]!.depuis).toBeGreaterThan(150)
    expect(b.sons[0]!.depuis).toBeLessThan(300)
    commande(b, 's.pause(); s.arrêter(); s.écouter()')
    expect(b.sons).toMatchObject([{ depuis: 0 }])
    commande(b, 's.pause(); s.écouter()')
    expect(b.sons[0]!.depuis).toBeGreaterThan(0)
    expect(b.erreurs).toEqual([])
  })
  test('un son fini n\'a pas de pause', () => {
    const b = new Banc().lancer('s = new Son("miaou.wav"); s.écouter();', 1000)
    commande(b, 's.pause()')
    expect(b.journal.filter((m) => m.genre === 'avertissement').map((m) => m.texte)).toEqual(['s ne joue pas : il n\'y a rien à mettre en pause.'])
  })
  test('le volume change pendant que le son joue', () => {
    const b = new Banc().lancer('s = new Son("miaou"); s.définirGain(10); s.écouter();')
    expect(b.sons[0]!.volume).toBeCloseTo(1.995, 2)
    const { numero } = b.sons[0]!
    commande(b, 's.définirGain(-5)')
    expect(b.sons[0]).toMatchObject({ numero, volume: 0.25 })
    commande(b, 's.rendreMuet(true)')
    expect(b.sons[0]!.volume).toBe(0)
    commande(b, 's.rendreMuet(false); s.définirGain(-99)')
    expect(b.sons[0]!.volume).toBe(0)
  })
  test('le silence pendant une pause, puis la suite', () => {
    const b = new Banc().lancer('s = new Son("miaou"); s.écouter(); tangara.attendre(500);', 200)
    b.demander({ genre: 'pause' }).passer(3000)
    expect(b.sons).toEqual([])
    b.demander({ genre: 'reprendre' }).passer(20)
    expect(b.sons).toHaveLength(1)
    expect(b.sons[0]!.depuis).toBeGreaterThan(150)
    expect(b.sons[0]!.depuis).toBeLessThan(260)
    b.demander({ genre: 'construire', actif: true }).passer(100)
    expect(b.sons).toEqual([])
    b.demander({ genre: 'construire', actif: false }).passer(20)
    expect(b.sons).toHaveLength(1)
    commande(b, 'tangara.pause()')
    expect(b.sons).toEqual([])
    commande(b, 'tangara.reprendre()')
    expect(b.sons).toHaveLength(1)
  })
  test('un son commencé et fini avant l\'affichage s\'entend quand même en entier', () => {
    const b = new Banc()
    b.accuser = false
    b.lancer('a = 1; tangara.écrire(a);')
    b.demander({ genre: 'commande', source: 's = new Son("miaou"); s.écouter()', numero: 1 }).passer(1200)
    expect(b.sons).toEqual([])
    b.accuser = true
    b.demander({ genre: 'imageAffichee' }).passer(20)
    expect(b.sons).toMatchObject([{ depuis: 0, fin: 849 }])
  })
  test('tout se tait quand le programme s\'arrête, recommence, ou quand l\'élève le veut', () => {
    for (const demande of [{ genre: 'arreter' }, { genre: 'effacerEcran' }, { genre: 'couperSons' }, { genre: 'executer', source: 'x = 1;', numero: 2 }] as const) {
      const b = new Banc().lancer('s = new Son("miaou"); s.écouter();')
      expect(b.sons).toHaveLength(1)
      b.demander(demande).passer(50)
      expect(b.sons, demande.genre).toEqual([])
    }
  })
  test('couper le début et la fin', () => {
    const b = new Banc().lancer('s = new Son("miaou"); s.supprimerAvant(200); s.supprimerAprès(300); s.écouter();')
    expect(b.sons).toMatchObject([{ depuis: 200, fin: 500 }])
    commande(b, 's.écouterDepuis(100)')
    expect(b.sons).toMatchObject([{ depuis: 300, fin: 500 }])
    expect(erreur('s = new Son("miaou"); s.supprimerAvant(200); s.supprimerAvant(700);').titre).toBe('le son est plus court : il dure 649')
    expect(erreur('s = new Son("miaou"); s.écouterDepuis(-1);').titre).toBe('ce moment n\'existe pas')
    commande(b, 's.supprimerAprès(0); s.écouter()')
    expect(b.fins.at(-1)!.erreur).toBeNull()
  })
  test('sauvegarder écrit la partie gardée, et demande avant de remplacer', () => {
    const b = new Banc().lancer('s = new Son("miaou"); s.supprimerAvant(200); s.sauvegarderSon("court"); t = new Son("court.wav"); t.écouter();')
    expect(b.sonsEcrits).toMatchObject([{ nom: 'court.wav', debut: 200, fin: 849 }])
    expect(b.sons).toMatchObject([{ source: 'court.wav', depuis: 0, fin: 649 }])
    b.reponse = 1
    commande(b, 's.sauvegarderSon("COURT.wav")')
    expect(b.dialogues).toEqual(['Le son COURT.wav existe déjà. Le remplacer ?'])
    expect(b.sonsEcrits).toHaveLength(1)
  })
  test('les erreurs disent quoi faire', () => {
    expect(erreur('s = new Son(); s.écouter();')).toMatchObject({ titre: 'ce son est vide', aide: expect.stringContaining('s.chargerSon("miaou.wav")') })
    expect(erreur('s = new Son("miao");').aide).toBe('Tu voulais peut-être écrire "miaou.wav".')
    expect(erreur('s = new Son("chanson.mp3");').aide).toBe('Choisis un son dont le nom finit par .wav.')
    expect(erreur('s = new Son("miaou"); s.sauvegarderSon("../b");').titre).toContain('ne peut pas être un nom de son')
    expect(erreur('s = new Son("miaou"); s.sauvegarderSon("a.mp3");').titre).toContain('.mp3')
    expect(erreur('while (true) { s = new Son("miaou"); s.écouter(); }').titre).toBe('il y a trop de sons en même temps')
    const abime = new Banc().demander({ genre: 'images', numero: 0, images: [], sons: [{ nom: 'x.wav', source: '', duree: 0, abimee: true }] }).lancer('s = new Son("x");')
    expect(abime.erreurs[0]!.titre).toBe('le son "x.wav" est abîmé')
  })
})

describe('micro', () => {
  test('enregistrer, arrêter, écouter', () => {
    const b = new Banc().lancer('v = new Son(); v.enregistrer(); tangara.attendre(1000); v.arrêter(); v.écouter();', 2000)
    expect(b.erreurs).toEqual([])
    expect(b.micro).toEqual(['commencer', 'finir'])
    expect(b.sons).toMatchObject([{ source: 'micro:1', depuis: 0, fin: 3000 }])
  })
  test('les autres commandes finissent d\'abord l\'enregistrement', () => {
    const debut = 'v = new Son(); v.enregistrer(); tangara.attendre(1000);'
    const b = new Banc().lancer(`${debut} v.écouter();`, 2000)
    expect(b.micro).toEqual(['commencer', 'finir'])
    expect(b.sons).toMatchObject([{ source: 'micro:1' }])
    expect(new Banc().lancer(`${debut} v.sauvegarderSon("voix");`, 2000).sonsEcrits).toMatchObject([{ nom: 'voix.wav', source: 'micro:1', fin: 3000 }])
    // Une erreur qui arrive après l'attente montre la bonne ligne.
    const rate = new Banc().lancer(`${debut}\nv.supprimerAvant(9000);\nx = 1;`, 2000)
    expect(rate.erreurs).toMatchObject([{ ligne: 2, titre: 'le son est plus court : il dure 3000' }])
  })
  test('sans micro, le programme continue et l\'élève sait pourquoi', () => {
    const b = new Banc()
    b.problemeMicro = 'Pas de micro.'
    b.lancer('v = new Son(); v.enregistrer(); v.arrêter(); tangara.écrire("suite");', 500)
    expect(b.messages).toEqual(['Pas de micro.', 'suite'])
    expect(b.micro).toEqual(['commencer'])
  })
  test('le micro se ferme quand le programme s\'arrête ou recommence', () => {
    for (const demande of [{ genre: 'arreter' }, { genre: 'executer', source: 'x = 1;', numero: 2 }] as const) {
      const b = new Banc().lancer('v = new Son(); v.enregistrer(); tangara.attendre(9000);', 100)
      b.demander(demande).passer(50)
      expect(b.micro).toEqual(['commencer', 'abandonner'])
    }
  })
  test('le programme est fini : fermer le micro garde ce qu\'il a entendu', () => {
    for (const [fin, messages] of [['', 0], ['x = inconnu;', 1]] as const) {
      const b = new Banc().lancer(`v = new Son(); v.enregistrer(); ${fin}`, 1000)
      b.demander({ genre: 'fermerMicro', probleme: null }).passer(50)
      expect(b.micro).toEqual(['commencer', 'finir'])
      b.demander({ genre: 'commande', source: 'v.écouter()', numero: 1 }).passer(50)
      expect(b.sons).toMatchObject([{ source: 'micro:1' }])
      // Un deuxième clic, trop tard, ne fait rien.
      b.demander({ genre: 'fermerMicro', probleme: 'perdu' }).passer(50)
      expect([b.micro.length, b.messages.length]).toEqual([2, messages])
    }
  })
  test('micro débranché : ce qui précède est gardé, et le programme continue', () => {
    const b = new Banc().lancer('v = new Son(); v.enregistrer(); tangara.attendre(1000); v.arrêter(); v.écouter(); tangara.écrire("suite");', 500)
    b.demander({ genre: 'fermerMicro', probleme: 'Le micro ne répond plus.' }).passer(1000)
    expect(b.micro).toEqual(['commencer', 'finir'])
    expect(b.messages).toEqual(['Le micro ne répond plus.', 'suite'])
    expect(b.sons).toMatchObject([{ source: 'micro:1' }])
  })
  test('deux minutes au maximum, un seul enregistrement à la fois', () => {
    const b = new Banc().lancer('v = new Son(); v.enregistrer();', 119_000)
    expect(b.micro).toEqual(['commencer'])
    b.demander({ genre: 'commande', source: 'v.enregistrer()', numero: 1 }).passer(50)
    b.demander({ genre: 'commande', source: 'w = new Son(); w.enregistrer()', numero: 2 }).passer(50)
    expect(b.micro).toEqual(['commencer'])
    expect(b.fins.at(-1)!.erreur!.titre).toBe('le micro sert déjà à un autre son')
    b.passer(2000)
    expect(b.micro).toEqual(['commencer', 'finir'])
    b.demander({ genre: 'commande', source: 'v.écouter()', numero: 3 }).passer(50)
    expect(b.sons).toMatchObject([{ source: 'micro:1' }])
  })
})

describe('fichiers .wav', () => {
  /** Un fichier fait à la main, pour chaque genre de mesure. */
  const fabriquer = (format: number, bits: number, mesures: Buffer, { canaux = 1, avant = Buffer.alloc(0), longueur = mesures.length } = {}) => {
    const fmt = Buffer.alloc(24)
    fmt.write('fmt ')
    fmt.writeUInt32LE(16, 4)
    fmt.writeUInt16LE(format, 8)
    fmt.writeUInt16LE(canaux, 10)
    fmt.writeUInt32LE(8000, 12)
    fmt.writeUInt32LE((8000 * canaux * bits) / 8, 16)
    fmt.writeUInt16LE((canaux * bits) / 8, 20)
    fmt.writeUInt16LE(bits, 22)
    const data = Buffer.alloc(8)
    data.write('data')
    data.writeUInt32LE(longueur, 4)
    return Buffer.concat([Buffer.from('RIFF\0\0\0\0WAVE'), fmt, avant, data, mesures])
  }
  const reels = Buffer.alloc(12)
  ;[0.5, -1, 7].forEach((v, n) => reels.writeFloatLE(v, n * 4))

  test('chaque genre de mesure donne les mêmes nombres', () => {
    const lus = (...a: Parameters<typeof fabriquer>) => [...lireWav(fabriquer(...a))!.mesures]
    expect(lus(1, 8, Buffer.from([128, 0, 255]))).toEqual([0, -32768, 32512])
    expect(lus(1, 16, Buffer.from([1, 0, 0, 0x80]))).toEqual([1, -32768])
    expect(lus(1, 24, Buffer.from([9, 1, 0, 9, 0, 0x80]))).toEqual([1, -32768])
    expect(lus(1, 32, Buffer.from([9, 9, 1, 0]))).toEqual([1])
    expect(lus(3, 32, reels)).toEqual([16384, -32768, 32767])
    // Valeurs des tables de la norme G.711.
    expect(lus(7, 8, Buffer.from([0x00, 0x80, 0xff, 0x7f, 0x8f]))).toEqual([-32124, 32124, 0, 0, 16764])
    expect(lus(6, 8, Buffer.from([0xd5, 0x55, 0xaa, 0x2a, 0x80]))).toEqual([8, -8, 32256, -32256, 5504])
  })
  test('un fichier abîmé, coupé ou bavard', () => {
    const son = Buffer.alloc(1600, 1)
    expect(mesurerWav(fabriquer(1, 16, son))).toBe(100)
    // Moins d'un millième de seconde : court, mais valide.
    expect([mesurerWav(ecrireWav({ frequence: 44_100, canaux: 1, mesures: new Int16Array(44) })), mesurerWav(ecrireWav({ frequence: 44_100, canaux: 1, mesures: new Int16Array(0) }))]).toEqual([1, null])
    // L'enregistreur n'a pas eu le temps d'écrire la longueur.
    for (const longueur of [0, 0xffffffff, 5000]) expect(mesurerWav(fabriquer(1, 16, son, { longueur }))).toBe(100)
    // Un titre de longueur impaire avant les mesures.
    expect(mesurerWav(fabriquer(1, 16, son, { avant: Buffer.from('LIST\x03\0\0\0abc\0') }))).toBe(100)
    expect(mesurerWav(fabriquer(1, 16, son, { avant: Buffer.from('LIST\xff\xff\xff\x7f', 'latin1') }))).toBeNull()
    expect(mesurerWav(fabriquer(2, 4, son))).toBeNull()
    expect(mesurerWav(fabriquer(1, 16, Buffer.alloc(0)))).toBeNull()
    for (const faux of [Buffer.alloc(0), Buffer.from('RIFF'), Buffer.from('ID3 pas un son du tout')]) expect(mesurerWav(faux)).toBeNull()
    const entier = fabriquer(1, 16, son)
    for (let n = 0; n < 60; n++) expect(() => lireWav(entier.subarray(0, n))).not.toThrow()
  })
  test('couper puis écrire, en stéréo', () => {
    const mesures = Int16Array.from({ length: 1600 }, (_, n) => n)
    const court = couperWav({ frequence: 8000, canaux: 2, mesures }, 10, 20)
    expect([court.mesures[0], court.mesures.length]).toEqual([160, 160])
    expect(lireWav(ecrireWav(court))).toEqual(court)
  })
  test('la durée du son des démos est la bonne', async () => {
    expect(SONS_DEMO).toMatchObject([{ nom: 'miaou.wav', duree: mesurerWav(await readFile(MIAOU)) }])
  })
})

describe('sons du dossier', () => {
  let dossier: string
  beforeAll(async () => {
    dossier = await mkdtemp(join(tmpdir(), 'tangara-sons-'))
    await mkdir(join(dossier, 'Sons'))
    await writeFile(join(dossier, 'Sons', 'Été.wav'), await readFile(MIAOU))
    await writeFile(join(dossier, 'faux.wav'), 'pas un son')
    await writeFile(join(dossier, 'a.png'), '')
  })
  afterAll(() => rm(dossier, { recursive: true, force: true }))

  test('trouvés, enregistrés, et mis dans le .jar', async () => {
    const wav = { frequence: 8000, canaux: 1, mesures: Int16Array.from({ length: 800 }, (_, n) => n) }
    expect(await enregistrerSon(dossier, 'voix.wav', wav, true)).toEqual({ nom: 'voix.wav', source: join(dossier, 'voix.wav'), duree: 100 })
    expect(lireWav(await readFile(join(dossier, 'voix.wav')))).toEqual(wav)
    // Sans remplacer, l'ancien reste.
    expect(await enregistrerSon(dossier, 'voix.wav', { ...wav, mesures: wav.mesures.slice(0, 80) }, false)).toMatchObject({ duree: 100 })
    for (const nom of ['../x.wav', '.x.wav', 'x.txt', 'a:b.wav', '.wav']) await expect(enregistrerSon(dossier, nom, wav, true)).rejects.toThrow()
    expect((await sonsDuDossier(dossier)).map(({ nom, duree, abimee }) => [nom.normalize(), duree, abimee]).sort()).toEqual([['Sons/Été.wav', 849, undefined], ['faux.wav', 0, true], ['voix.wav', 100, undefined]])
    const entrees = await sonsPourJar(dossier, 's = new Son("voix");')
    expect(entrees.map((e) => e.nom)).toEqual(['sons.json', 'sons/0.wav', 'sons/1.wav'])
    expect(JSON.parse(entrees[0]!.contenu.toString())[0]).toEqual({ nom: 'voix.wav', source: 'sons/0.wav', duree: 100 })
    expect(await sonsDuDossier('/n/existe/pas')).toEqual([])
    // Trop gros : il n'est pas lu en entier, l'élève sait quoi faire, et le .jar se fait sans lui.
    const [gros] = SONS_DEMO.map((s) => ({ ...s, nom: 'long.wav', tropGros: true as const }))
    await truncate(join(dossier, 'voix.wav'), 106_000_000)
    expect((await sonsDuDossier(dossier)).find((s) => s.nom === 'voix.wav')).toMatchObject({ tropGros: true })
    await expect(lireSon(join(dossier, 'voix.wav'))).rejects.toThrow('il pèse 106 Mo. Tangara accepte 100 Mo au maximum.')
    expect(JSON.parse((await sonsPourJar(dossier, 's = new Son("voix");'))[0]!.contenu.toString())).toContainEqual(expect.objectContaining({ nom: 'voix.wav', source: '', tropGros: true }))
    const b = new Banc()
    b.demander({ genre: 'images', numero: 1, images: [], sons: [gros!] })
    b.lancer('x = 1;\ns = new Son("long");')
    expect(b.erreurs).toMatchObject([{ ligne: 2, titre: 'le son "long.wav" est trop gros', aide: expect.stringContaining('100 Mo') }])
  })
})
