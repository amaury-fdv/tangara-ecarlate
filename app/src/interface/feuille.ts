import type { DessinAEnregistrer } from '../moteur/protocole'

/**
 * Peint les feuilles de l'objet Dessin. Feuille.java fait la même chose dans un .jar : changer l'un oblige à changer l'autre.
 */
export type ChercherImage = (source: string) => Promise<HTMLImageElement>
type Point = [number, number]
type Pinceau = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const EPAISSEUR = 2
const GOMME = 16
/** Écart de couleur que « remplir » accepte : le bord d'un trait n'est jamais net. */
const TOLERANCE = 20

export async function peindre(g: Pinceau, geste: string, chercher: ChercherImage) {
  const { width: largeur, height: hauteur } = g.canvas
  if (geste === 'effacer') return blanchir(g)
  const [outil, couleur, points] = geste.split('|') as [string, string, string]
  if (outil === 'image') {
    const image = await chercher(geste.slice('image|'.length)).catch(() => null)
    blanchir(g)
    if (image) g.drawImage(image, 0, 0)
    return
  }
  tracer(g, outil, couleur, points.split(' ').map((p) => p.split(',').map(Number) as Point), largeur, hauteur)
}

export function blanchir(g: Pinceau) {
  g.fillStyle = '#fff'
  g.fillRect(0, 0, g.canvas.width, g.canvas.height)
}

/** Un seul geste, sans attendre : sert aussi à montrer le trait pendant que l'élève le fait. */
export function tracer(g: Pinceau, outil: string, couleur: string, points: Point[], largeur = g.canvas.width, hauteur = g.canvas.height) {
  const [debut, fin] = [points[0]!, points.at(-1)!]
  if (outil === 'remplir') return remplir(g, debut, couleur, largeur, hauteur)
  g.strokeStyle = outil === 'gomme' ? '#fff' : couleur
  g.lineWidth = outil === 'gomme' ? GOMME : EPAISSEUR
  g.lineCap = g.lineJoin = 'round'
  g.beginPath()
  if (outil === 'rectangle') g.rect(Math.min(debut[0], fin[0]), Math.min(debut[1], fin[1]), Math.abs(fin[0] - debut[0]), Math.abs(fin[1] - debut[1]))
  else if (outil === 'cercle') g.ellipse((debut[0] + fin[0]) / 2, (debut[1] + fin[1]) / 2, Math.abs(fin[0] - debut[0]) / 2, Math.abs(fin[1] - debut[1]) / 2, 0, 0, 2 * Math.PI)
  else {
    g.moveTo(...debut)
    for (const p of outil === 'ligne' ? [fin] : points) g.lineTo(...p)
  }
  g.stroke()
}

/** Remplit la zone de même couleur autour d'un point, ligne par ligne. */
function remplir(g: Pinceau, [dx, dy]: Point, couleur: string, largeur: number, hauteur: number) {
  if (dx < 0 || dy < 0 || dx >= largeur || dy >= hauteur) return
  const image = g.getImageData(0, 0, largeur, hauteur)
  const o = image.data
  const place = (dy * largeur + dx) * 4
  const [r, v, b] = [o[place]!, o[place + 1]!, o[place + 2]!]
  const [nr, nv, nb] = [1, 3, 5].map((n) => parseInt(couleur.slice(n, n + 2), 16)) as [number, number, number]
  const fait = new Uint8Array(largeur * hauteur)
  const dedans = (n: number) => !fait[n] && Math.abs(o[n * 4]! - r) < TOLERANCE && Math.abs(o[n * 4 + 1]! - v) < TOLERANCE && Math.abs(o[n * 4 + 2]! - b) < TOLERANCE
  const aFaire = [dy * largeur + dx]
  while (aFaire.length > 0) {
    let n = aFaire.pop()!
    if (!dedans(n)) continue
    const ligne = n - (n % largeur)
    while (n > ligne && dedans(n - 1)) n--
    for (; n < ligne + largeur && dedans(n); n++) {
      fait[n] = 1
      o[n * 4] = nr
      o[n * 4 + 1] = nv
      o[n * 4 + 2] = nb
      o[n * 4 + 3] = 255
      for (const voisin of [n - largeur, n + largeur]) if (voisin >= 0 && voisin < fait.length && dedans(voisin)) aFaire.push(voisin)
    }
  }
  g.putImageData(image, 0, 0)
}

/** Le dessin fini, dans une adresse « data: ». */
export async function dessinEnImage({ nom, largeur, hauteur, gestes }: DessinAEnregistrer, chercher: ChercherImage): Promise<string> {
  const toile = document.createElement('canvas')
  toile.width = largeur
  toile.height = hauteur
  const g = toile.getContext('2d')!
  blanchir(g)
  for (const geste of gestes) await peindre(g, geste, chercher)
  return toile.toDataURL(/\.jpe?g$/i.test(nom) ? 'image/jpeg' : 'image/png', 0.92)
}
