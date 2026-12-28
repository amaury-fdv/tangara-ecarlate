import type { Dessin } from '../moteur/protocole'
import type { Wav } from '../principal/wav'

/** Ce qui sert à la fois à l'écran (Ecran.tsx) et aux photos (photo.ts). */

const FICHIERS = import.meta.glob<string>('../ressources/personnages/*/*.gif', { eager: true, query: '?url', import: 'default' })
export const IMAGES_PERSONNAGES = Object.fromEntries(Object.entries(FICHIERS).map(([chemin, adresse]) => [chemin.split('/').slice(-2).join('/'), adresse]))

/** Noir ou blanc, selon ce qui se lit le mieux. */
export function encreSur(couleur: string): string {
  const [r, v, b] = [1, 3, 5].map((n) => parseInt(couleur.slice(n, n + 2), 16)) as [number, number, number]
  return r * 0.299 + v * 0.587 + b * 0.114 > 140 ? '#000' : '#fff'
}

/** La forme d'un son : pour chaque colonne de pixels, du plus bas au plus haut. */
export function colonnesDuSon({ frequence, canaux, mesures }: Wav, { son, zoom, largeur, hauteur }: Pick<Extract<Dessin, { genre: 'onde' }>, 'son' | 'zoom' | 'largeur' | 'hauteur'>): [x: number, haut: number, hauteur: number][] {
  const colonnes: [number, number, number][] = []
  const { debut, fin } = son!
  const y = (mesure: number) => ((32767 - mesure) * (hauteur - 1)) / 65535
  const place = (ms: number) => Math.min(mesures.length / canaux, Math.floor((ms * frequence) / 1000))
  const dernier = place(fin)
  for (let x = 0; x < largeur; x++) {
    const de = place(debut + (x * 1000) / zoom)
    if (de >= dernier) break
    // Une mesure de plus, pour que les colonnes se touchent.
    const a = Math.min(dernier - 1, Math.max(de, place(debut + ((x + 1) * 1000) / zoom)))
    let [bas, haut] = [32767, -32768]
    for (let n = de; n <= a; n++) {
      const mesure = mesures[n * canaux]!
      if (mesure < bas) bas = mesure
      if (mesure > haut) haut = mesure
    }
    colonnes.push([x, y(haut), y(bas) - y(haut) + 1])
  }
  return colonnes
}
