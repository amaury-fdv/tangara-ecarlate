import { promises as fs } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, test } from 'vitest'
import type { Dessin } from '../../src/moteur/protocole'
import { copierVideo, servirVideo, trouverVideo, videoPermise, videosDemandees, videosEnEntrees } from '../../src/principal/videos'
import { Banc, ecrit, erreur } from './aide'

const film = (b: Banc) => b.scene.find((d) => d.genre === 'video') as Extract<Dessin, { genre: 'video' }>
const etat = (b: Banc) => [film(b).moment, film(b).vitesse, film(b).marche]

describe('Projecteur', () => {
  test('montre une vidéo, la fait avancer et s\'arrête au bout', () => {
    const b = new Banc().lancer('film = new Projecteur("video"); film.démarrer();', 500)
    expect(film(b)).toMatchObject({ largeur: 300, hauteur: 200, vitesse: 1, marche: true, boucle: false, video: { nom: 'video.mov' } })
    b.passer(6000)
    expect(etat(b)).toEqual([5000, 1, false])
    // Au bout, elle recommence.
    b.demander({ genre: 'commande', numero: 2, source: 'film.démarrer()' }).passer(1500)
    expect(film(b).marche).toBe(true)
    expect(film(b).moment).toBeLessThan(1600)
  })
  test('arrêter, rembobiner, vitesse et envers', () => {
    const b = new Banc().lancer('film = new Projecteur("video.mov"); film.démarrer(); tangara.attendre(1000); film.définirVitesse(2); tangara.attendre(1000); film.arrêter(); tangara.attendre(500); tangara.écrire(film.récupérerVitesse());', 3000)
    expect(film(b).moment).toBeGreaterThan(2900)
    expect(film(b).moment).toBeLessThan(3200)
    expect([film(b).marche, b.messages]).toEqual([false, ['2']])
    const commande = (source: string, ms: number) => b.demander({ genre: 'commande', numero: 2, source }).passer(ms)
    commande('film.définirVitesse(-1)', 50)
    commande('film.démarrer()', 1000)
    expect(film(b).vitesse).toBe(-1)
    commande('film.arrêter()', 50)
    expect(film(b).moment).toBeLessThan(2300)
    commande('film.rembobiner()', 50)
    expect(etat(b)).toEqual([0, -1, false])
    // Depuis le début, à l'envers, elle part de la fin.
    commande('film.démarrer()', 50)
    expect(film(b).moment).toBeGreaterThan(4500)
    commande('film.définirVitesse(0)', 50)
    expect([film(b).vitesse, film(b).marche]).toEqual([0, false])
    commande('film.définirVitesse(-50)', 50)
    expect(film(b).vitesse).toBe(-16)
    expect(b.journal.at(-1)).toMatchObject({ genre: 'avertissement', texte: 'La vitesse -50 est trop grande : la vidéo passe à la vitesse -16.' })
  })
  test('en boucle, jusqu\'à ce que l\'élève arrête, et rien ne bouge pendant une pause', () => {
    const b = new Banc().lancer('film = new Projecteur("video.mov"); film.boucler(true); film.démarrer();', 7000)
    expect(film(b).marche).toBe(true)
    expect(film(b).moment).toBeLessThan(2100)
    b.demander({ genre: 'commande', numero: 2, source: 'tangara.pause()' }).passer(100)
    const pause = film(b).moment
    expect(film(b).marche).toBe(false)
    b.passer(2000).demander({ genre: 'commande', numero: 3, source: 'tangara.reprendre()' }).passer(100)
    expect(film(b).marche).toBe(true)
    expect(film(b).moment - pause).toBeLessThan(200)
    b.demander({ genre: 'arreter' }).passer(100)
    expect(film(b).marche).toBe(false)
    b.demander({ genre: 'commande', numero: 4, source: 'film.démarrer()' }).passer(100).demander({ genre: 'couperSons' }).passer(100)
    expect(film(b).marche).toBe(false)
  })
  test('explique ce qui ne va pas, sans laisser de projecteur vide', () => {
    expect(erreur('f = new Projecteur("vidéo.mov");')).toMatchObject({ titre: 'il n\'y a pas de vidéo "vidéo.mov" dans ton dossier', aide: 'Tu voulais peut-être écrire "video.mov".' })
    expect(erreur('f = new Projecteur("abimee.mp4");').titre).toBe('Tangara n\'arrive pas à lire la vidéo "abimee.mp4"')
    expect(erreur('f = new Projecteur("film.avi");').titre).toBe('Tangara ne sait pas lire "film.avi"')
    expect(erreur('f = new Projecteur(); f.démarrer();')).toMatchObject({ titre: 'ce projecteur n\'a pas de vidéo', aide: 'Charge un fichier avec f.chargerVidéo("video.mov").' })
    expect(new Banc().lancer('f = new Projecteur("rien");', 100).scene).toEqual([])
    expect(ecrit('f = new Projecteur(); f.arrêter(); f.rembobiner(); f.boucler(true); f.définirVitesse(2); f.chargerVidéo("video.mov"); f.démarrer(); f.supprimer(); tangara.écrire("ok");')).toEqual(['ok'])
  })
})

test('vidéos du dossier : les trouver, les lire par morceaux, et les ranger dans le .jar', async () => {
  const dossier = await fs.mkdtemp(join(tmpdir(), 'tangara-videos-'))
  try {
    await copierVideo(dossier, 'Été.mp4', Buffer.from('0123456789'))
    await copierVideo(dossier, 'Été.mp4', Buffer.from('autre'))
    await expect(copierVideo(dossier, '../a.mp4', Buffer.from('x'))).rejects.toThrow()
    await fs.mkdir(join(dossier, 'Films'))
    await fs.writeFile(join(dossier, 'Films/b.webm'), 'b')
    const { nom, source, noms } = await trouverVideo(dossier, 'été')
    expect([nom, noms.length]).toEqual(['Été.mp4', 2])
    expect((await trouverVideo(dossier, 'rien')).source).toBeNull()
    const chemin = videoPermise(source!)!
    expect(chemin).toBe(join(dossier, 'Été.mp4'))
    expect(videoPermise('tangara://app/videos/../../etc/passwd')).toBeNull()
    const lire = async (demande: string | null) => {
      const r = await servirVideo(chemin, demande)
      return [r.status, r.headers.get('Content-Range'), await r.text()]
    }
    expect(await lire(null)).toEqual([200, null, '0123456789'])
    expect(await lire('bytes=4-')).toEqual([206, 'bytes 4-9/10', '456789'])
    expect(await lire('bytes=2-3')).toEqual([206, 'bytes 2-3/10', '23'])
    expect(await lire('bytes=-3')).toEqual([206, 'bytes 7-9/10', '789'])
    expect(await lire('bytes=20-')).toEqual([416, 'bytes */10', ''])
    const voulues = async (code: string) => (await videosDemandees(dossier, code)).map((v) => v.nom).sort()
    expect(await voulues('f = new Projecteur("été.mp4"); f.démarrer();')).toEqual(['Été.mp4'])
    expect(await voulues('b.ajouterCommande("f.chargerVidéo(\\"b\\")");')).toEqual(['Films/b.webm'])
    expect(await voulues('f = new Projecteur("b" + n);')).toHaveLength(2)
    expect(await voulues('f = new Image("été");')).toEqual([])
    const video = { nom: 'a.mov', largeur: 2, hauteur: 2, duree: 100, imagesParSeconde: 15, tailles: [1, 1], images: new Uint8Array(2) }
    const entrees = videosEnEntrees([{ ...video, son: null }, { ...video, son: new Uint8Array(3) }], ['long.mp4'])
    expect(entrees.map((e) => e.nom)).toEqual(['videos.json', 'videos/0', 'videos/1', 'videos/1.wav'])
    expect(JSON.parse(entrees[0]!.contenu.toString()).map((v: { son?: string }) => v.son)).toEqual([null, 'videos/1.wav', undefined])
  } finally {
    await fs.rm(dossier, { recursive: true, force: true })
  }
})
