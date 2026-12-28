import { etendue, HAUTEUR_ECRAN, type Dessin, type Pixels, type ZonePhoto } from '../moteur/protocole'
import { SQUELETTES } from '../objets/personnage'
import type { Wav } from '../principal/wav'
import { blanchir, enlever, peindre, type ChercherImage } from './feuille'
import { peindreFilm } from './video'
import { colonnesDuSon, encreSur, IMAGES_PERSONNAGES } from './dessins'

/**
 * Peint la scène sur une toile, pour l'objet Photo. C'est la même que dans Ecran.tsx, à la taille de l'écran de Tangara :
 * une photo ne dépend ni de la taille de la fenêtre, ni de l'écran rangé.
 */
type Pinceau = OffscreenCanvasRenderingContext2D
type De<G extends Dessin['genre']> = Extract<Dessin, { genre: G }>
interface Sources { image: ChercherImage; son: (source: string) => Promise<Wav> }

const ENCRE = '#13232a'
const police = (taille: number, graisse: number) => `${graisse} ${taille}px 'Atkinson Hyperlegible Next', Verdana, sans-serif`

export async function photographier({ x, y, largeur, hauteur }: ZonePhoto, scene: Dessin[], sources: Sources): Promise<Uint32Array> {
  await Promise.all([400, 600, 800].map((graisse) => document.fonts.load(police(16, graisse))))
  const g = toile(largeur, hauteur)
  g.fillStyle = '#000'
  g.fillRect(0, 0, largeur, hauteur)
  g.translate(-x, -y)
  g.beginPath()
  const ecran = etendue(scene.filter((d) => d.genre === 'cadre'))
  g.rect(0, 0, ecran.largeur, ecran.hauteur)
  g.clip()
  g.fillStyle = '#e6f5f8'
  g.fillRect(0, 0, ecran.largeur, ecran.hauteur)
  g.fillStyle = '#9cc7d5'
  g.fillRect(0, Math.floor(HAUTEUR_ECRAN * 0.62), ecran.largeur, ecran.hauteur)
  for (const d of scene) {
    if (d.x > x + largeur + BORD || d.y > y + hauteur + BORD || d.x + d.largeur < x - BORD && !deborde(d) || d.y + d.hauteur < y - BORD && !deborde(d)) continue
    g.save()
    g.translate(d.x, d.y)
    await dessiner(g, d, sources)
    g.restore()
  }
  const { data } = g.getImageData(0, 0, largeur, hauteur)
  return Uint32Array.from({ length: largeur * hauteur }, (_, n) => (data[n * 4]! << 16) | (data[n * 4 + 1]! << 8) | data[n * 4 + 2]!)
}

/** Une photo que d'autres objets montrent. */
export async function enImage(largeur: number, hauteur: number, pixels: Pixels): Promise<HTMLImageElement> {
  const toile = document.createElement('canvas')
  toile.width = largeur
  toile.height = hauteur
  const donnees = new ImageData(largeur, hauteur)
  if (pixels instanceof Uint32Array) {
    const points = new DataView(donnees.data.buffer)
    for (let n = 0; n < pixels.length; n++) points.setUint32(n * 4, ((pixels[n]! << 8) | 255) >>> 0)
  }
  toile.getContext('2d')!.putImageData(donnees, 0, 0)
  const image = document.createElement('img')
  image.src = toile.toDataURL()
  await image.decode()
  return image
}

/** Un trait ou un bord peut dépasser un peu de l'objet. */
const BORD = 20
/** Un texte, un personnage ou une courbe peut dépasser beaucoup de sa taille. */
const deborde = (d: Dessin) => d.genre === 'texte' || d.genre === 'personnage' || d.genre === 'courbe'

function toile(largeur: number, hauteur: number): Pinceau {
  return new OffscreenCanvas(Math.max(1, Math.ceil(largeur)), Math.max(1, Math.ceil(hauteur))).getContext('2d', { willReadFrequently: true })!
}

function rogner(g: Pinceau, d: Dessin) {
  g.beginPath()
  g.rect(0, 0, d.largeur, d.hauteur)
  g.clip()
}

/** Écrit une ligne au milieu d'une bande, comme une page web. */
function ecrire(g: Pinceau, texte: string, x: number, haut: number, hauteur: number) {
  const { fontBoundingBoxAscent: dessus, fontBoundingBoxDescent: dessous } = g.measureText(texte)
  g.fillText(texte, x, haut + (hauteur - dessus - dessous) / 2 + dessus)
}

function couper(g: Pinceau, texte: string, place: number): string {
  if (g.measureText(texte).width <= place) return texte
  let garde = texte.length
  while (garde > 0 && g.measureText(`${texte.slice(0, garde)}…`).width > place) garde--
  return `${texte.slice(0, garde)}…`
}

function boite(g: Pinceau, d: Dessin, fond: string, rayon: number) {
  g.beginPath()
  g.roundRect(1, 1, d.largeur - 2, d.hauteur - 2, rayon - 1)
  g.fillStyle = fond
  g.fill()
  g.strokeStyle = ENCRE
  g.lineWidth = 2
  g.stroke()
  g.clip()
}

async function dessiner(g: Pinceau, d: Dessin, { image, son }: Sources) {
  const lire = (source: string) => image(source).catch(() => null)
  switch (d.genre) {
    case 'cadre':
      if (d.couleur) {
        g.fillStyle = d.couleur
        g.fillRect(0, 0, d.largeur, d.hauteur)
      }
      return
    case 'texte': {
      if (d.rogne) rogner(g, d)
      g.font = police(d.tailleTexte, 800)
      g.fillStyle = d.couleur
      const ligne = d.tailleTexte * 1.25
      const lignes = d.texte.split('\n')
      const haut = d.rogne ? (d.hauteur - ligne * lignes.length) / 2 : 0
      lignes.forEach((texte, n) => ecrire(g, texte, 0, haut + n * ligne, ligne))
      return
    }
    case 'figure': {
      const [l, h] = [d.largeur - 1, d.hauteur - 1]
      g.translate(0.5, 0.5)
      g.beginPath()
      if (d.coins) for (const [x, y] of d.coins) g.lineTo(x * l, y * h)
      else g.ellipse(l / 2, h / 2, Math.max(0, l / 2), Math.max(0, h / 2), 0, 0, 2 * Math.PI)
      g.closePath()
      g.fillStyle = d.couleur
      g.fill()
      g.strokeStyle = '#000'
      g.lineJoin = 'round'
      g.stroke()
      return
    }
    case 'video':
      return peindreFilm(g, d).catch(() => undefined)
    case 'image':
      return dessinerImage(g, d, lire)
    case 'dessin': {
      const feuille = toile(d.largeur, d.hauteur)
      blanchir(feuille)
      for (const geste of d.gestes) await peindre(feuille, geste, image)
      g.drawImage(feuille.canvas, 0, 0)
      g.strokeStyle = '#000'
      g.strokeRect(-0.5, -0.5, d.largeur + 1, d.hauteur + 1)
      return
    }
    case 'tableau':
      return dessinerTableau(g, d)
    case 'saisie':
      boite(g, d, '#fff', 6)
      g.font = police(Math.max(8, Math.min(40, d.hauteur * 0.55)), 600)
      g.fillStyle = '#000'
      ecrire(g, d.texte, 10, 0, d.hauteur)
      return
    case 'couleurs': {
      boite(g, d, '#fff', 8)
      g.fillStyle = d.couleurs.find((c) => c.nom === d.choisie)?.couleur ?? '#fff'
      g.fillRect(12, d.hauteur / 2 - 8, 16, 16)
      g.lineWidth = 1
      g.strokeRect(12.5, d.hauteur / 2 - 7.5, 15, 15)
      g.font = police(16, 600)
      g.fillStyle = '#000'
      ecrire(g, couper(g, d.choisie, d.largeur - 72), 36, 0, d.hauteur)
      g.lineWidth = 1.6
      g.beginPath()
      g.moveTo(d.largeur - 24, d.hauteur / 2 - 2)
      g.lineTo(d.largeur - 20, d.hauteur / 2 + 2)
      g.lineTo(d.largeur - 16, d.hauteur / 2 - 2)
      g.stroke()
      return
    }
    case 'onde': {
      rogner(g, d)
      g.fillStyle = '#000'
      g.fillRect(0, 0, d.largeur, d.hauteur)
      const wav = d.son && (await son(d.son.source).catch(() => null))
      g.fillStyle = '#0f0'
      if (wav) for (const [x, haut, hauteur] of colonnesDuSon(wav, d)) g.fillRect(x, haut, 1, hauteur)
      for (const [place, largeur, couleur] of [[d.lecture, 2, '#f00'], [d.curseur, 1, '#fff']] as const) {
        g.fillStyle = couleur
        if (place !== null) g.fillRect(place, 0, largeur, d.hauteur)
      }
      return
    }
    case 'courbe':
      if (d.axes) {
        g.strokeStyle = '#000'
        g.stroke(new Path2D(`M${d.largeur / 2} 0V${d.hauteur}M0 ${d.hauteur / 2}H${d.largeur}`))
      }
      g.lineWidth = 2
      g.lineJoin = g.lineCap = 'round'
      for (const { couleur, points } of d.traits) {
        g.strokeStyle = couleur
        g.beginPath()
        for (const point of points.split(' ')) g.lineTo(...(point.split(',').map(Number) as [number, number]))
        g.stroke()
      }
      for (const { x, y, couleur } of d.ronds) {
        g.fillStyle = couleur
        g.beginPath()
        g.arc(x, y, d.rayon, 0, 2 * Math.PI)
        g.fill()
      }
      return
    case 'personnage':
      return dessinerPersonnage(g, d)
    case 'bouton': {
      const montree = d.image && (await lire(d.image.source))
      if (!d.actif) g.globalAlpha = 0.45
      boite(g, d, d.couleur ?? '#fff', 8)
      g.font = police(d.tailleTexte, 400)
      g.fillStyle = d.couleur ? encreSur(d.couleur) : '#000'
      const place = d.image?.largeur ?? 0
      const gauche = (d.largeur - place - g.measureText(d.texte).width) / 2
      if (montree) g.drawImage(montree, gauche, (d.hauteur - d.image!.hauteur) / 2, d.image!.largeur, d.image!.hauteur)
      ecrire(g, d.texte, gauche + place, 0, d.hauteur)
    }
  }
}

async function dessinerImage(g: Pinceau, d: De<'image'>, lire: (source: string) => Promise<HTMLImageElement | null>) {
  g.save()
  rogner(g, d)
  g.globalAlpha = 1 - d.transparence / 100
  if (d.couleur && d.couleur !== d.couleurTransparente) {
    g.fillStyle = d.couleur
    g.fillRect(0, 0, d.largeur, d.hauteur)
  }
  const lue = d.fichier && (await lire(d.fichier.source))
  if (lue) {
    const { largeur, hauteur } = d.fichier!
    const t = toile(largeur, hauteur)
    t.drawImage(lue, 0, 0, largeur, hauteur)
    if (d.couleurTransparente) enlever(t, d.couleurTransparente)
    if (d.masque) {
      t.globalCompositeOperation = 'source-in'
      t.fillStyle = '#f00'
      t.fillRect(0, 0, largeur, hauteur)
    }
    g.drawImage(t.canvas, 0, 0)
  }
  g.restore()
  g.strokeStyle = '#f00'
  if (d.zone) {
    const { x, y, largeur, hauteur, forme } = d.zone
    const [l, h] = [Math.max(1, largeur), Math.max(1, hauteur)]
    g.beginPath()
    if (forme === 'ovale') g.ellipse(x + l / 2, y + h / 2, l / 2, h / 2, 0, 0, 2 * Math.PI)
    else g.rect(x + 0.5, y + 0.5, l, h)
    g.stroke()
  }
  if (d.repere) g.stroke(new Path2D(`M${d.repere.x - 5} ${d.repere.y - 5}l10 10m-10 0l10-10`))
  g.strokeStyle = '#000'
  if (d.encadre) g.strokeRect(0.5, 0.5, d.largeur - 1, d.hauteur - 1)
}

function dessinerTableau(g: Pinceau, d: De<'tableau'>) {
  g.save()
  rogner(g, d)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, d.largeur, d.hauteur)
  const rangee = (textes: string[], haut: number) => {
    let gauche = 0
    d.colonnes.forEach((largeur, n) => {
      g.fillStyle = d.couleur
      ecrire(g, couper(g, textes[n] ?? '', largeur - 16), gauche + 8, haut, d.hauteurLigne)
      gauche += largeur
      if (!d.grille) return
      g.fillStyle = d.grille
      g.fillRect(gauche - 1, haut, 1, d.hauteurLigne)
      g.fillRect(gauche - largeur, haut + d.hauteurLigne - 1, largeur, 1)
    })
  }
  g.font = police(d.tailleTexte, 600)
  const debut = d.titres ? d.hauteurLigne : 0
  d.lignes.slice(0, Math.ceil(d.hauteur / d.hauteurLigne)).forEach((l, n) => rangee(l, debut + n * d.hauteurLigne))
  if (d.titres) {
    g.fillStyle = '#dbe7eb'
    g.fillRect(0, 0, d.largeur, d.hauteurLigne)
    g.font = police(d.tailleTexte, 800)
    rangee(d.titres, 0)
  }
  g.restore()
  g.strokeStyle = ENCRE
  g.strokeRect(-0.5, -0.5, d.largeur + 1, d.hauteur + 1)
}

const morceaux = new Map<string, Promise<HTMLImageElement>>()
function lireMorceau(nom: string): Promise<HTMLImageElement> {
  let lu = morceaux.get(nom)
  if (!lu) {
    const image = document.createElement('img')
    image.src = IMAGES_PERSONNAGES[nom]!
    lu = image.decode().then(() => image)
    lu.catch(() => morceaux.delete(nom))
    morceaux.set(nom, lu)
  }
  return lu
}

async function dessinerPersonnage(g: Pinceau, d: De<'personnage'>) {
  if (d.rogne) rogner(g, d)
  const squelette = SQUELETTES[d.modele]!
  const bouger: Record<string, [angle: number, point: string]> = { leftArm: [d.brasGauche, 'leftShoulder'], rightArm: [d.brasDroit, 'rightShoulder'], tail: [d.queue, 'tailBasis'] }
  g.translate(d.margeGauche, d.margeHaut)
  for (const e of squelette.elements) {
    const morceau = await lireMorceau(`${d.modele}/${e.image}`)
    g.save()
    const [angle, point] = bouger[e.nom] ?? [0, '']
    const [px = 0, py = 0] = squelette.points[point] ?? []
    if (point) {
      g.translate(px, py)
      g.rotate((angle * Math.PI) / 180)
      g.translate(-px, -py)
    } else if (e.nom === 'chest') g.translate(0, d.torse)
    g.drawImage(morceau, e.x, e.y, e.largeur, e.hauteur)
    g.restore()
  }
}
