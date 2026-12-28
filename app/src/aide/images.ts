import type { FichierImage } from '../moteur/protocole'

const ADRESSES = import.meta.glob<string>('../ressources/images/*', { eager: true, query: '?url', import: 'default' })
/** Largeur et hauteur : le moteur en a besoin avant que l'image soit affichée. Un test les vérifie. */
const TAILLES: Record<string, [largeur: number, hauteur: number]> = {
  'balle.png': [40, 40], 'chateau.png': [240, 230], 'curseur-0.png': [190, 40], 'curseur-50.png': [190, 40], 'curseur-100.png': [190, 40], 'curseur-150.png': [190, 40], 'etoile.gif': [100, 100], 'foret.jpg': [320, 240], 'marche.png': [200, 30],
  'route.png': [560, 340], 'sentier.png': [120, 440], 'sol.png': [640, 100], 'soleil.png': [100, 100], 'voiture.png': [64, 40],
}

/** Les images des démos. « Ouvrir dans un fichier » les copie à côté du programme. */
export const IMAGES_DEMO: FichierImage[] = Object.entries(TAILLES).map(([nom, [largeur, hauteur]]) => ({ nom, largeur, hauteur, source: ADRESSES[`../ressources/images/${nom}`]! }))
