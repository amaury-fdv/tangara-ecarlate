import type { Dessin } from '../moteur/protocole'
import { ecrireWav } from '../principal/wav'
import { FILM_MAX_S, type VideoPourJar } from '../principal/pont'

type Film = Extract<Dessin, { genre: 'video' }>
/** Chrome ne sait pas aller moins vite. */
const VITESSE_MIN = 0.0625
/** Un petit écart ne se voit pas. Le corriger ferait sauter le son. */
const ECART_S = 0.35
const ATTENTE_MS = 8000

/** Fait suivre à une vidéo de la page ce que le programme demande. Renvoie de quoi arrêter. */
export function suivre(video: HTMLVideoElement, { video: fichier, moment, vitesse, marche, boucle }: Film): () => void {
  const recu = performance.now()
  const duree = fichier!.duree / 1000
  const voulu = () => {
    const place = (moment + (marche ? (performance.now() - recu) * vitesse : 0)) / 1000
    return boucle ? ((place % duree) + duree) % duree : Math.max(0, Math.min(duree, place))
  }
  const caler = (ecart: number) => {
    const place = voulu()
    const distance = Math.abs(video.currentTime - place)
    if (Math.min(distance, boucle ? duree - distance : distance) > ecart) video.currentTime = place
  }
  video.loop = boucle
  if (marche && vitesse >= VITESSE_MIN) {
    video.playbackRate = vitesse
    caler(ECART_S * Math.max(1, vitesse))
    if (video.paused) void video.play().catch(() => undefined)
    return () => undefined
  }
  video.pause()
  let fini = false
  // À l'envers, ou très lentement : on montre les images une à une, sans le son.
  const pas = () => {
    if (fini) return
    if (!video.seeking) caler(0.02)
    if (marche) requestAnimationFrame(pas)
  }
  pas()
  return () => void (fini = true)
}

function attendre(video: HTMLVideoElement, evenement: string): Promise<void> {
  return new Promise((suite, rate) => {
    const minuterie = setTimeout(() => finir(new Error('Cette vidéo ne répond pas.')), ATTENTE_MS)
    const finir = (erreur?: Error) => {
      clearTimeout(minuterie)
      video.removeEventListener(evenement, bien)
      video.removeEventListener('error', mal)
      if (erreur) rate(erreur)
      else suite()
    }
    const bien = () => finir()
    const mal = () => finir(new Error('Cette vidéo ne peut pas être lue.'))
    video.addEventListener(evenement, bien)
    video.addEventListener('error', mal)
  })
}

async function aller(video: HTMLVideoElement, secondes: number) {
  const arrivee = attendre(video, 'seeked')
  video.currentTime = secondes
  await arrivee
}

/** Une vidéo hors de la page, sans bruit, prête à montrer n'importe quelle image. */
async function ouvrir(source: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video')
  video.muted = true
  video.preload = 'auto'
  const prete = attendre(video, 'loadeddata')
  video.src = source
  try {
    await prete
    // Une vidéo filmée par une page web n'écrit pas sa durée : il faut aller au bout pour la connaître.
    if (!Number.isFinite(video.duration)) await aller(video, 1e7)
    if (!video.videoWidth || !(video.duration > 0) || !Number.isFinite(video.duration)) throw new Error('Cette vidéo est vide.')
    return video
  } catch (erreur) {
    fermer(video)
    throw erreur
  }
}

function fermer(video: HTMLVideoElement) {
  video.removeAttribute('src')
  video.load()
}

/** Null si Tangara ne sait pas la lire. */
export async function mesurerVideo(source: string): Promise<{ largeur: number; hauteur: number; duree: number } | null> {
  try {
    const video = await ouvrir(source)
    const mesure = { largeur: video.videoWidth, hauteur: video.videoHeight, duree: Math.max(1, Math.round(video.duration * 1000)) }
    fermer(video)
    return mesure
  } catch {
    return null
  }
}

/** La place d'une vidéo dans son projecteur : entière, au milieu. */
export function cadrer(largeur: number, hauteur: number, dans: { largeur: number; hauteur: number }) {
  const k = Math.min(dans.largeur / largeur, dans.hauteur / hauteur)
  return { x: (dans.largeur - largeur * k) / 2, y: (dans.hauteur - hauteur * k) / 2, largeur: largeur * k, hauteur: hauteur * k }
}

/** Ce que montre un projecteur en ce moment, pour l'objet Photo. */
export async function peindreFilm(g: OffscreenCanvasRenderingContext2D, d: Film) {
  g.fillStyle = '#000'
  g.fillRect(0, 0, d.largeur, d.hauteur)
  if (!d.video) return
  const video = await ouvrir(d.video.source)
  try {
    if (d.moment > 0) await aller(video, d.moment / 1000)
    const { x, y, largeur, hauteur } = cadrer(video.videoWidth, video.videoHeight, d)
    g.drawImage(video, x, y, largeur, hauteur)
  } finally {
    fermer(video)
  }
}

// ----- Export -----

const IMAGES_PAR_S = 15
const [LARGEUR_MAX, HAUTEUR_MAX] = [640, 480]
const FREQUENCE = 44_100

/**
 * Java ne sait lire aucune vidéo : pour le .jar, on en fait une suite de photos, et un son.
 * Null si elle est trop longue pour les secondes qui restent.
 */
export async function convertirVideo(nom: string, source: string, reste: number, avancer: (part: number) => void): Promise<VideoPourJar | null> {
  const video = await ouvrir(source)
  try {
    const { duration, videoWidth, videoHeight } = video
    if (duration > reste) return null
    const k = Math.min(1, LARGEUR_MAX / videoWidth, HAUTEUR_MAX / videoHeight)
    const [largeur, hauteur] = [Math.max(1, Math.round(videoWidth * k)), Math.max(1, Math.round(videoHeight * k))]
    const toile = new OffscreenCanvas(largeur, hauteur)
    const g = toile.getContext('2d')!
    const images: Blob[] = []
    const nombre = Math.max(1, Math.round(duration * IMAGES_PAR_S))
    for (let n = 0; n < nombre; n++) {
      await aller(video, Math.min(duration, (n + 0.5) / IMAGES_PAR_S))
      g.drawImage(video, 0, 0, largeur, hauteur)
      images.push(await toile.convertToBlob({ type: 'image/jpeg', quality: 0.75 }))
      avancer((n + 1) / nombre)
    }
    return {
      nom, largeur: videoWidth, hauteur: videoHeight, duree: Math.max(1, Math.round(duration * 1000)), imagesParSeconde: IMAGES_PAR_S,
      tailles: images.map((i) => i.size), images: new Uint8Array(await new Blob(images).arrayBuffer()), son: await sonDe(source, duration),
    }
  } finally {
    fermer(video)
  }
}

/** Null si la vidéo n'a pas de son. */
async function sonDe(source: string, duree: number): Promise<Uint8Array | null> {
  try {
    const contexte = new OfflineAudioContext(1, Math.ceil(Math.min(duree, FILM_MAX_S) * FREQUENCE), FREQUENCE)
    const lu = await contexte.decodeAudioData(await (await fetch(source)).arrayBuffer())
    // Rejoué pour n'avoir qu'un haut-parleur.
    const noeud = contexte.createBufferSource()
    noeud.buffer = lu
    noeud.connect(contexte.destination)
    noeud.start()
    const mesures = (await contexte.startRendering()).getChannelData(0)
    return new Uint8Array(ecrireWav({ frequence: FREQUENCE, canaux: 1, mesures: Int16Array.from(mesures, (m) => Math.max(-1, Math.min(1, m)) * 32767) }))
  } catch {
    return null
  }
}
