import type { FichierImage } from '../moteur/protocole'

const ADRESSES = import.meta.glob<string>('../ressources/images/*', { eager: true, query: '?url', import: 'default' })
/** Largeur et hauteur : le moteur en a besoin avant que l'image soit affichée. Un test les vérifie. */
const TAILLES: Record<string, [largeur: number, hauteur: number]> = { 'chateau.png': [240, 230], 'etoile.gif': [100, 100], 'foret.jpg': [320, 240], 'marche.png': [200, 30], 'sol.png': [640, 100], 'soleil.png': [100, 100] }

/** Les images des démos. « Ouvrir dans un fichier » les copie à côté du programme. */
export const IMAGES_DEMO: FichierImage[] = Object.entries(TAILLES).map(([nom, [largeur, hauteur]]) => ({ nom, largeur, hauteur, source: ADRESSES[`../ressources/images/${nom}`]! }))
