import video from '../ressources/videos/video.mov?url'
import type { FichierVideo } from '../moteur/protocole'

/** La vidéo des démos, faite avec les images de Tangara. Un test vérifie sa taille et sa durée. */
export const VIDEOS_DEMO: FichierVideo[] = [{ nom: 'video.mov', source: video, largeur: 320, hauteur: 240, duree: 5000 }]
