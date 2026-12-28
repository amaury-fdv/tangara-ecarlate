/** Une partie de l'écran qui compte pour les collisions. */
export interface Zone {
  forme: 'rectangle' | 'ovale'
  x: number
  y: number
  largeur: number
  hauteur: number
}

/** Un ovale est comparé à un autre comme une forme à beaucoup de côtés : l'écart est plus petit qu'un pixel. */
const COTES = 48

export function chevauche(a: Zone, b: Zone): boolean {
  if (a.largeur <= 0 || a.hauteur <= 0 || b.largeur <= 0 || b.hauteur <= 0) return false
  if (a.x >= b.x + b.largeur || b.x >= a.x + a.largeur || a.y >= b.y + b.hauteur || b.y >= a.y + a.hauteur) return false
  if (a.forme === 'rectangle' && b.forme === 'rectangle') return true
  const [ovale, autre] = a.forme === 'ovale' ? [a, b] : [b, a]
  // Vu depuis le centre de l'ovale, en comptant en rayons : l'ovale devient un cercle de rayon 1.
  const [rx, ry] = [ovale.largeur / 2, ovale.hauteur / 2]
  const gauche = (autre.x - ovale.x - rx) / rx
  const haut = (autre.y - ovale.y - ry) / ry
  const [l, h] = [autre.largeur / rx, autre.hauteur / ry]
  if (autre.forme === 'rectangle') return Math.hypot(Math.max(gauche, 0, -(gauche + l)), Math.max(haut, 0, -(haut + h))) < 1
  const [cx, cy] = [gauche + l / 2, haut + h / 2]
  if (Math.hypot(cx / (l / 2), cy / (h / 2)) < 1) return true
  const coin = (n: number): [number, number] => [cx + (l / 2) * Math.cos((2 * Math.PI * n) / COTES), cy + (h / 2) * Math.sin((2 * Math.PI * n) / COTES)]
  for (let n = 0; n < COTES; n++) if (distance(coin(n), coin(n + 1)) < 1) return true
  return false
}

/** Entre l'origine et un segment. */
function distance([ax, ay]: [number, number], [bx, by]: [number, number]): number {
  const [dx, dy] = [bx - ax, by - ay]
  const place = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)))
  return Math.hypot(ax + place * dx, ay + place * dy)
}
